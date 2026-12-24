-- Kitaplar ekranları: öğrencinin kitaplığı tek okumada, her değişiklik tek işlemde.
--
-- Kuralı site işletir (src/kitap/mantik.ts); burası öğrencinin kitap kaydını "hâl" olarak verir, değişen hâli
-- geri alır ve kimin neyi değiştirebildiğine bakar. Koç her şeyi, öğrenci yalnız kendi sonuçlarını yazar.

insert into public.ayar (anahtar, deger) values
  -- Pilotta denenecek sayılar. sinavlar: "2027 LGS" gibi; yazılmayan yılda haziranın ortası sayılır.
  ('kitap', '{"tekrarHafta": 3, "kayitHafta": 4, "farkGun": 42, "farkTest": 3, "farkSoru": 36, "farkTestUst": 0.75, "farkDeneme": 2, "farkDenemeSoru": 6, "farkDenemeAlt": 0.5, "enAzPlan": 4, "kontrol": 2, "bekleme": 7, "sinavlar": {"2027 LGS": "2027-06-13"}}');

-- ---------------------------------------------------------------- tablolar

drop function public.kitapta_yerimi_hatirlamiyorum(uuid), public.onceden_cozdum(uuid, uuid, int), public.bekleyen_testi_isle(uuid, uuid);

alter table public.ogrenci_kitap
  drop constraint ogrenci_kitap_durum_check,
  add constraint ogrenci_kitap_durum_check check (durum in ('bekliyor', 'onayli', 'konusulacak')),
  drop column yeri_sorulacak,
  -- Yalnız ana kitap plana sayılır. ara: ara verildi, çözülenler durur.
  add column tur text not null default 'yedek' check (tur in ('ana', 'yedek', 'ara')),
  -- Öğrenci ekledi, koç daha bakmadı.
  add column yeni boolean not null default false,
  -- Ana kitap yapılırken bütün testleri plana girdi.
  add column oto boolean not null default false,
  -- Eski programın kitabı: koçun seçtiği konular. Boşken koç daha bakmamıştır.
  add column konular uuid[],
  add column eklendi_at timestamptz not null default now();

create or replace function gizli.kitap_kurali() returns trigger
language plpgsql set search_path = ''
as $$
begin
  new.durum := case when new.kitap_id is null then 'bekliyor' else 'onayli' end;
  new.yeni := new.kitap_id is not null and auth.uid() is not distinct from new.ogrenci_id;
  return new;
end $$;

-- Konunun ana kitabı, o konudan planda testi olan ana kitaptır; ayrıca yazılmaz.
drop table public.ana_kitap;

-- Koçun plan ayarı. Satırı olmayan test planda değildir.
drop table public.test_plani;
create table public.test_plani (
  ogrenci_id uuid not null references public.ogrenci (id) on delete cascade,
  kitap_test_id uuid not null references public.kitap_test (id),
  plan boolean not null default false,
  sirada boolean not null default false,
  -- Başka kitap ana olunca plandan çıktı, geri dönünce girer.
  eski boolean not null default false,
  -- Koçun sonucu hatırlattığı gün.
  hatirlatildi date,
  primary key (ogrenci_id, kitap_test_id)
);
create index on public.test_plani (kitap_test_id);

alter table public.ogrenci_testi
  -- "Bunu çözmedim" dedi: "önceden çözdüklerim"e katılmaz.
  add column cozmedi boolean not null default false check (not cozmedi or durum = 'atlandi'),
  -- Çözdüğü gün. Sonuç sonradan yazılınca değişmez.
  add column gun date not null default gizli.bugun();

-- Kitapta karşılığı bulunmayan test onaydan sonra da burada kalır, kitabın sonunda görünür.
drop table public.bekleyen_test;
create table public.bekleyen_test (
  ogrenci_id uuid not null,
  ogrenci_kitap_id uuid not null,
  sira int not null,
  konu text not null check (length(konu) between 1 and 80),
  no int not null check (no between 1 and 200),
  soru int not null check (soru between 1 and 200),
  yanlis int not null check (yanlis >= 0),
  bos int not null check (bos >= 0),
  gun date not null default gizli.bugun(),
  primary key (ogrenci_kitap_id, sira),
  check (yanlis + bos <= soru),
  foreign key (ogrenci_kitap_id, ogrenci_id) references public.ogrenci_kitap (id, ogrenci_id) on delete cascade
);
create index on public.bekleyen_test (ogrenci_id);

create table public.kitap_notu (
  ogrenci_id uuid not null references public.ogrenci (id) on delete cascade,
  konu_id uuid not null references public.konu (id),
  -- sor: kaçıncı testte kaldığını hatırlamıyor. fark: koç "testte iyi, denemede zor" uyarısını kapattı.
  tur text not null check (tur in ('sor', 'fark')),
  -- Kapatıldığındaki deneme sayısı. Yeni denemede uyarı yeniden çıkar.
  deneme int not null default 0,
  primary key (ogrenci_id, konu_id, tur, deneme)
);
create index on public.kitap_notu (konu_id);

-- Excel'de konusu anlaşılmayan testin olası konuları.
alter table public.kitap_test add column secenekler text[] check (cardinality(secenekler) <= 60);

