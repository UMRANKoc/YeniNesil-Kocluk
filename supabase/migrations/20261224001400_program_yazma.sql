-- Sitenin haftalık programı kaydetmesi: koçun taslağı, toplu yazma, gün değişince görevlerin taşınması.
--
-- Taslak yalnız koçundur, öğrenci göremez. Program gönderilince görevler satır satır yazılır;
-- bundan sonra geçerli olan görev satırlarıdır, öğrencinin taşıdığı görev de orada durur.

create table public.program_taslagi (
  ogrenci_id uuid not null references public.ogrenci (id) on delete cascade,
  hafta_basi date not null check (extract(isodow from hafta_basi) = 1),
  taslak jsonb not null check (jsonb_typeof(taslak) = 'object' and pg_column_size(taslak) < 60000),
  degisti_at timestamptz not null default now(),
  primary key (ogrenci_id, hafta_basi)
);
alter table public.program_taslagi enable row level security;
grant select on public.program_taslagi to authenticated;
create policy oku on public.program_taslagi for select to authenticated using (ogrenci_id in (select gizli.yonettigim()));

alter table public.gorev
  -- Sitenin göreve verdiği ad. Koç taslağı yeniden kaydedince aynı görev bulunur, işareti kaybolmaz.
  add column anahtar text check (length(anahtar) between 1 and 160),
  -- Ekranın gösterdiği ekler: kaçıncı test, soru aralığı, hangi dersin tekrarı. Yetkiye karar vermez.
  add column ek jsonb not null default '{}' check (jsonb_typeof(ek) = 'object' and pg_column_size(ek) < 4000),
  -- Gün değişince haftada yeri kalmadı. Yapılmadı sayılmaz, yer açılınca döner.
  add column sigmadi boolean not null default false,
  -- Dersi bilinmeyen dershane gününde "Bugün işlediğin ders" notu.
  alter column ders_id drop not null,
  add check (ders_id is not null or (tur = 'not' and konu_id is null));
create unique index gorev_anahtari on public.gorev (program_id, anahtar) where silindi_at is null;

-- "Takıldığım yer var": video izlendi ama testi koçu bekler.
alter table public.gorev_isareti add column takildi boolean not null default false;
grant insert (takildi), update (takildi) on public.gorev_isareti to authenticated;

-- "Kitabım yok" dediği dersler. Koçun yeniden bakmasını gerektirmez.
alter table public.baslangic_yaniti add column kitap_yok text[] not null default '{}' check (cardinality(kitap_yok) <= 30);
create or replace function gizli.baslangic_kurali() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if new.koc_bakti_at is not distinct from old.koc_bakti_at
    and (to_jsonb(new) - 'kitap_yok') is distinct from (to_jsonb(old) - 'kitap_yok') then
    new.koc_bakti_at := null;
    new.degisti_at := now();
  end if;
  return new;
end $$;

-- ---------------------------------------------------------------- değişen kurallar

create or replace function gizli.plan_kopyasi() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.gonderildi_at is not null and old.gonderildi_at is null then
    -- Başlık, neden ve devir yazmaz: "kalan 5 soru" yarım işi, "son denemede eksik çıktı"
    -- veliye açılmamış denemeyi ele verir.
    select coalesce(jsonb_agg(jsonb_build_object('gun', g.gun, 'ders', coalesce(d.ad, 'Dershane'), 'konu', k.ad, 'tur', g.tur,
      'soru_sayisi', g.soru_sayisi, 'sure_dk', g.sure_dk) order by g.gun, g.sira), '[]')
    into new.veli_plani
    from public.gorev g
    left join public.ders d on d.id = g.ders_id
    left join public.konu k on k.id = g.konu_id and k.onay_at is not null
    where g.program_id = new.id and g.silindi_at is null and not g.sigmadi;
  end if;
  return new;
end $$;

