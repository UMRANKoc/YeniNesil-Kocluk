-- Video ve kamp: ortak kamp listeleri, öğrencinin kendi kampı ve programla bağı.
--
-- Bitiş, tempo ve kayma hesabını site yapar (src/kamp/mantik.ts). Burası kampın kaydını, videoların durumunu ve
-- kimin neyi değiştirebildiğini tutar. Videonun bitmesi ayrıca yazılmaz: programdaki görevin işaretinden bulunur.

insert into public.ayar (anahtar, deger) values
  -- Pilotta denenecek sayılar. pay: not alma payı. enUzun: bundan uzun video iki parçadır. olculen: izleme bu yüzdeyi geçince site ölçmüş sayılır.
  ('kamp', '{"pay": 1.5, "enUzun": 45, "kampDisi": 5, "enAzGorev": 4, "tekrarGunu": 30, "oneriTempo": 2, "olculen": 80}');

-- ---------------------------------------------------------------- ortak listeler

alter table public.kamp
  -- Not alma payı artık ayardadır.
  drop column calisma_payi,
  add column kanal text not null default '' check (length(kanal) <= 120);
-- Koç aynı listeyi yeniden getirince yenisi açılmaz. Tek videoda "v:" ile başlar.
create unique index kamp_listesi_tek on public.kamp (ekleyen_id, youtube_listesi);
alter table public.kamp_video
  -- Listeden çıkarılan video yeni kampa gitmez, süren kampta durur.
  add column listede boolean not null default true,
  -- YouTube'dan silindi ya da gizlendi.
  add column kalkti_at timestamptz;

-- ---------------------------------------------------------------- öğrencinin kampı

drop policy oku on public.kamp;
drop policy oku on public.kamp_video;
drop table public.ogrenci_kamp;

create table public.ogrenci_kamp (
  id uuid primary key default gen_random_uuid(),
  ogrenci_id uuid not null references public.ogrenci (id) on delete cascade,
  -- Videolarının geldiği ortak liste
  kamp_id uuid not null references public.kamp (id),
  ders_id uuid not null references public.ders (id),
  ad text not null check (length(ad) between 1 and 120),
  -- Haftada kaç video
  tempo int not null default 2 check (tempo between 1 and 4),
  hiz numeric not null default 1 check (hiz in (1, 1.25, 1.5)),
  -- İlk haftanın pazartesisi
  basla date not null check (extract(isodow from basla) = 1),
  -- Kurulduğu gün hesaplanan bitiş. Hiç değişmez.
  ilk date not null,
  en_gec date not null,
  -- Son hesaplanan bitiş. Velinin gördüğü tarih budur; program gidince ve koç kampı değiştirince yenilenir.
  bitis date not null,
  neden text not null default 'Program yenilendi' check (neden in ('Koç yanıtı beklendi', 'Program yenilendi', 'Okul yoğundu')),
  neden_bitis date,
  soruldu date,
  durdu_at timestamptz,
  -- İlk videosu programla gitti. Boşken öğrenci ve veli görmez.
  gosterildi_at timestamptz,
  kuruldu_at timestamptz not null default clock_timestamp(),
  unique (id, ogrenci_id)
);
create index on public.ogrenci_kamp (ogrenci_id);
create index on public.ogrenci_kamp (kamp_id);

create table public.ogrenci_kamp_videosu (
  ogrenci_kamp_id uuid not null,
  ogrenci_id uuid not null,
  video_id uuid not null references public.kamp_video (id),
  konu_id uuid not null references public.konu (id),
  -- Konudaki sırası
  no int not null check (no between 1 and 400),
  sira int not null,
  -- Koç çıkardı. Geri alınınca yerine döner.
  cikti_at timestamptz,
  primary key (ogrenci_kamp_id, video_id),
  unique (ogrenci_kamp_id, sira),
  foreign key (ogrenci_kamp_id, ogrenci_id) references public.ogrenci_kamp (id, ogrenci_id) on delete cascade
);
create index on public.ogrenci_kamp_videosu (ogrenci_id, video_id);
create index on public.ogrenci_kamp_videosu (video_id);
create index on public.ogrenci_kamp_videosu (konu_id);
create index if not exists gorev_videosu on public.gorev (ogrenci_id, video_id) where video_id is not null;