do $$
declare t text;
begin
  foreach t in array array['test_plani', 'bekleyen_test', 'kitap_notu'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('create trigger kayit after insert or update or delete on public.%I for each row execute function gizli.kaydet()', t);
  end loop;
end $$;
-- Yazma yalnız kitap_yaz ile.
create policy oku on public.test_plani for select to authenticated
  using (ogrenci_id = (select gizli.ben_ogrenci()) or ogrenci_id in (select gizli.yonettigim()));
create policy oku on public.bekleyen_test for select to authenticated
  using (ogrenci_id = (select gizli.ben_ogrenci()) or ogrenci_id in (select gizli.yonettigim()));
-- Kapatılan uyarıyı yalnız koç bilir.
create policy oku on public.kitap_notu for select to authenticated
  using ((tur = 'sor' and ogrenci_id = (select gizli.ben_ogrenci())) or ogrenci_id in (select gizli.yonettigim()));

-- ---------------------------------------------------------------- program ile bağ

create or replace function gizli.test_kurali() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_soru int;
begin
  -- Kural, satır yetkisinden önce çalışır; yetkisize bilgi vermesin.
  if auth.uid() is not null and new.ogrenci_id is distinct from gizli.ben_ogrenci()
    and new.ogrenci_id not in (select gizli.yonettigim()) then
    raise exception 'Bu işlem için yetkin yok' using errcode = '42501';
  end if;
  select t.soru_sayisi into v_soru from public.kitap_test t
  join public.ogrenci_kitap ok on ok.kitap_id = t.kitap_id and ok.ogrenci_id = new.ogrenci_id
  where t.id = new.kitap_test_id;
  if v_soru is null and pg_trigger_depth() = 1 then
    raise exception 'Bu test öğrencinin kitaplarında yok';
  end if;
  if coalesce(new.yanlis, 0) + coalesce(new.bos, 0) > v_soru then
    raise exception 'Bu test % soru', v_soru;
  end if;
  new.dogru := v_soru - new.yanlis - new.bos;
  if new.durum <> 'atlandi' then
    new.cozmedi := false;
  end if;
  if tg_op = 'INSERT' or (new.durum, new.yanlis, new.bos) is distinct from (old.durum, old.yanlis, old.bos) then
    new.yazildi_at := now();
  end if;
  return new;
end $$;

-- Önceki hâlinden farkı: çözdüğü gün, işaretlediği gündür ve sonuç sonradan yazılınca değişmez.
create or replace function gizli.isaret_kitaba() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  g public.gorev;
  v_ayni boolean;
begin
  -- Kitaptan gelen işaret geri yazılmaz. Koçun kontrolü ve yerine yenisi açılmış görev de kitabı değiştirmez.
  if pg_trigger_depth() > 1
    or (tg_op = 'UPDATE' and (new.durum, new.yanlis, new.bos) is not distinct from (old.durum, old.yanlis, old.bos)) then
    return null;
  end if;
  select * into g from public.gorev where id = case when tg_op = 'DELETE' then old.gorev_id else new.gorev_id end;
  if g.kitap_test_id is null or gizli.devredildi(g.id) then
    return null;
  end if;
  if tg_op = 'DELETE' or new.durum not in ('yapildi', 'yarim') then
    delete from public.ogrenci_testi where gorev_id = g.id and kontrol_at is null;
    return null;
  end if;
  -- Görev testin yalnız bir parçasıysa sayılar testin sayıları değildir.
  v_ayni := new.durum = 'yapildi' and g.soru_sayisi = (select soru_sayisi from public.kitap_test where id = g.kitap_test_id);
  insert into public.ogrenci_testi as t (ogrenci_id, kitap_test_id, durum, yanlis, bos, gorev_id)
  values (g.ogrenci_id, g.kitap_test_id, new.durum, case when v_ayni then new.yanlis end, case when v_ayni then new.bos end, g.id)
  on conflict (ogrenci_id, kitap_test_id) do update
    set durum = excluded.durum, atlama_nedeni = null, yanlis = excluded.yanlis, bos = excluded.bos,
      gun = case when t.durum = 'yapildi' then t.gun else excluded.gun end,
      -- Bağ, işareti kaldırınca silinecek sonucu belirler: elle ya da başka bitmiş görevle yazılmış sonuç bağlanmaz.
      gorev_id = case
        when t.gorev_id is null and t.yanlis is not null then null
        when exists (select 1 from public.gorev_isareti i where i.gorev_id = t.gorev_id and i.durum = 'yapildi') then t.gorev_id
        else excluded.gorev_id end
    where t.kontrol_at is null and (t.gorev_id = excluded.gorev_id or excluded.yanlis is not null
      or t.durum in ('yarim', 'atlandi') or (t.yanlis is null and excluded.durum = 'yapildi'));
  return null;
end $$;

-- Konular ve sıradaki test. Yalnız ana kitaptan: yedek ve onaysız kitaptan ödev verilmez.
-- Sıra, sitedeki siradaki() ile aynıdır: koçun sıraya aldığı, işlenenden sonraki ilk planlı boş, sonra atlananlar.
create or replace function public.kitap_konulari(p_ogrenci uuid)
returns table (ders text, konu text, kitap text, kitap_id uuid, siradaki int, soru int, son int)
language sql stable security definer set search_path = ''
as $$
  with k as (
    select distinct on (t.konu_id) t.konu_id, b.id as kitap_id, b.ad as kitap, b.ders_id
    from public.ogrenci_kitap ok
    join public.kitap b on b.id = ok.kitap_id
    join public.kitap_test t on t.kitap_id = b.id and t.konu_id is not null
    join public.test_plani p on p.ogrenci_id = ok.ogrenci_id and p.kitap_test_id = t.id and p.plan
    where ok.ogrenci_id = p_ogrenci and ok.durum = 'onayli' and ok.tur = 'ana' and (ok.konular is null or t.konu_id = any (ok.konular))
      and (p_ogrenci = gizli.ben_ogrenci() or p_ogrenci in (select gizli.yonettigim()))
    order by t.konu_id, b.ad, b.id
  ), t as (
    select k.*, x.soru_sayisi, row_number() over (partition by k.konu_id order by x.sira)::int as no,
      o.durum, o.atlama_nedeni as neden, coalesce(p.plan, false) as plan, coalesce(p.sirada, false) as sirada
    from k join public.kitap_test x on x.kitap_id = k.kitap_id and x.konu_id = k.konu_id
    left join public.ogrenci_testi o on o.ogrenci_id = p_ogrenci and o.kitap_test_id = x.id
    left join public.test_plani p on p.ogrenci_id = p_ogrenci and p.kitap_test_id = x.id
  ), s as (
    select t.*, coalesce(max(no) filter (where durum in ('yapildi', 'sonucsuz', 'onceden', 'yarim')) over (partition by konu_id), 0) as islenen,
      max(no) over (partition by konu_id) as son
    from t
  )
  select d.ad, u.ad, s.kitap, s.kitap_id, coalesce(y.no, s.son + 1), coalesce(y.soru_sayisi, s.soru_sayisi), s.son
  from s
  join public.ders d on d.id = s.ders_id
  join public.konu u on u.id = s.konu_id and u.onay_at is not null
  left join lateral (
    select z.no, z.soru_sayisi from s z
    where z.konu_id = s.konu_id and ((z.sirada and coalesce(z.durum, '') not in ('yapildi', 'sonucsuz', 'onceden'))
      or (z.plan and coalesce(z.durum, 'atlandi') = 'atlandi' and (z.no > z.islenen or coalesce(z.neden, 'sonra') = 'sonra')))
    order by z.sirada desc, z.no > z.islenen desc, z.neden is null, z.no limit 1
  ) y on true
  where s.no = 1
  order by d.sira, u.sira, u.ad
$$;

-- ---------------------------------------------------------------- okuma

-- Öğrencinin kitap kaydının tamamı. Yazılırken aynı biçimde geri gelir; geri alma da bunu saklar.
create function gizli.kitap_hali(p_ogrenci uuid) returns jsonb
language sql stable security definer set search_path = '' set timezone = 'UTC'
as $$
  select jsonb_build_object(
    'kitaplar', (select coalesce(jsonb_agg(jsonb_build_object('id', ok.id, 'kitap', ok.kitap_id, 'ad', ok.yazilan_ad, 'durum', ok.durum,
        'tur', ok.tur, 'yeni', ok.yeni, 'oto', ok.oto, 'konular', to_jsonb(ok.konular),
        'yazilan', (select coalesce(jsonb_agg(jsonb_build_object('konu', b.konu, 'no', b.no, 'soru', b.soru, 'yanlis', b.yanlis, 'bos', b.bos, 'gun', b.gun) order by b.sira), '[]')
          from public.bekleyen_test b where b.ogrenci_kitap_id = ok.id)
      ) order by ok.eklendi_at, ok.id), '[]') from public.ogrenci_kitap ok where ok.ogrenci_id = p_ogrenci),
    'testler', (select coalesce(jsonb_agg(jsonb_build_object('test', o.kitap_test_id, 'durum', o.durum, 'neden', o.atlama_nedeni, 'cozmedi', o.cozmedi,
        'yanlis', o.yanlis, 'bos', o.bos, 'gun', o.gun, 'kontrol', coalesce(o.kontrol_at, i.kontrol_at),
        'programdan', o.gorev_id is not null, 'kalan', case when o.durum = 'yarim' then g.soru_sayisi - i.yapilan_soru end) order by o.kitap_test_id), '[]')
      from public.ogrenci_testi o left join public.gorev g on g.id = o.gorev_id left join public.gorev_isareti i on i.gorev_id = o.gorev_id
      where o.ogrenci_id = p_ogrenci),
    'planlar', (select coalesce(jsonb_agg(jsonb_build_object('test', p.kitap_test_id, 'plan', p.plan, 'sirada', p.sirada, 'eski', p.eski, 'hatirlatildi', p.hatirlatildi)
      order by p.kitap_test_id), '[]') from public.test_plani p where p.ogrenci_id = p_ogrenci),
    'notlar', (select coalesce(jsonb_agg(jsonb_build_object('konu', n.konu_id, 'tur', n.tur, 'deneme', n.deneme) order by n.konu_id, n.tur, n.deneme), '[]')
      from public.kitap_notu n where n.ogrenci_id = p_ogrenci))
$$;

-- p_ogrenci boşsa: öğrencide kendisi, koçta bütün öğrencileri. p_kitap: testleri de istenen kitap (onayda bağlanacak).
create function public.kitaplarim(p_ogrenci uuid default null, p_kitap uuid default null) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_bugun date := gizli.bugun();
  v_hafta date := date_trunc('week', v_bugun)::date;
  v_koc boolean := gizli.rolum() = 'koc';
  v_kisiler uuid[];
begin
  if v_koc then
    select coalesce(array_agg(x), '{}') into v_kisiler from gizli.ogrencilerim() x where p_ogrenci is null or x = p_ogrenci;
    perform gizli.yetki(p_ogrenci is null or cardinality(v_kisiler) = 1);
  else
    perform gizli.yetki(gizli.ben_ogrenci() is not null and (p_ogrenci is null or p_ogrenci = gizli.ben_ogrenci()));
    v_kisiler := array[gizli.ben_ogrenci()];
  end if;
  return jsonb_build_object(
    'ayar', (select deger from public.ayar where anahtar = 'kitap'),
    'ogrenciler', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', o.id, 'ad', h.ad, 'sinif', o.sinif, 'sube', o.sube, 'sinav', o.sinav, 'sinav_yili', o.sinav_yili, 'dershane', gizli.dershaneli(o.id),
        'hal', x.hal, 'surum', md5(x.hal::text),
        -- Dersin takviminde ileride olan, daha işlenmemiş konular
        'gelmeyen', (select coalesce(jsonb_agg(t.konu_id), '[]') from (select konu_id from public.konu_takvimi where ogrenci_id = o.id group by konu_id having min(hafta_basi) > v_hafta) t
          where not exists (select 1 from public.islenen_konu i where i.ogrenci_id = o.id and i.konu_id = t.konu_id)),
        'bugun', (select coalesce(jsonb_agg(g.kitap_test_id order by g.sira), '[]') from public.gorev g join public.haftalik_program p on p.id = g.program_id and p.gonderildi_at is not null
          where g.ogrenci_id = o.id and g.gun = v_bugun and g.silindi_at is null and not g.sigmadi and g.kitap_test_id is not null),
        'eksik', (select coalesce(jsonb_agg(distinct k.ad), '[]') from public.deneme_eksigi e join public.konu k on k.id = e.konu_id
          where e.programa and e.deneme_id = (select d.id from public.deneme d where d.ogrenci_id = o.id and d.silindi_at is null and d.itiraz_at is null order by d.tarih desc, d.girildi_at desc limit 1)),
        'ilk_kayit', least((select min(t.gun) from public.ogrenci_testi t where t.ogrenci_id = o.id),
          (select min(i.isaretlendi_at at time zone 'Europe/Istanbul')::date from public.gorev_isareti i where i.ogrenci_id = o.id)),
        -- Eski programın kitabında konunun yeni programdaki yeri
        'uyum', (select coalesce(jsonb_object_agg(t.konu_id, coalesce(
              (select case e.tur when 'yeni' then 'kalkti' else e.tur end from public.konu_esleme e where e.eski_id = t.konu_id order by e.tur limit 1),
              case when exists (select 1 from public.konu y where y.ders_id = k.ders_id and y.program = o.program and gizli.sade(y.ad) = gizli.sade(k.ad) and y.onay_at is not null) then 'ayni' else 'kalkti' end)), '{}')
          from (select distinct y.konu_id from public.ogrenci_kitap ok join public.kitap b on b.id = ok.kitap_id and b.program <> o.program join public.kitap_test y on y.kitap_id = b.id where ok.ogrenci_id = o.id and y.konu_id is not null) t
          join public.konu k on k.id = t.konu_id)
      ) order by h.ad, o.id), '[]')
      from public.ogrenci o join public.hesap h on h.id = o.id cross join lateral (select gizli.kitap_hali(o.id) as hal) x
      where o.id = any (v_kisiler)),
    -- Öğrencilerin kitapları: hangi test hangi konunun kaçıncısı
    'kitaplar', (
      select coalesce(jsonb_agg(jsonb_build_object('id', b.id, 'ad', b.ad, 'ders', d.ad, 'yil', b.basim_yili, 'konular', (
        select coalesce(jsonb_agg(jsonb_build_object('id', k.id, 'ad', k.ad, 'testler', t.testler, 'sorular', t.sorular) order by t.sira), '[]')
        from (select y.konu_id, min(y.sira) as sira, jsonb_agg(y.id order by y.sira) as testler, jsonb_agg(y.soru_sayisi order by y.sira) as sorular
          from public.kitap_test y where y.kitap_id = b.id and y.konu_id is not null group by y.konu_id) t
        join public.konu k on k.id = t.konu_id and k.onay_at is not null))), '[]')
      from public.kitap b join public.ders d on d.id = b.ders_id
      where b.id = p_kitap or b.id in (select ok.kitap_id from public.ogrenci_kitap ok where ok.ogrenci_id = any (v_kisiler))),
    'raf', (
      select coalesce(jsonb_agg(jsonb_build_object('id', b.id, 'ad', b.ad, 'ders', d.ad, 'yayin', b.yayinevi, 'yil', b.basim_yili, 'sinif', b.sinif, 'program', b.program,
        'konular', (select coalesce(jsonb_agg(jsonb_build_object('ad', k.ad, 'sorular', t.sorular) order by t.sira), '[]')
          from (select y.konu_id, min(y.sira) as sira, jsonb_agg(y.soru_sayisi order by y.sira) as sorular from public.kitap_test y where y.kitap_id = b.id and y.konu_id is not null group by y.konu_id) t
          join public.konu k on k.id = t.konu_id and k.onay_at is not null),
        -- Konuyu yalnız kitabı ekleyen yazar.
        'belirsiz', case when v_koc and b.ekleyen_id = auth.uid() then (select coalesce(jsonb_agg(jsonb_build_object('ad', y.ad, 'soru', y.soru_sayisi, 'secenekler', to_jsonb(y.secenekler)) order by y.sira), '[]')
          from public.kitap_test y where y.kitap_id = b.id and y.konu_id is null and y.secenekler is not null) else '[]' end
      ) order by b.ad, b.basim_yili desc, b.id), '[]')
      from public.kitap b join public.ders d on d.id = b.ders_id
      where v_koc or exists (select 1 from public.ogrenci o where o.id = any (v_kisiler) and d.sinav = o.sinav and b.sinif = case o.sinif when 'mezun' then '12' else o.sinif end)),
    'konular', case when v_koc then (
      select coalesce(jsonb_agg(jsonb_build_object('ders', d.ad, 'sinif', k.sinif, 'program', k.program, 'ad', k.ad) order by d.sira, k.sira, k.ad), '[]')
      from public.konu k join public.ders d on d.id = k.ders_id where d.sinav = 'LGS' and k.ust_id is null and k.onay_at is not null) else '[]' end
  );