-- Sığmayan görevin günü geçmiş olsa da yer açılınca haftaya döner.
create or replace function gizli.gorev_kurali() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_program public.haftalik_program;
begin
  select * into v_program from public.haftalik_program where id = new.program_id;
  if new.gun not between v_program.hafta_basi and v_program.hafta_basi + 6 then
    raise exception 'Görevin günü programın haftasında değil';
  end if;
  if tg_op = 'UPDATE' then
    if new.gun is distinct from old.gun and old.gun < gizli.bugun() and not old.sigmadi and v_program.gonderildi_at is not null then
      raise exception 'Günü geçmiş görev taşınmaz, devredilir';
    end if;
    if (to_jsonb(new) - 'sira') is distinct from (to_jsonb(old) - 'sira') and exists (
      select 1 from public.gorev_isareti i
      where i.gorev_id = new.id and (i.kontrol_at is not null or i.durum in ('yapildi', 'yarim'))
    ) then
      raise exception 'Bu göreve başlandı, değiştirilemez';
    end if;
    if new.soru_sayisi is distinct from old.soru_sayisi and exists (
      select 1 from public.gorev_isareti i
      where i.gorev_id = new.id and coalesce(i.yapilan_soru, i.yanlis, i.bos) is not null
    ) then
      raise exception 'Bu görevde sayı girilmiş, soru sayısı değiştirilemez';
    end if;
  end if;
  return new;
end $$;

-- İlk programı gelmeden önce öğrenci bugünü de seçebilir; gerisi aynı.
-- p_gunler: [{"gun": "2026-12-29", "secim": "az"}]. Koçta boş seçim "Geri al"dır, öğrencinin yanıtına döner.
create or replace function public.gunleri_yaz(p_ogrenci uuid, p_gunler jsonb) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_ogrenci boolean := coalesce(p_ogrenci = gizli.ben_ogrenci(), false);
  v_bu_hafta date := date_trunc('week', gizli.bugun())::date;
  v_bos date;
  x record;
begin
  perform gizli.yetki(v_ogrenci or p_ogrenci in (select gizli.yonettigim()));
  if jsonb_array_length(p_gunler) > 14 then
    raise exception 'En çok iki hafta birlikte yazılır';
  end if;
  perform 1 from public.ogrenci where id = p_ogrenci for update;

  -- Sitenin koyduğu dinlenme günü, seçimler değişince baştan hesaplanır.
  delete from public.ogrenci_gunu g
  where g.ogrenci_id = p_ogrenci and g.yazan = 'site' and g.gun > gizli.bugun() and g.ogrenci_secimi is null;
  update public.ogrenci_gunu g set secim = g.ogrenci_secimi, yazan = 'ogrenci'
  where g.ogrenci_id = p_ogrenci and g.yazan = 'site' and g.gun > gizli.bugun();

  for x in select * from jsonb_to_recordset(p_gunler) as r (gun date, secim text) loop
    if x.gun is null or x.gun > v_bu_hafta + 27 then
      raise exception 'Bu gün seçilemez';
    end if;
    if v_ogrenci then
      if x.gun < gizli.bugun() or (x.gun = gizli.bugun() and exists (
        select 1 from public.haftalik_program p where p.ogrenci_id = p_ogrenci and p.gonderildi_at is not null)) then
        raise exception 'Bugünü ve geçmişi değiştiremezsin';
      end if;
      if exists (select 1 from public.tatil t where t.gun = x.gun) then
        raise exception 'Resmî tatil değiştirilmez';
      end if;
      if x.secim is null or (x.secim = 'dinlenme' and extract(isodow from x.gun) <> 7) then
        raise exception 'Dinlenme gününü koçun değiştirir';
      end if;
      insert into public.ogrenci_gunu (ogrenci_id, gun, secim, ogrenci_secimi, yazan)
      values (p_ogrenci, x.gun, x.secim, x.secim, 'ogrenci')
      on conflict (ogrenci_id, gun) do update
        set secim = excluded.secim, ogrenci_secimi = excluded.ogrenci_secimi, yazan = 'ogrenci', degisti_at = now();
    else
      if x.gun < gizli.bugun() then
        raise exception 'Geçmiş gün değiştirilemez';
      end if;
      if x.secim is null then
        delete from public.ogrenci_gunu g where g.ogrenci_id = p_ogrenci and g.gun = x.gun and g.ogrenci_secimi is null;
        update public.ogrenci_gunu g set secim = g.ogrenci_secimi, yazan = 'ogrenci', degisti_at = now()
        where g.ogrenci_id = p_ogrenci and g.gun = x.gun and g.yazan = 'koc';
      else
        insert into public.ogrenci_gunu (ogrenci_id, gun, secim, yazan) values (p_ogrenci, x.gun, x.secim, 'koc')
        on conflict (ogrenci_id, gun) do update set secim = excluded.secim, yazan = 'koc', degisti_at = now();
      end if;
    end if;
  end loop;

  -- Süren haftada boş kalacak gün geçmişte kaldıysa ileride bir gün boşaltılır, yoksa pazar boş kalır.
  select h.gun into v_bos from gizli.hafta_gunleri(p_ogrenci, v_bu_hafta) h where h.yazan = 'site' and h.gun <= gizli.bugun();
  if found and gizli.bugun() < v_bu_hafta + 6 then
    select coalesce(min(h.gun) filter (where h.secim = 'calisir'), v_bu_hafta + 6) into v_bos
    from gizli.hafta_gunleri(p_ogrenci, v_bu_hafta) h where h.gun > gizli.bugun();
    insert into public.ogrenci_gunu (ogrenci_id, gun, secim, yazan) values (p_ogrenci, v_bos, 'dinlenme', 'site')
    on conflict (ogrenci_id, gun) do update set secim = 'dinlenme', yazan = 'site', degisti_at = now();
  end if;