do $$
declare t text;
begin
  foreach t in array array['ogrenci_kamp', 'ogrenci_kamp_videosu'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    -- Yazma yalnız kamp_kur, kamp_yaz ve program_yaz ile.
    execute format('grant select on public.%I to authenticated', t);
    execute format('create trigger kayit after insert or update or delete on public.%I for each row execute function gizli.kaydet()', t);
  end loop;
end $$;
-- Öğrenci kampını ilk videosu gidince görür.
create policy oku on public.ogrenci_kamp for select to authenticated
  using ((ogrenci_id = (select gizli.ben_ogrenci()) and gosterildi_at is not null) or ogrenci_id in (select gizli.yonettigim()));
create policy oku on public.ogrenci_kamp_videosu for select to authenticated
  using ((ogrenci_id = (select gizli.ben_ogrenci()) and ogrenci_kamp_id in (select id from public.ogrenci_kamp)) or ogrenci_id in (select gizli.yonettigim()));
create policy oku on public.kamp for select to authenticated using (
  (select gizli.personel_mi())
  or id in (select ok.kamp_id from public.ogrenci_kamp ok where ok.ogrenci_id = (select gizli.ben_ogrenci()))
);
create policy oku on public.kamp_video for select to authenticated using (
  (select gizli.personel_mi())
  or id in (select v.video_id from public.ogrenci_kamp_videosu v where v.ogrenci_id = (select gizli.ben_ogrenci()))
);

-- Veli kampın yalnız adını ve bitişini görür, videoların dökümünü görmez.
create function public.veli_kamplari(p_ogrenci uuid)
returns table (ad text, bitis date, ilk date, neden text)
language sql stable security definer set search_path = ''
as $$
  select k.ad, k.bitis, k.ilk, k.neden from public.ogrenci_kamp k
  where k.ogrenci_id = p_ogrenci and k.gosterildi_at is not null and k.durdu_at is null
    and (p_ogrenci in (select gizli.cocuklarim()) or p_ogrenci = gizli.ben_ogrenci() or p_ogrenci in (select gizli.yonettigim()))
    and exists (select 1 from public.ogrenci_kamp_videosu v where v.ogrenci_kamp_id = k.id and v.cikti_at is null
      and not exists (select 1 from public.gorev g join public.gorev_isareti i on i.gorev_id = g.id and i.durum = 'yapildi'
        where g.ogrenci_id = k.ogrenci_id and g.video_id = v.video_id and g.tur <> 'video' and g.silindi_at is null))
  order by k.kuruldu_at, k.id
$$;

-- ---------------------------------------------------------------- okuma

-- Koçun Kamplar ekranı. p_hafta: programı yazılacak ilk hafta. p_ogrenci boşsa koçun bütün öğrencileri.
create function public.kamplarim(p_hafta date, p_ogrenci uuid default null) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_bugun date := gizli.bugun();
  v_kisiler uuid[];
begin
  select coalesce(array_agg(o.id), '{}') into v_kisiler from public.ogrenci o
  where o.id in (select gizli.ogrencilerim()) and o.koc_onayi_at is not null and (p_ogrenci is null or o.id = p_ogrenci);
  perform gizli.yetki(gizli.rolum() = 'koc' and (p_ogrenci is null or p_ogrenci in (select gizli.ogrencilerim())));
  if p_hafta is null or extract(isodow from p_hafta) <> 1 or p_hafta not between v_bugun - 7 and v_bugun + 14 then
    raise exception 'Hafta hatalı';
  end if;
  return jsonb_build_object(
    'ayar', (select deger from public.ayar where anahtar = 'kamp'),
    'sinavlar', (select deger -> 'sinavlar' from public.ayar where anahtar = 'kitap'),
    'sinir', (select deger from public.ayar where anahtar = 'gunluk_sinir'),
    'tatiller', (select coalesce(jsonb_agg(t.gun order by t.gun), '[]') from public.tatil t where t.gun >= v_bugun - 21),
    'ogrenciler', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', o.id, 'ad', h.ad, 'sinif', o.sinif, 'sube', o.sube, 'sinav', o.sinav, 'sinav_yili', o.sinav_yili, 'dershane', gizli.dershaneli(o.id),
        'ilk_hafta', y.hafta,
        -- Tatil olan gün öğrencinin kendi seçimiyle sayılır; tatili hesap ayrıca düşer.
        'gunler', (select jsonb_agg(case g.secim when 'tatil' then g.ogrenci_secimi else g.secim end order by g.gun) from gizli.hafta_gunleri(o.id, y.hafta) g),
        'verilen', s.verilen, 'yapilan', s.yapilan,
        'bitirdi', (select coalesce(jsonb_agg(distinct k.ad), '[]') from public.islenen_konu i join public.konu k on k.id = i.konu_id where i.ogrenci_id = o.id),
        'eksik', (select coalesce(jsonb_agg(distinct k.ad), '[]') from public.deneme_eksigi e join public.konu k on k.id = e.konu_id
          where e.programa and e.deneme_id = (select d.id from public.deneme d where d.ogrenci_id = o.id and d.silindi_at is null and d.itiraz_at is null order by d.tarih desc, d.girildi_at desc limit 1))
      ) order by h.ad, o.id), '[]')
      from public.ogrenci o join public.hesap h on h.id = o.id
      cross join lateral (select min(p_hafta + 7 * n) as hafta from generate_series(0, 5) n
        where not exists (select 1 from public.haftalik_program p where p.ogrenci_id = o.id and p.hafta_basi = p_hafta + 7 * n and p.gonderildi_at is not null)) y
      cross join lateral (select count(*)::int as verilen, count(*) filter (where i.durum = 'yapildi')::int as yapilan
        from public.gorev g join public.haftalik_program p on p.id = g.program_id and p.gonderildi_at is not null
        left join public.gorev_isareti i on i.gorev_id = g.id
        where g.ogrenci_id = o.id and g.silindi_at is null and not g.sigmadi and g.gun between v_bugun - 14 and v_bugun - 1) s
      where o.id = any (v_kisiler)),
    'kamplar', (
      select coalesce(jsonb_agg(jsonb_build_object('id', k.id, 'ogrenci_id', k.ogrenci_id, 'ad', k.ad, 'ders', d.ad, 'tempo', k.tempo, 'hiz', k.hiz, 'basla', k.basla,
        'ilk', k.ilk, 'en_gec', k.en_gec, 'bitis', k.bitis, 'neden', k.neden, 'neden_bitis', k.neden_bitis, 'soruldu', k.soruldu,
        'durdu', k.durdu_at is not null, 'yeni', k.gosterildi_at is null, 'videolar', v.l) order by k.kuruldu_at, k.id), '[]')
      from public.ogrenci_kamp k join public.ders d on d.id = k.ders_id
      cross join lateral (
        select jsonb_agg(jsonb_build_object('id', x.video_id, 'konu', c.ad, 'no', x.no, 'sn', y.sure_sn, 'gomulebilir', y.gomulebilir, 'cocuk', y.cocuklara_yonelik,
          'kalkti', y.kalkti_at is not null, 'izlenen', coalesce(z.izlenen_yuzde, 0), 'bitti', iv.durum is not null, 'takildi', case when iv.takildi and iv.kontrol_at is null then iv.isaretlendi_at end,
          -- Testi, o videonun ardından gelen görevdir.
          'test', (select max(g.gun) from public.gorev g join public.gorev_isareti i on i.gorev_id = g.id and i.durum = 'yapildi'
            where g.ogrenci_id = k.ogrenci_id and g.video_id = x.video_id and g.tur <> 'video' and g.silindi_at is null),
          -- Gönderilmiş programda duruyor, daha işaretlenmedi: yeniden önerilmez.
          'videosu_programda', exists (select 1 from public.gorev g join public.haftalik_program p on p.id = g.program_id and p.gonderildi_at is not null
            where g.ogrenci_id = k.ogrenci_id and g.video_id = x.video_id and g.tur = 'video' and g.silindi_at is null and not g.sigmadi and g.gun >= v_bugun
              and not exists (select 1 from public.gorev_isareti i where i.gorev_id = g.id)),
          'testi_programda', exists (select 1 from public.gorev g join public.haftalik_program p on p.id = g.program_id and p.gonderildi_at is not null
            where g.ogrenci_id = k.ogrenci_id and g.video_id = x.video_id and g.tur <> 'video' and g.silindi_at is null and not g.sigmadi and g.gun >= v_bugun
              and not exists (select 1 from public.gorev_isareti i where i.gorev_id = g.id))
        ) order by x.sira) as l
        from public.ogrenci_kamp_videosu x join public.kamp_video y on y.id = x.video_id join public.konu c on c.id = x.konu_id
        left join public.video_ilerleme z on z.ogrenci_id = x.ogrenci_id and z.video_id = x.video_id
        left join lateral (select i.durum, i.takildi, i.kontrol_at, i.isaretlendi_at from public.gorev g join public.gorev_isareti i on i.gorev_id = g.id and i.durum = 'yapildi'
          where g.ogrenci_id = x.ogrenci_id and g.video_id = x.video_id and g.tur = 'video' and g.silindi_at is null order by i.isaretlendi_at desc limit 1) iv on true
        where x.ogrenci_kamp_id = k.id and x.cikti_at is null) v
      where k.ogrenci_id = any (v_kisiler)),
    'kayitli', (
      select coalesce(jsonb_agg(jsonb_build_object('id', k.id, 'ad', k.ad, 'kanal', k.kanal, 'sayi', k.sayi) order by k.ad, k.id), '[]')
      from (select k.id, k.ad, k.kanal, (select count(*) from public.kamp_video v where v.kamp_id = k.id and v.listede and v.kalkti_at is null) as sayi from public.kamp k
        where exists (select 1 from public.ogrenci_kamp ok where ok.kamp_id = k.id)) k where k.sayi > 1)
  );