end $$;

-- ---------------------------------------------------------------- yazma

-- Kaydı verilen hâle getirir. Öğrenci yalnız kendi sonuçlarını, yazdığı kitabı ve "hatırlamıyorum"u değiştirir.
create function gizli.kitap_halini_yaz(p_ogrenci uuid, p_hal jsonb, p_koc boolean) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_bugun date := gizli.bugun();
begin
  create temp table if not exists yeni_kitap (id uuid, kitap uuid, ad text, durum text, tur text, yeni boolean, oto boolean, konular uuid[], yazilan jsonb, sira bigint) on commit drop;
  create temp table if not exists yeni_test (test uuid primary key, durum text, neden text, cozmedi boolean, yanlis int, bos int, gun date, kontrol timestamptz) on commit drop;
  truncate pg_temp.yeni_kitap, pg_temp.yeni_test;
  insert into pg_temp.yeni_kitap
  select (v ->> 'id')::uuid, (v ->> 'kitap')::uuid, btrim(v ->> 'ad'), v ->> 'durum', v ->> 'tur', (v ->> 'yeni')::boolean, (v ->> 'oto')::boolean,
    case when jsonb_typeof(v -> 'konular') = 'array' then array(select jsonb_array_elements_text(v -> 'konular')::uuid) end, coalesce(v -> 'yazilan', '[]'), n
  from jsonb_array_elements(p_hal -> 'kitaplar') with ordinality x (v, n);
  insert into pg_temp.yeni_test select test, durum, neden, coalesce(cozmedi, false), yanlis, bos, coalesce(gun, v_bugun), kontrol
  from jsonb_to_recordset(p_hal -> 'testler') as x (test uuid, durum text, neden text, cozmedi boolean, yanlis int, bos int, gun date, kontrol timestamptz);

  if (select count(*) from pg_temp.yeni_kitap) > 60 then raise exception 'Çok fazla kitap var'; end if;
  if exists (select 1 from pg_temp.yeni_kitap where kitap is null and (ad is null or length(ad) not between 1 and 120)) then raise exception 'Kitabın adını yaz'; end if;
  if exists (select 1 from pg_temp.yeni_kitap k where jsonb_array_length(k.yazilan) > 200) then raise exception 'Çok fazla test yazıldı'; end if;
  -- Kitaptaki sayılar daha sınırlıdır; burada yalnız anlamsız sayı durdurulur.
  if exists (select 1 from pg_temp.yeni_kitap k, jsonb_to_recordset(k.yazilan) y (konu text, no int, soru int, yanlis int, bos int)
    where length(btrim(coalesce(y.konu, ''))) not between 1 and 80 or coalesce(y.no, 0) not between 1 and 200 or coalesce(y.soru, 0) not between 1 and 200
      or coalesce(y.yanlis, -1) < 0 or coalesce(y.bos, -1) < 0 or y.yanlis + y.bos > y.soru) then
    raise exception 'Test bilgisi hatalı';
  end if;
  -- Satır kurallarına takılan kayıt "bağlantı koptu" sayılıp yeniden denenirdi; burada sözle durur.
  if exists (select 1 from pg_temp.yeni_test y where coalesce(y.durum, '') not in ('yapildi', 'yarim', 'sonucsuz', 'onceden', 'atlandi')
    or y.yanlis < 0 or y.bos < 0 or (y.yanlis is null) <> (y.bos is null) or (y.yanlis is not null and y.durum <> 'yapildi')
    or (y.durum <> 'atlandi' and (y.neden is not null or y.cozmedi)) or y.neden not in ('gormedik', 'takildim', 'sonra')) then
    raise exception 'Test sonucu hatalı';
  end if;
  if exists (select 1 from pg_temp.yeni_test y left join public.ogrenci_testi o on o.ogrenci_id = p_ogrenci and o.kitap_test_id = y.test
    where y.gun is distinct from o.gun and y.gun not between v_bugun - 400 and v_bugun) then
    raise exception 'Tarih hatalı';
  end if;

  if not p_koc then
    if exists (select 1 from public.ogrenci_kitap ok left join pg_temp.yeni_kitap k on k.id = ok.id
        where ok.ogrenci_id = p_ogrenci and (k.id is null or (k.kitap, k.ad, k.durum, k.tur, k.yeni, k.oto, k.konular) is distinct from (ok.kitap_id, ok.yazilan_ad, ok.durum, ok.tur, ok.yeni, ok.oto, ok.konular)))
      or exists (select 1 from pg_temp.yeni_kitap k where k.tur <> 'yedek' and not exists (select 1 from public.ogrenci_kitap ok where ok.id = k.id)) then
      raise exception 'Kitabın türünü koçun değiştirir' using errcode = '42501';
    end if;
    -- Koçun baktığı sonuç kapalıdır.
    if exists (
      select 1 from (select o.*, coalesce(o.kontrol_at, i.kontrol_at) as kilit from public.ogrenci_testi o left join public.gorev_isareti i on i.gorev_id = o.gorev_id where o.ogrenci_id = p_ogrenci) o
      full join pg_temp.yeni_test y on y.test = o.kitap_test_id
      where o.kilit is distinct from y.kontrol or (o.kilit is not null and (o.durum, o.yanlis, o.bos, o.gun) is distinct from (y.durum, y.yanlis, y.bos, y.gun))) then
      raise exception 'Koçun bu sonuca bakmış, değişmez';
    end if;
  end if;

  -- Önce giden sonuçlar, sonra giden kitaplar
  delete from public.ogrenci_testi o where o.ogrenci_id = p_ogrenci and not exists (select 1 from pg_temp.yeni_test y where y.test = o.kitap_test_id);
  if p_koc then
    delete from public.test_plani p where p.ogrenci_id = p_ogrenci
      and not exists (select 1 from jsonb_to_recordset(p_hal -> 'planlar') as y (test uuid) where y.test = p.kitap_test_id);
    delete from public.ogrenci_kitap ok where ok.ogrenci_id = p_ogrenci and not exists (select 1 from pg_temp.yeni_kitap k where k.id = ok.id);
  end if;

  insert into public.ogrenci_kitap (id, ogrenci_id, kitap_id, yazilan_ad, eklendi_at)
  select k.id, p_ogrenci, k.kitap, k.ad, clock_timestamp() + k.sira * interval '1 ms' from pg_temp.yeni_kitap k
  where not exists (select 1 from public.ogrenci_kitap ok where ok.id = k.id and ok.ogrenci_id = p_ogrenci);
  if p_koc then
    update public.ogrenci_kitap ok set kitap_id = k.kitap, yazilan_ad = k.ad, durum = k.durum, tur = k.tur, yeni = k.yeni, oto = k.oto, konular = k.konular
    from pg_temp.yeni_kitap k where k.id = ok.id and ok.ogrenci_id = p_ogrenci
      and (k.kitap, k.ad, k.durum, k.tur, k.yeni, k.oto, k.konular) is distinct from (ok.kitap_id, ok.yazilan_ad, ok.durum, ok.tur, ok.yeni, ok.oto, ok.konular);
  end if;
  -- Yazılan testler sırasıyla durur; değişen kitabınki baştan yazılır.
  with degisen as (
    select k.id, k.yazilan from pg_temp.yeni_kitap k where k.yazilan is distinct from
      (select coalesce(jsonb_agg(jsonb_build_object('konu', b.konu, 'no', b.no, 'soru', b.soru, 'yanlis', b.yanlis, 'bos', b.bos, 'gun', b.gun) order by b.sira), '[]') from public.bekleyen_test b where b.ogrenci_kitap_id = k.id)
  ), sil as (
    delete from public.bekleyen_test b using degisen d where b.ogrenci_kitap_id = d.id
      and b.sira > jsonb_array_length(d.yazilan)
  )
  insert into public.bekleyen_test (ogrenci_id, ogrenci_kitap_id, sira, konu, no, soru, yanlis, bos, gun)
  select p_ogrenci, d.id, x.n, btrim(y.konu), y.no, y.soru, y.yanlis, y.bos, coalesce(y.gun, v_bugun)
  from degisen d cross join lateral jsonb_array_elements(d.yazilan) with ordinality x (v, n)
  cross join lateral jsonb_to_record(x.v) as y (konu text, no int, soru int, yanlis int, bos int, gun date)
  on conflict (ogrenci_kitap_id, sira) do update set konu = excluded.konu, no = excluded.no, soru = excluded.soru, yanlis = excluded.yanlis, bos = excluded.bos, gun = excluded.gun;

  insert into public.ogrenci_testi (ogrenci_id, kitap_test_id, durum, atlama_nedeni, cozmedi, yanlis, bos, gun)
  select p_ogrenci, y.test, y.durum, y.neden, y.cozmedi, y.yanlis, y.bos, y.gun from pg_temp.yeni_test y
  where not exists (select 1 from public.ogrenci_testi o where o.ogrenci_id = p_ogrenci and o.kitap_test_id = y.test);
  update public.ogrenci_testi o set durum = y.durum, atlama_nedeni = y.neden, cozmedi = y.cozmedi, yanlis = y.yanlis, bos = y.bos, gun = y.gun
  from pg_temp.yeni_test y where o.ogrenci_id = p_ogrenci and o.kitap_test_id = y.test
    and (o.durum, o.atlama_nedeni, o.cozmedi, o.yanlis, o.bos, o.gun) is distinct from (y.durum, y.neden, y.cozmedi, y.yanlis, y.bos, y.gun);

  if p_koc then
    -- Kontrol geri alınınca programdaki kilit de açılır, yoksa öğrenci sonucunu düzeltemez.
    update public.gorev_isareti i set kontrol_at = null from public.ogrenci_testi o join pg_temp.yeni_test y on y.test = o.kitap_test_id
    where o.ogrenci_id = p_ogrenci and i.gorev_id = o.gorev_id and i.kontrol_at is not null and y.kontrol is null;
    update public.ogrenci_testi o set kontrol_at = y.kontrol from pg_temp.yeni_test y
    where o.ogrenci_id = p_ogrenci and o.kitap_test_id = y.test and o.kontrol_at is distinct from y.kontrol
      and not exists (select 1 from public.gorev_isareti i where i.gorev_id = o.gorev_id and i.kontrol_at = y.kontrol);
    if exists (select 1 from jsonb_to_recordset(p_hal -> 'planlar') as y (test uuid) where not exists (
      select 1 from public.kitap_test t join public.ogrenci_kitap ok on ok.kitap_id = t.kitap_id and ok.ogrenci_id = p_ogrenci where t.id = y.test)) then
      raise exception 'Bu test öğrencinin kitaplarında yok';
    end if;
    insert into public.test_plani as p (ogrenci_id, kitap_test_id, plan, sirada, eski, hatirlatildi)
    select p_ogrenci, y.test, coalesce(y.plan, false), coalesce(y.sirada, false), coalesce(y.eski, false), y.hatirlatildi
    from jsonb_to_recordset(p_hal -> 'planlar') as y (test uuid, plan boolean, sirada boolean, eski boolean, hatirlatildi date)
    on conflict (ogrenci_id, kitap_test_id) do update set plan = excluded.plan, sirada = excluded.sirada, eski = excluded.eski, hatirlatildi = excluded.hatirlatildi
      where (p.plan, p.sirada, p.eski, p.hatirlatildi) is distinct from (excluded.plan, excluded.sirada, excluded.eski, excluded.hatirlatildi);
  end if;

  delete from public.kitap_notu n where n.ogrenci_id = p_ogrenci and (p_koc or n.tur = 'sor')
    and not exists (select 1 from jsonb_to_recordset(p_hal -> 'notlar') as y (konu uuid, tur text, deneme int) where (y.konu, y.tur, y.deneme) = (n.konu_id, n.tur, n.deneme));
  insert into public.kitap_notu (ogrenci_id, konu_id, tur, deneme)
  select p_ogrenci, y.konu, y.tur, coalesce(y.deneme, 0) from jsonb_to_recordset(p_hal -> 'notlar') as y (konu uuid, tur text, deneme int) where p_koc or y.tur = 'sor'
  on conflict do nothing;