end $$;

-- ---------------------------------------------------------------- öğrenci

create function public.sinifim_yanlis() returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform gizli.yetki(gizli.ben_ogrenci() is not null);
  insert into public.baslangic_yaniti (ogrenci_id, sinif_dogru) values (gizli.ben_ogrenci(), false)
  on conflict (ogrenci_id) do update set sinif_dogru = false;
end $$;

create function public.kitabim_yok(p_ders text) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform gizli.yetki(gizli.ben_ogrenci() is not null);
  if not exists (select 1 from public.ders where ad = p_ders) then
    raise exception 'Böyle bir ders yok';
  end if;
  insert into public.baslangic_yaniti (ogrenci_id, kitap_yok) values (gizli.ben_ogrenci(), array[p_ders])
  on conflict (ogrenci_id) do update set kitap_yok = array_append(public.baslangic_yaniti.kitap_yok, p_ders)
    where not p_ders = any (public.baslangic_yaniti.kitap_yok);
end $$;

-- Sınırı aşan gün var mı? Resmî tatilde koç bilerek görev koyabilir. Yalnız başlanmış görevlerden oluşan gün engel değildir.
create function gizli.asan_gun(p_program uuid, p_ilk date) returns date
language sql stable security definer set search_path = ''
as $$
  select h.gun
  from public.haftalik_program p
  cross join lateral public.haftanin_gunleri(p.ogrenci_id, p.hafta_basi) h
  join public.gorev g on g.program_id = p.id and g.gun = h.gun and g.silindi_at is null and not g.sigmadi
  left join public.gorev_isareti i on i.gorev_id = g.id
  where p.id = p_program and h.gun >= p_ilk and h.secim <> 'tatil'
  group by h.gun, h.sinir
  having count(*) > h.sinir and count(*) filter (where i.gorev_id is null) > 0
  order by h.gun limit 1
$$;

-- Hafta içinde gün değişince görevlerin yeni yeri. Öğrenci görevin içeriğini değiştiremez, yalnız gününü.
-- p_yerler: [{"anahtar": "…", "gun": "2026-12-29"}]. Boş gün: bu haftaya sığmadı.
-- p_dinlenme: haftada boş gün kalmayınca ekranın önerdiği gün; site başka gün seçtiyse onun yerine geçer.
create function public.haftam_yaz(p_hafta date, p_gunler jsonb, p_yerler jsonb default '[]', p_dinlenme date default null) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_ben uuid := gizli.ben_ogrenci();
  v_program uuid;
  g public.gorev;
  x record;