end $$;

-- Bir listenin videoları ve bağlanabilecekleri konular. Konusu yazılmamış videoyu site başlığından bulur ya da koça sorar.
create function public.kamp_listesi(p_kamp uuid) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  k public.kamp;
begin
  perform gizli.yetki(gizli.rolum() = 'koc');
  select * into k from public.kamp where id = p_kamp;
  if k.id is null then raise exception 'Bu liste artık yok'; end if;
  return jsonb_build_object('ad', k.ad, 'kanal', k.kanal,
    'videolar', (select coalesce(jsonb_agg(jsonb_build_object('id', v.id, 'baslik', v.baslik, 'sn', v.sure_sn, 'gomulebilir', v.gomulebilir, 'cocuk', v.cocuklara_yonelik,
        'ders', d.ad, 'konu', c.ad) order by v.sira), '[]')
      from public.kamp_video v left join public.konu c on c.id = v.konu_id and c.onay_at is not null left join public.ders d on d.id = c.ders_id
      where v.kamp_id = k.id and v.listede and v.kalkti_at is null),
    'konular', (select coalesce(jsonb_agg(jsonb_build_object('ders', x.ders, 'ad', x.ad) order by x.sinav, x.ders_sira, x.sira, x.ad), '[]')
      from (select d.ad as ders, c.ad, min(d.sinav) as sinav, min(d.sira) as ders_sira, min(c.sira) as sira from public.konu c join public.ders d on d.id = c.ders_id
        where c.ust_id is null and c.onay_at is not null group by d.ad, c.ad) x));