end $$;

-- Kütüphaneye kitap: {"id", "ad", "ders", "yayin", "yil", "sinif", "program", "testler": [{"id", "ad", "konu", "soru", "secenekler"}]}
create function gizli.kitap_ekle(k jsonb) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_ders uuid;
  v_eksik text;
begin
  select id into v_ders from public.ders where ad = k ->> 'ders' and sinav = case when k ->> 'sinif' in ('7', '8') then 'LGS' else 'YKS' end;
  if v_ders is null then raise exception 'Böyle bir ders yok: %', k ->> 'ders'; end if;
  if length(btrim(coalesce(k ->> 'ad', ''))) not between 1 and 120 or length(k ->> 'yayin') > 80 or coalesce(k ->> 'yil', '') !~ '^20\d\d$' then
    raise exception 'Kitap bilgisi eksik';
  end if;
  if jsonb_array_length(k -> 'testler') not between 1 and 600 then raise exception 'Kitapta en az 1, en çok 600 test olabilir'; end if;
  if exists (select 1 from public.kitap b where gizli.sade(b.ad) = gizli.sade(k ->> 'ad') and b.basim_yili = (k ->> 'yil')::int) then
    raise exception 'Bu kitap kütüphanede var';
  end if;
  insert into public.kitap (id, ders_id, ad, yayinevi, basim_yili, sinif, program, ekleyen_id)
  values ((k ->> 'id')::uuid, v_ders, btrim(k ->> 'ad'), btrim(coalesce(k ->> 'yayin', '')), (k ->> 'yil')::int, k ->> 'sinif', k ->> 'program', auth.uid());
  insert into public.kitap_test (id, kitap_id, sira, ad, soru_sayisi, konu_id, secenekler)
  select (v ->> 'id')::uuid, (k ->> 'id')::uuid, n, left(v ->> 'ad', 80), (v ->> 'soru')::int, gizli.konu_bul(v_ders, k ->> 'program', k ->> 'sinif', v ->> 'konu'),
    case when v ->> 'konu' is null then array(select jsonb_array_elements_text(v -> 'secenekler')) end
  from jsonb_array_elements(k -> 'testler') with ordinality x (v, n);
  select string_agg(distinct v ->> 'konu', ', ') into v_eksik from jsonb_array_elements(k -> 'testler') v
  where v ->> 'konu' is not null and not exists (select 1 from public.kitap_test t where t.id = (v ->> 'id')::uuid and t.konu_id is not null);
  if v_eksik is not null then raise exception 'Bu programda böyle bir konu yok: %', v_eksik; end if;