begin
  perform gizli.yetki(v_ben is not null);
  if exists (select 1 from jsonb_to_recordset(p_gunler) as r (gun date) where r.gun is null or r.gun not between p_hafta and p_hafta + 6) then
    raise exception 'Gün bu haftada değil';
  end if;
  perform public.gunleri_yaz(v_ben, p_gunler);
  if p_dinlenme > gizli.bugun()
    and exists (select 1 from gizli.hafta_gunleri(v_ben, p_hafta) h where h.yazan = 'site' and h.gun <> p_dinlenme)
    and exists (select 1 from gizli.hafta_gunleri(v_ben, p_hafta) h where h.gun = p_dinlenme and h.secim = 'calisir') then
    delete from public.ogrenci_gunu where ogrenci_id = v_ben and yazan = 'site' and ogrenci_secimi is null and gun between p_hafta and p_hafta + 6;
    update public.ogrenci_gunu set secim = ogrenci_secimi, yazan = 'ogrenci' where ogrenci_id = v_ben and yazan = 'site' and gun between p_hafta and p_hafta + 6;
    insert into public.ogrenci_gunu (ogrenci_id, gun, secim, yazan) values (v_ben, p_dinlenme, 'dinlenme', 'site')
    on conflict (ogrenci_id, gun) do update set secim = 'dinlenme', yazan = 'site', degisti_at = now();
  end if;
  select id into v_program from public.haftalik_program
  where ogrenci_id = v_ben and hafta_basi = p_hafta and gonderildi_at is not null for update;
  if v_program is null then
    return;
  end if;
  for x in select * from jsonb_to_recordset(p_yerler) as r (anahtar text, gun date) loop
    select * into g from public.gorev where program_id = v_program and coalesce(anahtar, id::text) = x.anahtar and silindi_at is null;
    if g.id is null or exists (select 1 from public.gorev_isareti where gorev_id = g.id) or (g.gun <= gizli.bugun() and not g.sigmadi) then
      raise exception 'Bu görev taşınamaz';
    end if;
    if x.gun <= gizli.bugun() or x.gun not between p_hafta and p_hafta + 6 then
      raise exception 'Görev yalnız bu haftanın kalan günlerine taşınır';
    end if;
    update public.gorev set gun = coalesce(x.gun, gun), sigmadi = x.gun is null where id = g.id;
  end loop;
  if gizli.asan_gun(v_program, gizli.bugun() + 1) is not null then
    raise exception 'Bir güne sınırından çok görev düştü';
  end if;
end $$;

-- ---------------------------------------------------------------- koç

-- Öğrencinin kitaplarındaki konular ve sıradaki test. Konuda ana kitap varsa o, yoksa ilk eklenen onaylı kitap.
-- Sıradaki: koçun sıraya aldığı, yoksa işlenen son testten sonraki ilk boş, o da yoksa atlanan.
create function public.kitap_konulari(p_ogrenci uuid)
returns table (ders text, konu text, kitap text, kitap_id uuid, siradaki int, soru int, son int)
language sql stable security definer set search_path = ''
as $$
  with k as (
    select distinct on (t.konu_id) t.konu_id, b.id as kitap_id, b.ad as kitap, b.ders_id
    from public.ogrenci_kitap ok
    join public.kitap b on b.id = ok.kitap_id
    join public.kitap_test t on t.kitap_id = b.id and t.konu_id is not null
    left join public.ana_kitap a on a.ogrenci_kitap_id = ok.id and a.konu_id = t.konu_id
    where ok.ogrenci_id = p_ogrenci and ok.durum = 'onayli'
      and (p_ogrenci = gizli.ben_ogrenci() or p_ogrenci in (select gizli.yonettigim()))
    order by t.konu_id, a.ogrenci_kitap_id is null, b.ad, b.id
  ), t as (
    select k.*, x.soru_sayisi, row_number() over (partition by k.konu_id order by x.sira)::int as no,
      o.durum, coalesce(p.plan_disi, false) as plan_disi, coalesce(p.siraya_alindi, false) as sirada
    from k join public.kitap_test x on x.kitap_id = k.kitap_id and x.konu_id = k.konu_id
    left join public.ogrenci_testi o on o.ogrenci_id = p_ogrenci and o.kitap_test_id = x.id
    left join public.test_plani p on p.ogrenci_id = p_ogrenci and p.kitap_test_id = x.id
  ), s as (
    select t.*, max(no) filter (where durum in ('yapildi', 'sonucsuz', 'onceden', 'yarim')) over (partition by konu_id) as islenen,
      max(no) over (partition by konu_id) as son
    from t
  )
  select d.ad, u.ad, s.kitap, s.kitap_id, coalesce(y.no, s.son + 1), coalesce(y.soru_sayisi, s.soru_sayisi), s.son
  from s
  join public.ders d on d.id = s.ders_id
  join public.konu u on u.id = s.konu_id and u.onay_at is not null
  left join lateral (
    select z.no, z.soru_sayisi from s z
    where z.konu_id = s.konu_id and not z.plan_disi and (z.durum is null or z.durum in ('yarim', 'atlandi'))
    order by z.sirada desc, z.no > coalesce(z.islenen, 0) desc, z.no limit 1
  ) y on true
  where s.no = 1
  order by d.sira, u.sira, u.ad