end $$;

-- ---------------------------------------------------------------- yazma

-- p_kamp: {"ogrenci", "ad", "ders", "tempo", "hiz", "basla", "ilk", "enGec", "videolar": [{"id", "konu", "no"}]}
create function public.kamp_kur(p_kamp jsonb) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  o public.ogrenci;
  v_ders uuid;
  v_kamp uuid;
  v_id uuid;
  v_eksik text;
begin
  perform gizli.yetki((p_kamp ->> 'ogrenci')::uuid in (select gizli.ogrencilerim()));
  select * into o from public.ogrenci where id = (p_kamp ->> 'ogrenci')::uuid for update;
  if o.koc_onayi_at is null then raise exception 'Önce “Bu öğrencim” diyerek hesabı onayla'; end if;
  if jsonb_array_length(p_kamp -> 'videolar') not between 1 and 400 then raise exception 'En az 1, en çok 400 video seç'; end if;
  if length(btrim(coalesce(p_kamp ->> 'ad', ''))) not between 1 and 120 then raise exception 'Kampın adını yaz'; end if;
  if (p_kamp ->> 'tempo')::int not between 1 and 4 or (p_kamp ->> 'hiz')::numeric not in (1, 1.25, 1.5) then raise exception 'Haftada kaç video olacağını seç'; end if;
  if extract(isodow from (p_kamp ->> 'basla')::date) <> 1 or not (p_kamp ->> 'basla')::date <= (p_kamp ->> 'ilk')::date
    or not (p_kamp ->> 'ilk')::date <= (p_kamp ->> 'enGec')::date then
    raise exception 'Kampın tarihleri hatalı';
  end if;
  if (select count(*) from public.ogrenci_kamp k where k.ogrenci_id = o.id) >= 30 then raise exception 'Bu öğrencinin çok fazla kampı var'; end if;
  select id into v_ders from public.ders where sinav = o.sinav and ad = p_kamp ->> 'ders';
  if v_ders is null then raise exception 'Bu ders öğrencinin sınavında yok: %', p_kamp ->> 'ders'; end if;

  create temp table if not exists yeni_video (video uuid, konu uuid, konu_ad text, no int, sira bigint) on commit drop;
  truncate pg_temp.yeni_video;
  insert into pg_temp.yeni_video
  select (x.v ->> 'id')::uuid, (select c.id from public.konu c where c.ders_id = v_ders and c.ad = x.v ->> 'konu' and c.onay_at is not null
      order by c.program = o.program desc, c.sinif = o.sinif desc, c.ust_id is null desc limit 1), x.v ->> 'konu', (x.v ->> 'no')::int, x.n
  from jsonb_array_elements(p_kamp -> 'videolar') with ordinality x (v, n);
  select string_agg(distinct konu_ad, ', ') into v_eksik from pg_temp.yeni_video where konu is null;
  if v_eksik is not null then raise exception 'Bu konu sitede yok: %', left(v_eksik, 200); end if;
  if exists (select 1 from pg_temp.yeni_video y where coalesce(y.no, 0) not between 1 and 400) or (select count(distinct video) from pg_temp.yeni_video) <> (select count(*) from pg_temp.yeni_video)
    or exists (select 1 from pg_temp.yeni_video y where not exists (select 1 from public.kamp_video v where v.id = y.video and v.kalkti_at is null)) then
    raise exception 'Videolar değişti, listeyi yeniden getir';
  end if;

  select v.kamp_id into v_kamp from pg_temp.yeni_video y join public.kamp_video v on v.id = y.video order by y.sira limit 1;
  insert into public.ogrenci_kamp (ogrenci_id, kamp_id, ders_id, ad, tempo, hiz, basla, ilk, en_gec, bitis)
  values (o.id, v_kamp, v_ders, btrim(p_kamp ->> 'ad'), (p_kamp ->> 'tempo')::int, (p_kamp ->> 'hiz')::numeric, (p_kamp ->> 'basla')::date,
    (p_kamp ->> 'ilk')::date, (p_kamp ->> 'enGec')::date, (p_kamp ->> 'ilk')::date) returning id into v_id;
  insert into public.ogrenci_kamp_videosu (ogrenci_kamp_id, ogrenci_id, video_id, konu_id, no, sira)
  select v_id, o.id, y.video, y.konu, y.no, y.sira from pg_temp.yeni_video y;
  -- Listeyi getiren koçun konu kararı, liste yeniden kullanılınca sorulmaz.
  update public.kamp_video v set konu_id = y.konu from pg_temp.yeni_video y
  where v.id = y.video and v.konu_id is null and v.kamp_id in (select k.id from public.kamp k where k.ekleyen_id = auth.uid());
  return v_id;