end $$;

create function gizli.konu_bul(p_ders uuid, p_program text, p_sinif text, p_ad text) returns uuid
language sql stable security definer set search_path = ''
as $$
  select id from public.konu where ders_id = p_ders and program = p_program and sinif = p_sinif and ad = p_ad and onay_at is not null
  order by ust_id is null desc, sira limit 1
$$;

-- "Geri al" için koçun son değişikliklerinden önceki hâl. Bir gün durur.
create table gizli.kitap_gecmisi (
  id uuid primary key default gen_random_uuid(),
  koc_id uuid not null references public.hesap (id) on delete cascade,
  ogrenci_id uuid references public.ogrenci (id) on delete cascade,
  onceki jsonb,
  -- Değişiklikten sonraki sürüm. Bu arada başka bir şey yazıldıysa geri alınmaz.
  sonra text,
  -- Eklenen kitap ya da konusu yazılan testler: {"sil": …} | {"belirsiz": [{"test", "sira"}]}
  raf jsonb,
  an timestamptz not null default now()
);
create index on gizli.kitap_gecmisi (ogrenci_id);
create index on gizli.kitap_gecmisi (an);

-- p_surum: sitenin okuduğu sürüm. Arada başka yazma olduysa null döner, site yeniden okur ve dener.
-- p_raf: {"ekle": kitap} | {"belli": {"kitap", "testler": [{"ad", "konu"}]}}. p_mesaj: öğrenciye giden hatırlatma.
create function public.kitap_yaz(p_ogrenci uuid default null, p_surum text default null, p_hal jsonb default null, p_raf jsonb default null, p_mesaj text default null)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_koc boolean := gizli.rolum() = 'koc';
  v_onceki jsonb;
  v_raf jsonb;
  v_id uuid;
  b public.kitap;