$$;

create function public.sinif_dogru(p_ogrenci uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform gizli.yetki(p_ogrenci in (select gizli.yonettigim()));
  update public.baslangic_yaniti set sinif_dogru = true where ogrenci_id = p_ogrenci;
end $$;

-- Taslağı saklar. p_gonder ise ya da program gönderilmişse görevler de yazılır, öğrenciye hemen geçer.
-- p_gunler: gunleri_yaz ile aynı. p_gorevler: [{"anahtar", "gun", "is", "ders", "konu", "baslik", "kaynak", "soru", "sure", "neden", "no", "sigmadi", "ek"}]
-- Başlanan ve günü geçen görev değişmez. Yarım iş "kalan-<görev>" anahtarıyla gelir, eskisinin devamı olur.
create function public.program_yaz(p_ogrenci uuid, p_hafta date, p_taslak jsonb, p_gunler jsonb default '[]', p_gorevler jsonb default '[]', p_gonder boolean default false, p_aciklama text default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_bugun date := gizli.bugun();
  o public.ogrenci;
  p public.haftalik_program;
  g public.gorev;
  e public.gorev;
  x record;
  v_ders uuid; v_konu uuid; v_test uuid; v_devir int; v_onceki uuid;
  v_genel boolean;
begin
  perform gizli.yetki(p_ogrenci in (select gizli.yonettigim()));
  if p_hafta is null or p_hafta not between date_trunc('week', v_bugun)::date and v_bugun + 28 then
    raise exception 'Bu haftanın programı yazılamaz';
  end if;
  select * into o from public.ogrenci where id = p_ogrenci for update;
  if jsonb_array_length(p_gunler) > 0 then
    perform public.gunleri_yaz(p_ogrenci, p_gunler);
  end if;
  insert into public.program_taslagi (ogrenci_id, hafta_basi, taslak) values (p_ogrenci, p_hafta, p_taslak)
  on conflict (ogrenci_id, hafta_basi) do update set taslak = excluded.taslak, degisti_at = now();

  select * into p from public.haftalik_program where ogrenci_id = p_ogrenci and hafta_basi = p_hafta for update;
  if not p_gonder and p.gonderildi_at is null then
    return;
  end if;
  if o.koc_onayi_at is null then
    raise exception 'Önce “Bu öğrencim” diyerek hesabı onayla';
  end if;
  if jsonb_array_length(p_gorevler) > 90 then
    raise exception 'Programda çok fazla görev var';
  end if;
  if p.id is null then
    insert into public.haftalik_program (ogrenci_id, hafta_basi) values (p_ogrenci, p_hafta) returning * into p;
  end if;
  update public.haftalik_program set aciklama = nullif(btrim(p_aciklama), '')
  where id = p.id and aciklama is distinct from nullif(btrim(p_aciklama), '');

  -- Listeden çıkan görev silinir; başlanan ve günü geçen kalır.
  update public.gorev y set silindi_at = now()
  where y.program_id = p.id and y.silindi_at is null and (y.gun >= v_bugun or y.sigmadi or p.gonderildi_at is null)
    and not exists (select 1 from public.gorev_isareti i where i.gorev_id = y.id)
    and not exists (select 1 from jsonb_to_recordset(p_gorevler) as r (anahtar text) where r.anahtar = coalesce(y.anahtar, y.id::text));

  for x in
    select r.*, z.sira from jsonb_array_elements(p_gorevler) with ordinality z (v, sira)
    cross join lateral jsonb_to_record(z.v) as r (anahtar text, gun int, "is" text, ders text, konu text, baslik text,
      kaynak text, soru int, sure int, neden text, no int, sigmadi boolean, ek jsonb)
  loop
    e := null;
    select * into e from public.gorev y where y.program_id = p.id and y.silindi_at is null and coalesce(y.anahtar, y.id::text) = x.anahtar;
    if e.id is not null and (exists (select 1 from public.gorev_isareti i where i.gorev_id = e.id)
      or (p.gonderildi_at is not null and e.gun < v_bugun and not e.sigmadi)) then
      continue;
    end if;
    if x.gun not between 0 and 6 or (p_hafta + x.gun < v_bugun and x.sigmadi is not true) then
      raise exception 'Geçen güne görev konmaz';
    end if;
    v_genel := coalesce((x.ek ->> 'genel')::boolean, false);
    v_ders := null; v_konu := null; v_test := null; v_devir := 0; v_onceki := null;
    if not v_genel then
      select id into v_ders from public.ders where sinav = o.sinav and ad = x.ders;
      if v_ders is null then
        raise exception 'Böyle bir ders yok: %', x.ders;
      end if;
      select id into v_konu from public.konu where ders_id = v_ders and ad = x.konu and onay_at is not null
      order by program = o.program desc, sinif = o.sinif desc, ust_id is null desc limit 1;
    end if;
    if x.anahtar like 'kalan-%' then
      -- Yarım kalan işin devamı. Eskisi öğrencinin kendi görevi olmalı ve en çok iki kez devredilir.
      select * into g from public.gorev y where y.id = substr(x.anahtar, 7)::uuid and y.ogrenci_id = p_ogrenci and y.silindi_at is null;
      if g.id is null or g.devir_sayisi >= 2 or g.gun >= v_bugun
        or exists (select 1 from public.gorev y where y.onceki_id = g.id and y.silindi_at is null and y.id is distinct from e.id)
        or exists (select 1 from public.gorev_isareti i where i.gorev_id = g.id and (i.durum = 'yapildi' or i.kontrol_at is not null)) then
        raise exception 'Bu görev devredilemez';
      end if;
      v_onceki := g.id; v_devir := g.devir_sayisi + 1; v_test := g.kitap_test_id;
    elsif x."is" = 'test' and x.no is not null and x.ek ->> 'aralik' is null then
      select t.id into v_test from (
        select t.id, t.soru_sayisi, row_number() over (order by t.sira) as no from public.kitap_test t
        where t.konu_id = v_konu and t.kitap_id = (select k.kitap_id from public.kitap_konulari(p_ogrenci) k where k.ders = x.ders and k.konu = x.konu limit 1)
      ) t where t.no = x.no;
    end if;
    if e.id is null then
      insert into public.gorev (program_id, ogrenci_id, gun, sira, tur, ders_id, konu_id, baslik, kaynak, kitap_test_id, soru_sayisi, sure_dk, neden, onceki_id, devir_sayisi, anahtar, ek, sigmadi)
      values (p.id, p_ogrenci, p_hafta + x.gun, x.sira, case x."is" when 'ogren' then 'konu_ogren' else x."is" end, v_ders, v_konu, x.baslik, x.kaynak, v_test,
        x.soru, x.sure, coalesce(x.neden, ''), v_onceki, v_devir, x.anahtar, coalesce(x.ek, '{}'), coalesce(x.sigmadi, false));
    else
      update public.gorev set gun = p_hafta + x.gun, sira = x.sira, tur = case x."is" when 'ogren' then 'konu_ogren' else x."is" end,
        ders_id = v_ders, konu_id = v_konu, baslik = x.baslik, kaynak = x.kaynak, kitap_test_id = v_test, soru_sayisi = x.soru,
        sure_dk = x.sure, neden = coalesce(x.neden, ''), ek = coalesce(x.ek, '{}'), sigmadi = coalesce(x.sigmadi, false)
      where id = e.id;
    end if;
  end loop;

  if gizli.asan_gun(p.id, v_bugun) is not null then
    raise exception 'Bir günde sınırdan çok görev var';
  end if;
  if p.gonderildi_at is null then
    -- Öğrencinin hiç çalışamadığı hafta boş gidebilir.
    if not exists (select 1 from public.gorev where program_id = p.id and silindi_at is null and not sigmadi)
      and exists (select 1 from public.haftanin_gunleri(p_ogrenci, p_hafta) h where h.gun >= v_bugun and h.sinir > 0) then
      raise exception 'Programda görev yok';
    end if;
    update public.haftalik_program set gonderildi_at = now(), ogrenci_acti_at = null where id = p.id;
  end if;
end $$;

grant execute on function
  public.sinifim_yanlis(), public.kitabim_yok(text), public.haftam_yaz(date, jsonb, jsonb, date), public.kitap_konulari(uuid),
  public.sinif_dogru(uuid), public.program_yaz(uuid, date, jsonb, jsonb, jsonb, boolean, text)
to authenticated;
grant all on public.program_taslagi to service_role;
grant execute on all functions in schema public, gizli, sunucu to service_role;