end $$;

-- Yalnız kurma geri alınırken: programla giden kamp silinmez, durdurulur.
create function public.kamp_sil(p_kamp uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform gizli.yetki(exists (select 1 from public.ogrenci_kamp k where k.id = p_kamp and k.ogrenci_id in (select gizli.ogrencilerim())));
  delete from public.ogrenci_kamp where id = p_kamp and gosterildi_at is null;
  if not found then raise exception 'Bu kamp programla gitti. İstersen durdurabilirsin.'; end if;
end $$;

-- Yalnız verilen alanlar değişir. acilan: koç açıkladı, testi verilecek. takilan: bunun geri alınması.
-- cikan, giren: kamptan çıkarılan ve geri konan videolar. yerine: {"eski video": "yeni video"}. p_mesaj: takıldığı yer sorulurken öğrenciye gider.
create function public.kamp_yaz(p_kamp uuid, p_yeni jsonb, p_mesaj text default null) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  k public.ogrenci_kamp;
  x record;
begin
  select * into k from public.ogrenci_kamp where id = p_kamp for update;
  perform gizli.yetki(k.id is not null and k.ogrenci_id in (select gizli.ogrencilerim()));
  if (p_yeni ->> 'tempo')::int not between 1 and 4 or (p_yeni ->> 'hiz')::numeric not in (1, 1.25, 1.5)
    or p_yeni ->> 'neden' not in ('Koç yanıtı beklendi', 'Program yenilendi', 'Okul yoğundu')
    or (p_yeni ->> 'enGec')::date not between k.basla and k.basla + 1500 or (p_yeni ->> 'bitis')::date not between k.basla and k.basla + 1500 then
    raise exception 'Kamp bilgisi hatalı';
  end if;
  update public.ogrenci_kamp set
    tempo = coalesce((p_yeni ->> 'tempo')::int, tempo), hiz = coalesce((p_yeni ->> 'hiz')::numeric, hiz),
    en_gec = coalesce((p_yeni ->> 'enGec')::date, en_gec), bitis = coalesce((p_yeni ->> 'bitis')::date, bitis),
    neden = coalesce(p_yeni ->> 'neden', neden),
    neden_bitis = case when p_yeni ? 'nedenBitis' then (p_yeni ->> 'nedenBitis')::date else neden_bitis end,
    soruldu = case when p_yeni ? 'soruldu' then (p_yeni ->> 'soruldu')::date else soruldu end,
    durdu_at = case when not p_yeni ? 'durdu' then durdu_at when (p_yeni ->> 'durdu')::boolean then coalesce(durdu_at, now()) end
  where id = k.id;

  update public.gorev_isareti i set takildi = coalesce((p_yeni -> 'takilan') @> to_jsonb(g.video_id::text), false)
  from public.gorev g join public.ogrenci_kamp_videosu v on v.ogrenci_kamp_id = k.id and v.video_id = g.video_id
  where i.gorev_id = g.id and g.ogrenci_id = k.ogrenci_id and g.tur = 'video' and g.silindi_at is null and i.durum = 'yapildi'
    and ((i.takildi and (p_yeni -> 'acilan') @> to_jsonb(g.video_id::text)) or (not i.takildi and (p_yeni -> 'takilan') @> to_jsonb(g.video_id::text)));

  for x in select key::uuid as eski, value::uuid as yeni from jsonb_each_text(coalesce(p_yeni -> 'yerine', '{}')) loop
    if not exists (select 1 from public.kamp_video v where v.id = x.yeni) then raise exception 'Bu video bulunamadı, bağlantıyı yeniden yapıştır'; end if;
    if exists (select 1 from public.ogrenci_kamp_videosu v where v.ogrenci_kamp_id = k.id and v.video_id = x.yeni) then raise exception 'Bu video zaten kampta'; end if;
    update public.ogrenci_kamp_videosu set video_id = x.yeni where ogrenci_kamp_id = k.id and video_id = x.eski;
    if not found then raise exception 'Bu video kampta yok'; end if;
  end loop;

  update public.ogrenci_kamp_videosu v set cikti_at = case when (p_yeni -> 'cikan') @> to_jsonb(v.video_id::text) then now() end
  where v.ogrenci_kamp_id = k.id and ((v.cikti_at is null and (p_yeni -> 'cikan') @> to_jsonb(v.video_id::text)) or (v.cikti_at is not null and (p_yeni -> 'giren') @> to_jsonb(v.video_id::text)));
  if not exists (select 1 from public.ogrenci_kamp_videosu v where v.ogrenci_kamp_id = k.id and v.cikti_at is null) then
    raise exception 'Kampta en az bir video kalmalı. İstersen kampı durdur.';
  end if;

  if p_mesaj is not null then
    perform public.mesaj_yap(jsonb_build_object('tur', 'gonder', 'id', gen_random_uuid(), 'yazisma', public.yazisma_ac(k.ogrenci_id), 'yazi', p_mesaj));
  end if;
end $$;

-- "videolar" işlevi, bağlantıyı getirenin ikinci adımı geçmiş bir koç olduğunu buradan anlar.
create function public.koc_kimligi() returns uuid
language sql stable security definer set search_path = ''
as $$ select auth.uid() where gizli.rolum() = 'koc' $$;

-- ---------------------------------------------------------------- YouTube'dan gelen liste (yalnız "videolar" işlevi yazar)

-- Koçun getirdiği listeyi yazar. Var olan videonun konusu ve numarası değişmez.
-- p_videolar: [{"id": YouTube numarası, "baslik", "sn", "gomulebilir", "cocuk"}], listedeki sırasıyla.
create function sunucu.kamp_listesi_yaz(p_koc uuid, p_liste text, p_ad text, p_kanal text, p_videolar jsonb) returns uuid
language plpgsql set search_path = ''
as $$
declare
  v_id uuid;
begin
  insert into public.kamp as k (ekleyen_id, youtube_listesi, ad, kanal) values (p_koc, p_liste, left(coalesce(nullif(btrim(p_ad), ''), 'YouTube listesi'), 120), left(coalesce(btrim(p_kanal), ''), 120))
  on conflict (ekleyen_id, youtube_listesi) do update set ad = excluded.ad, kanal = excluded.kanal returning id into v_id;
  -- Sıra tek olmalı: önce eskiler yana çekilir.
  update public.kamp_video set sira = sira + 100000, listede = false where kamp_id = v_id;
  with y as (
    select x.*, row_number() over (order by n) as yer from (
      select distinct on (v ->> 'id') v ->> 'id' as id, v ->> 'baslik' as baslik, (v ->> 'sn')::int as sn, (v ->> 'gomulebilir')::boolean as gomulebilir, (v ->> 'cocuk')::boolean as cocuk, n
      from jsonb_array_elements(p_videolar) with ordinality z (v, n) order by v ->> 'id', n) x
  ), d as (
    update public.kamp_video v set sira = y.yer, listede = true, baslik = left(y.baslik, 200), sure_sn = greatest(1, y.sn), gomulebilir = y.gomulebilir,
      cocuklara_yonelik = y.cocuk, youtube_yenilendi_at = now(), kalkti_at = null
    from y where v.kamp_id = v_id and v.youtube_id = y.id returning v.youtube_id
  )
  insert into public.kamp_video (kamp_id, sira, baslik, youtube_id, sure_sn, gomulebilir, cocuklara_yonelik)
  select v_id, y.yer, left(y.baslik, 200), y.id, greatest(1, y.sn), y.gomulebilir, y.cocuk from y where y.id not in (select youtube_id from d);
  return v_id;
end $$;

-- YouTube bilgisi 30 günden eski tutulmaz: günü yaklaşanlar yeniden sorulur, kullanılmayan liste silinir.
create function sunucu.eskiyen_videolar(p_en_cok int default 500) returns setof text
language plpgsql set search_path = ''
as $$
begin
  delete from public.kamp k where k.youtube_listesi is not null
    and not exists (select 1 from public.ogrenci_kamp ok where ok.kamp_id = k.id)
    and not exists (select 1 from public.kamp_video v join public.ogrenci_kamp_videosu x on x.video_id = v.id where v.kamp_id = k.id)
    and not exists (select 1 from public.kamp_video v join public.gorev g on g.video_id = v.id where v.kamp_id = k.id)
    and not exists (select 1 from public.kamp_video v where v.kamp_id = k.id and v.youtube_yenilendi_at > now() - interval '25 days');
  return query select v.youtube_id from public.kamp_video v where v.youtube_yenilendi_at < now() - interval '25 days'
    group by v.youtube_id order by min(v.youtube_yenilendi_at) limit p_en_cok;
end $$;

-- p_sorulan: YouTube'a sorulan numaralar. p_videolar: yanıt gelenler. Yanıtı gelmeyen video kalkmıştır.
create function sunucu.videolari_yenile(p_sorulan text[], p_videolar jsonb) returns int
language plpgsql set search_path = ''
as $$
declare
  n int;
begin
  update public.kamp_video v set baslik = left(y.baslik, 200), sure_sn = greatest(1, y.sn), gomulebilir = y.gomulebilir, cocuklara_yonelik = y.cocuk, kalkti_at = null, youtube_yenilendi_at = now()
  from jsonb_to_recordset(p_videolar) as y (id text, baslik text, sn int, gomulebilir boolean, cocuk boolean) where v.youtube_id = y.id;
  update public.kamp_video v set kalkti_at = coalesce(v.kalkti_at, now()), youtube_yenilendi_at = now()
  where v.youtube_id = any (p_sorulan) and not exists (select 1 from jsonb_to_recordset(p_videolar) as y (id text) where y.id = v.youtube_id);
  get diagnostics n = row_count;
  return n;
end $$;

-- ---------------------------------------------------------------- program ile bağ

-- Önceki hâlinden farkı: kampın videosu ve testi göreve bağlanır, kamp ilk videosuyla birlikte öğrenciye açılır.
create or replace function public.program_yaz(p_ogrenci uuid, p_hafta date, p_taslak jsonb, p_gunler jsonb default '[]', p_gorevler jsonb default '[]', p_gonder boolean default false, p_aciklama text default null)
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
  v_ders uuid; v_konu uuid; v_test uuid; v_devir int; v_onceki uuid; v_video uuid;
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
    v_ders := null; v_konu := null; v_test := null; v_devir := 0; v_onceki := null; v_video := null;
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
      v_onceki := g.id; v_devir := g.devir_sayisi + 1; v_test := g.kitap_test_id; v_video := g.video_id;
    elsif x."is" = 'test' and x.no is not null and x.ek ->> 'aralik' is null then
      select t.id into v_test from (
        select t.id, t.soru_sayisi, row_number() over (order by t.sira) as no from public.kitap_test t
        where t.konu_id = v_konu and t.kitap_id = (select k.kitap_id from public.kitap_konulari(p_ogrenci) k where k.ders = x.ders and k.konu = x.konu limit 1)
      ) t where t.no = x.no;
    end if;
    -- Kampın videosu ve testi: anahtar "kv-<kamp>-<video>" ya da "kt-<kamp>-<video>". Elle konan videoda konusu ve sırası.
    if x.anahtar ~ '^k[vt]-[0-9a-f-]{36}-[0-9a-f-]{36}$' then
      select v.video_id into v_video from public.ogrenci_kamp_videosu v
      where v.ogrenci_id = p_ogrenci and v.ogrenci_kamp_id = substr(x.anahtar, 4, 36)::uuid and v.video_id = substr(x.anahtar, 41)::uuid and v.cikti_at is null;
    elsif x."is" = 'video' and v_onceki is null then
      select v.video_id into v_video from public.ogrenci_kamp_videosu v join public.ogrenci_kamp k on k.id = v.ogrenci_kamp_id and k.durdu_at is null
      where v.ogrenci_id = p_ogrenci and v.konu_id = v_konu and v.no = x.no and v.cikti_at is null order by k.kuruldu_at limit 1;
    end if;
    if e.id is null then
      insert into public.gorev (program_id, ogrenci_id, gun, sira, tur, ders_id, konu_id, baslik, kaynak, kitap_test_id, video_id, soru_sayisi, sure_dk, neden, onceki_id, devir_sayisi, anahtar, ek, sigmadi)
      values (p.id, p_ogrenci, p_hafta + x.gun, x.sira, case x."is" when 'ogren' then 'konu_ogren' else x."is" end, v_ders, v_konu, x.baslik, x.kaynak, v_test, v_video,
        x.soru, x.sure, coalesce(x.neden, ''), v_onceki, v_devir, x.anahtar, coalesce(x.ek, '{}'), coalesce(x.sigmadi, false));
    else
      update public.gorev set gun = p_hafta + x.gun, sira = x.sira, tur = case x."is" when 'ogren' then 'konu_ogren' else x."is" end,
        ders_id = v_ders, konu_id = v_konu, baslik = x.baslik, kaynak = x.kaynak, kitap_test_id = v_test, video_id = v_video, soru_sayisi = x.soru,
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
  update public.ogrenci_kamp k set gosterildi_at = now()
  where k.ogrenci_id = p_ogrenci and k.gosterildi_at is null and exists (select 1 from public.gorev y join public.ogrenci_kamp_videosu v on v.video_id = y.video_id
    where v.ogrenci_kamp_id = k.id and y.program_id = p.id and y.silindi_at is null);
end $$;

grant execute on function
  public.veli_kamplari(uuid), public.kamplarim(date, uuid), public.kamp_listesi(uuid), public.koc_kimligi(), public.kamp_kur(jsonb), public.kamp_sil(uuid), public.kamp_yaz(uuid, jsonb, text)
to authenticated;
grant execute on all functions in schema public, gizli, sunucu to service_role;