begin
  perform gizli.yetki(case when v_koc then p_ogrenci is null or p_ogrenci in (select gizli.ogrencilerim())
    else p_ogrenci = gizli.ben_ogrenci() and p_raf is null and p_mesaj is null end);
  if p_ogrenci is not null then
    perform 1 from public.ogrenci where id = p_ogrenci for update;
    v_onceki := gizli.kitap_hali(p_ogrenci);
    if md5(v_onceki::text) is distinct from p_surum then return null; end if;
  end if;
  if p_raf ? 'ekle' then
    perform gizli.kitap_ekle(p_raf -> 'ekle');
    v_raf := jsonb_build_object('sil', p_raf #> '{ekle,id}');
  elsif p_raf ? 'belli' then
    select * into b from public.kitap where id = (p_raf #>> '{belli,kitap}')::uuid for update;
    perform gizli.yetki(b.ekleyen_id = auth.uid());
    select jsonb_build_object('belirsiz', jsonb_agg(jsonb_build_object('test', t.id, 'sira', t.sira))) into v_raf
    from public.kitap_test t join jsonb_to_recordset(p_raf #> '{belli,testler}') y (ad text, konu text) on y.ad = t.ad where t.kitap_id = b.id and t.konu_id is null;
    -- Sona eklenir ki öbür testlerin numarası değişmesin.
    update public.kitap_test t set konu_id = gizli.konu_bul(b.ders_id, b.program, b.sinif, y.konu), sira = t.sira + (select max(z.sira) from public.kitap_test z where z.kitap_id = b.id)
    from jsonb_to_recordset(p_raf #> '{belli,testler}') y (ad text, konu text) where t.kitap_id = b.id and t.ad = y.ad and t.konu_id is null;
    if not found or exists (select 1 from public.kitap_test t join jsonb_to_recordset(v_raf -> 'belirsiz') y (test uuid) on y.test = t.id where t.konu_id is null) then
      raise exception 'Bu programda böyle bir konu yok';
    end if;
  end if;
  if p_hal is not null then
    perform gizli.kitap_halini_yaz(p_ogrenci, p_hal, v_koc);
  end if;
  if p_mesaj is not null then
    perform public.mesaj_yap(jsonb_build_object('tur', 'gonder', 'id', gen_random_uuid(), 'yazisma', public.yazisma_ac(p_ogrenci), 'yazi', p_mesaj));
  end if;
  if v_koc then
    delete from gizli.kitap_gecmisi where an < now() - interval '1 day';
    insert into gizli.kitap_gecmisi (koc_id, ogrenci_id, onceki, sonra, raf)
    values (auth.uid(), p_ogrenci, v_onceki, case when p_ogrenci is not null then md5(gizli.kitap_hali(p_ogrenci)::text) end, v_raf) returning id into v_id;
  end if;
  return jsonb_build_object('geri', v_id);
end $$;

create function public.kitap_geri_al(p_geri uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  g gizli.kitap_gecmisi;
begin
  delete from gizli.kitap_gecmisi where id = p_geri and koc_id = auth.uid() returning * into g;
  perform gizli.yetki(gizli.rolum() = 'koc' and (g.ogrenci_id is null or g.ogrenci_id in (select gizli.ogrencilerim())));
  if g.id is null then raise exception 'Geri alma süresi geçti'; end if;
  if g.ogrenci_id is not null then
    perform 1 from public.ogrenci where id = g.ogrenci_id for update;
    if md5(gizli.kitap_hali(g.ogrenci_id)::text) <> g.sonra then raise exception 'Bu arada başka bir değişiklik oldu'; end if;
    perform gizli.kitap_halini_yaz(g.ogrenci_id, g.onceki, true);
  end if;
  begin
    if g.raf ? 'sil' then
      delete from public.kitap where id = (g.raf ->> 'sil')::uuid and ekleyen_id = auth.uid();
    elsif g.raf ? 'belirsiz' then
      if exists (select 1 from jsonb_to_recordset(g.raf -> 'belirsiz') y (test uuid) where exists (select 1 from public.ogrenci_testi o where o.kitap_test_id = y.test)
        or exists (select 1 from public.test_plani p where p.kitap_test_id = y.test) or exists (select 1 from public.gorev x where x.kitap_test_id = y.test)) then
        raise exception 'Bu arada başka bir değişiklik oldu';
      end if;
      update public.kitap_test t set konu_id = null, sira = y.sira from jsonb_to_recordset(g.raf -> 'belirsiz') y (test uuid, sira int) where t.id = y.test;
    end if;
  exception when foreign_key_violation then
    raise exception 'Bu kitap kullanılmaya başlandı, geri alınmaz';
  end;
end $$;

grant execute on all functions in schema public, gizli, sunucu to service_role;
grant execute on function public.kitaplarim(uuid, uuid), public.kitap_yaz(uuid, text, jsonb, jsonb, text), public.kitap_geri_al(uuid) to authenticated;
