-- Kazanımlı karne: yükleme, kaydetme, geri alma, kazanım-konu bağı, itiraz ve izli düzeltme.
-- Bu dosya kendi izin ve satır kurallarını da taşır (en altta).
--
-- Akış: dosya yükleyenin cihazında okunur, okunanlar yazılır (karne_yukle) -> sorunlular çözülür -> kaydedilir.
-- Kaydedilene dek hiçbir sayı denemeye girmez.

insert into public.ayar (anahtar, deger) values
  -- Hukukçu onayından önce açılmaz.
  ('karne_yukleme_acik', 'false'),
  -- Fotoğraftan okuma ücretli olabilir.
  ('karne_fotograf_acik', 'false');

create function gizli.ayar_acik(p_anahtar text) returns boolean
language sql stable security definer set search_path = ''
as $$ select coalesce((select deger = 'true'::jsonb from public.ayar where anahtar = p_anahtar), false) $$;

-- ---------------------------------------------------------------- deneme ekleri

alter table public.deneme
  add column yayin text check (length(yayin) between 1 and 120),
  -- Doluysa sayılar karneden gelmiştir. Veli de görür: "Karne 24 Aralık'ta yüklendi."
  add column karne_yuklendi_at timestamptz,
  -- Doluysa itiraz sürüyor: nete, eğilime ve programa girmez, veli saati durur.
  add column itiraz_at timestamptz;

-- Programa giren en çok 3 konu. Öbürleri yalnız işaretlenmiştir.
alter table public.deneme_eksigi add column programa boolean not null default false;

-- Veli bu denemeyi gördü mü? Silinen ve itiraz edilen deneme, ancak daha önce açıldıysa görünür.
create function gizli.veliye_acildi(d public.deneme) returns boolean
language sql stable set search_path = ''
as $$ select d.veliye_acik_at <= least(now(), d.silindi_at, d.itiraz_at) $$;

-- Öğrencinin şu an düzeltebildiği denemeler.
create function gizli.duzeltebildigim() returns setof uuid
language sql stable security definer set search_path = ''
as $$
  select d.id from public.deneme d
  where d.ogrenci_id = gizli.ben_ogrenci() and d.silindi_at is null and d.itiraz_at is null
$$;

-- Sayıları görünen denemeler. Velide silinen ve itiraz edilenin yalnız adı kalır.
create function gizli.sayisini_gordugum() returns setof uuid
language sql stable security definer set search_path = ''
as $$
  select d.id from public.deneme d
  where d.ogrenci_id = gizli.ben_ogrenci()
    or d.ogrenci_id in (select gizli.yonettigim())
    or (d.ogrenci_id in (select gizli.cocuklarim()) and gizli.veliye_acildi(d)
      and d.silindi_at is null and d.itiraz_at is null)
$$;

create or replace view public.deneme_neti with (security_invoker = true) as
  select dd.deneme_id, dd.ogrenci_id, dd.ders_id, dd.dogru, dd.yanlis, dd.bos,
    round(dd.dogru - case when s.yanlis_goturen > 0 then dd.yanlis::numeric / s.yanlis_goturen else 0 end, 2) as net,
    -- Toplama, eğilime ve programa yalnız bunlar girer.
    d.silindi_at is null and d.itiraz_at is null as sayilir
  from public.deneme_ders dd
  join public.deneme d on d.id = dd.deneme_id
  join public.sinav_sablonu s on s.id = d.sablon_id;

-- Düzeltmenin izi. Veli yalnız deneme ona açıldıktan sonrakileri görür.
create table public.deneme_duzeltmesi (
  id bigint generated always as identity primary key,
  deneme_id uuid not null,
  ogrenci_id uuid not null,
  an timestamptz not null default now(),
  yapan_id uuid references public.hesap (id) on delete set null,
  alan text not null check (alan in ('net', 'yayin', 'ad', 'tarih')),
  ders_id uuid references public.ders (id),
  -- Boşsa o ders "çözülmedi" idi.
  eski text,
  yeni text,
  veli_gorur boolean not null,
  foreign key (deneme_id, ogrenci_id) references public.deneme (id, ogrenci_id) on delete cascade
);
create index on public.deneme_duzeltmesi (deneme_id);

create function gizli.ders_izi() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  d public.deneme;
  v_oran numeric;
  v_ders uuid := case when tg_op = 'DELETE' then old.ders_id else new.ders_id end;
  v_eski text;
  v_yeni text;
begin
  select * into d from public.deneme where id = case when tg_op = 'DELETE' then old.deneme_id else new.deneme_id end;
  -- Kimse görmeden önceki elle düzeltme iz bırakmaz. Karnenin sayısı değişirse koç bilsin.
  if d.id is null or d.silindi_at is not null or not (gizli.veliye_acildi(d) or (d.karne_yuklendi_at is not null and tg_op = 'UPDATE')) then
    return null;
  end if;
  select nullif(yanlis_goturen, 0) into v_oran from public.sinav_sablonu where id = d.sablon_id;
  if tg_op <> 'INSERT' then
    v_eski := round(old.dogru - coalesce(old.yanlis / v_oran, 0), 2)::text;
  end if;
  if tg_op <> 'DELETE' then
    v_yeni := round(new.dogru - coalesce(new.yanlis / v_oran, 0), 2)::text;
  end if;
  if tg_op = 'UPDATE' and (old.dogru, old.yanlis, old.bos) = (new.dogru, new.yanlis, new.bos) then
    return null;
  end if;
  insert into public.deneme_duzeltmesi (deneme_id, ogrenci_id, yapan_id, alan, ders_id, eski, yeni, veli_gorur)
  values (d.id, d.ogrenci_id, auth.uid(), 'net', v_ders, v_eski, v_yeni, gizli.veliye_acildi(d));
  return null;
end $$;
create trigger ders_izi after insert or update or delete on public.deneme_ders
  for each row execute function gizli.ders_izi();

create function gizli.deneme_izi() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.silindi_at is null and gizli.veliye_acildi(new) then
    insert into public.deneme_duzeltmesi (deneme_id, ogrenci_id, yapan_id, alan, eski, yeni, veli_gorur)
    select new.id, new.ogrenci_id, auth.uid(), x.alan, x.eski, x.yeni, true
    from (values ('yayin', old.yayin, new.yayin), ('ad', old.ad, new.ad), ('tarih', old.tarih::text, new.tarih::text))
      as x (alan, eski, yeni)
    where x.eski is distinct from x.yeni;
  end if;
  return null;
end $$;
create trigger deneme_izi after update of yayin, ad, tarih on public.deneme
  for each row execute function gizli.deneme_izi();

-- ---------------------------------------------------------------- kazanımlar

-- Karnedeki cümle ile konunun bağı. Koç bir kez bağlar, sonraki karnelerde hatırlanır.
create table public.kazanim (
  id uuid primary key default gen_random_uuid(),
  yayin text not null check (length(yayin) between 1 and 120 and yayin !~ '[0-9]{11}'),
  ders_id uuid not null references public.ders (id),
  -- Yan yana 11 rakam TC kimlik numarası olabilir, kaydedilmez.
  cumle text not null check (length(cumle) between 1 and 300 and cumle !~ '[0-9]{11}'),
  konu_id uuid references public.konu (id),
  -- "Konuya bağlanmasın": bir daha sorulmaz.
  baglanmasin boolean not null default false,
  -- Boşsa bağı site kurmuştur.
  baglayan_id uuid references public.hesap (id) on delete set null,
  check (konu_id is null or not baglanmasin)
);
create unique index kazanim_anahtari on public.kazanim (gizli.sade(yayin), ders_id, gizli.sade(cumle));

create table public.deneme_kazanimi (
  deneme_id uuid not null,
  ogrenci_id uuid not null,
  kazanim_id uuid not null references public.kazanim (id),
  yanlis int not null check (yanlis >= 0),
  bos int not null check (bos >= 0),
  primary key (deneme_id, kazanim_id),
  foreign key (deneme_id, ogrenci_id) references public.deneme (id, ogrenci_id) on delete cascade
);
create index on public.deneme_kazanimi (kazanim_id);

-- Kazanımı bulur, yoksa açar. Cümlede o dersin tek bir üst konusunun adı geçiyorsa kendisi bağlar.
create function gizli.kazanim_bul(p_yayin text, p_ders uuid, p_cumle text, p_program text) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_id uuid;
  v_konu uuid;
begin
  select (array_agg(k.id))[1] into v_konu from public.konu k
  where k.ders_id = p_ders and k.program = p_program and k.onay_at is not null and k.ust_id is null
    and (position(gizli.sade(k.ad) in gizli.sade(p_cumle)) > 0
      -- Son ses yumuşayabilir: "Basınç", "basıncı"; "Çokluk", "çokluğu".
      or (gizli.sade(k.ad) ~ '[ckpt]$' and position(
        regexp_replace(gizli.sade(k.ad), '.$', '') || translate(right(gizli.sade(k.ad), 1), 'ckpt', 'cgbd') in gizli.sade(p_cumle)) > 0))
  having count(*) = 1;
  insert into public.kazanim (yayin, ders_id, cumle, konu_id) values (p_yayin, p_ders, p_cumle, v_konu)
  on conflict do nothing returning id into v_id;
  if v_id is null then
    select id into v_id from public.kazanim
    where gizli.sade(yayin) = gizli.sade(p_yayin) and ders_id = p_ders and gizli.sade(cumle) = gizli.sade(p_cumle);
  end if;
  return v_id;
end $$;

-- p_konu boşsa "Konuya bağlanmasın". Bağı kuran koç ve yönetici değiştirir.
-- Öğrencinin daha önce seçtiği konular değişmez.
create function public.kazanim_bagla(p_kazanim uuid, p_konu uuid default null) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  k public.kazanim;
begin
  select * into k from public.kazanim where id = p_kazanim for update;
  -- Koç, yalnız kendi öğrencisinin karnesinde geçen kazanımı bağlar.
  perform gizli.yetki(k.id is not null and gizli.personel_mi()
    and (gizli.yonetici_mi() or exists (
      select 1 from public.deneme_kazanimi dk where dk.kazanim_id = k.id and dk.ogrenci_id in (select gizli.ogrencilerim())))
    and (k.baglayan_id is null or k.baglayan_id = auth.uid() or gizli.yonetici_mi()));
  if p_konu is not null and not exists (
    select 1 from public.konu where id = p_konu and ders_id = k.ders_id and onay_at is not null
  ) then
    raise exception 'Konu bu dersin onaylı konusu değil';
  end if;
  update public.kazanim set konu_id = p_konu, baglanmasin = p_konu is null, baglayan_id = auth.uid() where id = p_kazanim;
end $$;

-- ---------------------------------------------------------------- yükleme

-- Tek yüklemenin karneleri. Dosyanın kendisi sunucuya hiç gelmez; iş bitince bu kayıt da silinir.
create table public.karne_dosyasi (
  id uuid primary key default gen_random_uuid(),
  yukleyen_id uuid not null default auth.uid() references public.hesap (id) on delete cascade,
  -- Öğrenci kendi karnesini yüklediyse doludur. Boşsa koçun sınıf dosyasıdır.
  ogrenci_id uuid references public.ogrenci (id) on delete cascade,
  tur text not null default 'pdf' check (tur in ('pdf', 'foto')),
  durum text not null default 'okunuyor' check (durum in ('okunuyor', 'okundu', 'okunamadi', 'karne_degil', 'taninmadi', 'baskasinin')),
  yuklendi_at timestamptz not null default now(),
  check (ogrenci_id is null or ogrenci_id = yukleyen_id)
);
create index on public.karne_dosyasi (yukleyen_id);
create index on public.karne_dosyasi (ogrenci_id);

create table public.karne_kaydi (
  id uuid primary key default gen_random_uuid(),
  koc_id uuid not null default auth.uid() references public.hesap (id) on delete cascade,
  kaydedildi_at timestamptz not null default now(),
  geri_alindi_at timestamptz
);
create index on public.karne_kaydi (koc_id, kaydedildi_at);

create table public.karne (
  id uuid primary key default gen_random_uuid(),
  dosya_id uuid references public.karne_dosyasi (id) on delete set null,
  -- Koç yüklediyse o koç, öğrenci yüklediyse öğrenci.
  yukleyen_id uuid not null references public.hesap (id) on delete cascade,
  -- Kişi belli olana dek boştur ve karneyi yalnız yükleyen görür.
  ogrenci_id uuid references public.ogrenci (id) on delete cascade,
  karnedeki_ad text check (length(karnedeki_ad) <= 120 and karnedeki_ad !~ '[0-9]{11}'),
  karnedeki_sinif text check (length(karnedeki_sinif) <= 20),
  sablon_id uuid references public.sinav_sablonu (id),
  yayin text check (length(yayin) between 1 and 120 and yayin !~ '[0-9]{11}'),
  ad text check (length(ad) between 1 and 120 and ad !~ '[0-9]{11}'),
  tarih date check (tarih >= '2024-01-01'),
  -- [{ders_id, dogru, yanlis, bos, net}] okunamayan sayı boş gelir, tahmin edilmez.
  dersler jsonb not null default '[]',
  -- Karnede yazan hâli. Koç ya da öğrenci düzeltince yalnız "dersler" değişir.
  okunan jsonb not null default '[]',
  -- [{ders_id, cumle, yanlis, bos}]
  kazanimlar jsonb not null default '[]',
  toplam_net numeric,
  -- "Karnede böyle": sayılar tutmadığı hâlde kişi onayladı. Koça işaret düşer.
  karnede_boyle boolean not null default false,
  -- Aynı denemenin başka karnesi varken bunun geçmesine koç karar verdi.
  yerine_gecsin boolean not null default false,
  -- Dosyadaki yeri.
  sira bigint generated always as identity,
  -- Kişi neden kendiliğinden bulunmadı ve kim olabilir.
  neden text check (length(neden) <= 200),
  adaylar uuid[] not null default '{}',
  -- Bekleyen karneye koç karar verdi: "Kararımı değiştir" bunu geri alır.
  cozuldu boolean not null default false,
  -- Boşsa kaydedilmeye hazırdır.
  sorun text check (sorun in ('kisi', 'bilgi', 'sayi', 'iki_karne')),
  durum text not null default 'bekliyor'
    check (durum in ('bekliyor', 'bekletildi', 'istendi', 'kaydedildi', 'geri_alindi', 'vazgecildi')),
  deneme_id uuid references public.deneme (id) on delete set null,
  -- Öğrencinin telefonunun verdiği numara: yeni açılan deneme bunu alır.
  yeni_id uuid,
  kayit_id uuid references public.karne_kaydi (id) on delete set null,
  kaydedildi_at timestamptz,
  -- Koçun yüklediği karneye öğrenci baktı mı?
  ogrenci_bakti_at timestamptz,
  -- Karneden önce elle girilmiş hâli: farkı göstermek ve geri almak için.
  onceki jsonb
);
create index on public.karne (dosya_id);
create index on public.karne (ogrenci_id);
create index on public.karne (deneme_id);
create index on public.karne (kayit_id);

-- Karnede kaydetmeye engel ne var?
create function gizli.karne_sorunu(k public.karne) returns text
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_oran int;
  v_toplam numeric;
  v_kotu boolean;
  v_tutmuyor boolean;
begin
  if k.ogrenci_id is null then
    return 'kisi';
  end if;
  select s.yanlis_goturen into v_oran from public.sinav_sablonu s
  join public.ogrenci o on o.id = k.ogrenci_id and o.sinav = s.sinav
  where s.id = k.sablon_id and s.yayinda;
  if v_oran is null or k.ad is null or k.yayin is null or k.tarih is null or k.tarih > gizli.bugun()
    or jsonb_array_length(k.dersler) = 0 then
    return 'bilgi';
  end if;
  select
    bool_or(sd.soru_sayisi is null or x.yanlis is null or x.bos is null or x.yanlis < 0 or x.bos < 0
      or x.yanlis + x.bos > sd.soru_sayisi) or count(*) > count(distinct x.ders_id),
    -- Doğru sayısı da net de yoksa karşılaştıracak bir şey yoktur, kişi onaylar.
    bool_or(coalesce(x.dogru <> sd.soru_sayisi - x.yanlis - x.bos, false) or (x.dogru is null and x.net is null)
      or coalesce(abs(x.net - y.net) > 0.01, false)),
    sum(y.net)
  into v_kotu, v_tutmuyor, v_toplam
  from jsonb_to_recordset(k.dersler) as x (ders_id uuid, dogru int, yanlis int, bos int, net numeric)
  left join public.sinav_sablonu_ders sd on sd.sablon_id = k.sablon_id and sd.ders_id = x.ders_id
  cross join lateral (
    select sd.soru_sayisi - x.yanlis - x.bos - coalesce(x.yanlis::numeric / nullif(v_oran, 0), 0) as net
  ) y;
  if v_kotu or (not k.karnede_boyle and (v_tutmuyor or coalesce(abs(k.toplam_net - v_toplam) > 0.05, false))) then
    return 'sayi';
  end if;
  return null;
end $$;

-- Okunan bilgiden yalnız tanınan alanlar kalır: TC, okul numarası ve sıralama buraya gelse de atılır.
create function gizli.karne_kurali() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.durum in ('bekliyor', 'bekletildi', 'istendi') then
    select coalesce(jsonb_agg(jsonb_build_object('ders_id', x.ders_id, 'dogru', x.dogru, 'yanlis', x.yanlis,
      'bos', x.bos, 'net', x.net)), '[]')
    into new.dersler
    from jsonb_to_recordset(new.dersler) as x (ders_id uuid, dogru int, yanlis int, bos int, net numeric);
    select coalesce(jsonb_agg(jsonb_build_object('ders_id', x.ders_id, 'cumle', x.cumle, 'yanlis', x.yanlis, 'bos', x.bos)), '[]')
    into new.kazanimlar
    from jsonb_to_recordset(new.kazanimlar) as x (ders_id uuid, cumle text, yanlis int, bos int)
    where x.ders_id is not null and x.yanlis >= 0 and x.bos >= 0
      and length(x.cumle) between 1 and 300 and x.cumle !~ '[0-9]{11}';
    -- 'iki_karne' yalnız kaydederken anlaşılır; koç karar verince ya da kişi değişince kalkar.
    if new.sorun is distinct from 'iki_karne' or new.yerine_gecsin or gizli.karne_sorunu(new) is not null then
      new.sorun := gizli.karne_sorunu(new);
    end if;
  end if;
  return new;
end $$;
create trigger karne_kurali before insert or update on public.karne
  for each row execute function gizli.karne_kurali();

-- Koçun ya da öğrencinin üzerinde karar verebildiği karneler.
-- Kişisi belli karnede öğrencinin şimdiki koçu, belli olmayanda yükleyen söz sahibidir.
create function gizli.karnelerim() returns setof uuid
language sql stable security definer set search_path = ''
as $$
  select k.id from public.karne k
  where (k.ogrenci_id = gizli.ben_ogrenci() and k.yukleyen_id = auth.uid())
    or k.ogrenci_id in (select gizli.yonettigim())
    or (k.ogrenci_id is null and k.yukleyen_id = auth.uid() and gizli.personel_mi())
$$;

-- Bekleyen karneyi çözer: kişi, eksik sayı, deneme bilgisi. Boş verilen alan değişmez.
create function public.karne_coz(
  p_karne uuid, p_ogrenci uuid default null, p_dersler jsonb default null, p_yayin text default null, p_ad text default null,
  p_tarih date default null, p_sablon uuid default null, p_karnede_boyle boolean default null, p_yerine_gecsin boolean default null
) returns text
language plpgsql security definer set search_path = ''
as $$
declare
  v_sorun text;
begin
  perform gizli.yetki(p_karne in (select gizli.karnelerim()));
  -- Kişiyi ve iki karneden hangisinin geçeceğini yalnız koç seçer.
  perform gizli.yetki(p_ogrenci is null or p_ogrenci in (select gizli.yonettigim()));
  -- Öğrencinin kendi yüklediği karne başkasına yazılamaz.
  perform gizli.yetki(p_ogrenci is null or not exists (
    select 1 from public.karne k join public.hesap h on h.id = k.yukleyen_id
    where k.id = p_karne and h.rol = 'ogrenci' and h.id <> p_ogrenci));
  perform gizli.yetki(p_yerine_gecsin is null or gizli.personel_mi());
  update public.karne set
    ogrenci_id = coalesce(p_ogrenci, ogrenci_id), dersler = coalesce(p_dersler, dersler),
    yayin = coalesce(p_yayin, yayin), ad = coalesce(p_ad, ad), tarih = coalesce(p_tarih, tarih),
    sablon_id = coalesce(p_sablon, sablon_id),
    -- Sayı değişince eski "Karnede böyle" onayı düşer.
    karnede_boyle = coalesce(p_karnede_boyle, karnede_boyle and p_dersler is null),
    -- Koçun kararı o anki sayılar içindir: öğrenci bir şey değiştirirse düşer.
    yerine_gecsin = gizli.personel_mi() and coalesce(p_yerine_gecsin, yerine_gecsin),
    -- Yeni bilgiyle kaydederken yeniden bakılır.
    sorun = null,
    durum = 'bekliyor'
  where id = p_karne and durum in ('bekliyor', 'bekletildi', 'istendi')
  returning sorun into v_sorun;
  if not found then
    raise exception 'Bu karne artık beklemiyor';
  end if;
  return v_sorun;
end $$;

-- "Şimdilik beklet", "Öğrenciden iste", "Vazgeç"
create function public.karne_beklet(p_karne uuid, p_durum text) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform gizli.yetki(p_karne in (select gizli.karnelerim()) and (p_durum = 'vazgecildi' or gizli.personel_mi()));
  if p_durum not in ('bekletildi', 'istendi', 'vazgecildi') then
    raise exception 'Durum tanınmadı';
  end if;
  update public.karne set durum = p_durum where id = p_karne and durum in ('bekliyor', 'bekletildi', 'istendi');
  if not found then
    raise exception 'Bu karne artık beklemiyor';
  end if;
end $$;

-- ---------------------------------------------------------------- kaydetme ve geri alma

create function gizli.deneme_dersleri(p_deneme uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('ders_id', ders_id, 'dogru', dogru, 'yanlis', yanlis, 'bos', bos) order by ders_id), '[]')
  from public.deneme_ders where deneme_id = p_deneme
$$;

-- Hazır karneleri kaydeder. Sorunu olanlar kaydedilmez, beklemede kalır ve dönen listede yer almaz.
-- Aynı deneme elle girilmişse tek kayıt kalır: karnedeki sayılar geçer, veli saati değişmez.
create function public.karne_kaydet(p_karneler uuid[]) returns table (karne uuid, deneme uuid)
language plpgsql security definer set search_path = ''
as $$
declare
  k public.karne;
  d public.deneme;
  v_kayit uuid;
  v_onceki jsonb;
  v_yeni jsonb;
  v_program text;
begin
  perform gizli.yetki(cardinality(p_karneler) > 0
    and not exists (select 1 from unnest(p_karneler) x where x not in (select gizli.karnelerim()) or x is null));
  if gizli.personel_mi() then
    insert into public.karne_kaydi (koc_id) values (auth.uid()) returning id into v_kayit;
  end if;
  for k in
    select x.* from public.karne x where x.id = any (p_karneler) order by x.id for update
  loop
    continue when k.durum not in ('bekliyor', 'bekletildi', 'istendi') or gizli.karne_sorunu(k) is not null;
    -- Aynı öğrenciye aynı anda iki kayıt, iki deneme açmasın.
    select o.program into v_program from public.ogrenci o where o.id = k.ogrenci_id for update;

    -- karne sütunundaki ad çakışmasın diye tablo adları açık yazılır.
    select x.* into d from public.deneme x
    where x.ogrenci_id = k.ogrenci_id and x.sablon_id = k.sablon_id and x.tarih = k.tarih and x.silindi_at is null
      and x.kapsam = 'tam' and (gizli.sade(x.ad) = gizli.sade(k.ad) or gizli.sade(x.yayin) = gizli.sade(k.yayin))
      and exists (select 1 from public.deneme_ders dd
        join jsonb_array_elements(k.dersler) y on (y ->> 'ders_id')::uuid = dd.ders_id where dd.deneme_id = x.id)
    order by x.girildi_at limit 1 for update;

    select jsonb_agg(jsonb_build_object('ders_id', x.ders_id, 'dogru', sd.soru_sayisi - x.yanlis - x.bos,
      'yanlis', x.yanlis, 'bos', x.bos) order by x.ders_id)
    into v_yeni
    from jsonb_to_recordset(k.dersler) as x (ders_id uuid, yanlis int, bos int)
    join public.sinav_sablonu_ders sd on sd.sablon_id = k.sablon_id and sd.ders_id = x.ders_id;

    v_onceki := null;
    if d.id is null then
      insert into public.deneme (id, ogrenci_id, sablon_id, ad, tarih, yayin, karne_yuklendi_at)
      values (coalesce(k.yeni_id, gen_random_uuid()), k.ogrenci_id, k.sablon_id, k.ad, k.tarih, k.yayin, now()) returning * into d;
    else
      v_onceki := gizli.deneme_dersleri(d.id);
      -- İki farklı karne varsa koça sorulur.
      if d.karne_yuklendi_at is not null and (
        (not k.yerine_gecsin and (d.itiraz_at is not null or v_onceki <> v_yeni))
        or (d.itiraz_at is not null and not gizli.personel_mi())
      ) then
        update public.karne x set sorun = 'iki_karne', yerine_gecsin = false where x.id = k.id;
        continue;
      end if;
      v_onceki := jsonb_build_object('yayin', d.yayin, 'karne_yuklendi_at', d.karne_yuklendi_at, 'dersler', v_onceki,
        'kazanimlar', (select coalesce(jsonb_agg(to_jsonb(x) - 'ogrenci_id'), '[]') from public.deneme_kazanimi x where x.deneme_id = d.id),
        'konular', (select coalesce(jsonb_agg(to_jsonb(x) - 'ogrenci_id'), '[]') from public.deneme_eksigi x where x.deneme_id = d.id),
        -- Bundan sonraki izler karnenindir, geri alınınca onlar da gider.
        'son_iz', (select coalesce(max(x.id), 0) from public.deneme_duzeltmesi x where x.deneme_id = d.id));
      update public.deneme x set yayin = k.yayin, karne_yuklendi_at = now() where x.id = d.id;
      delete from public.deneme_kazanimi x where x.deneme_id = d.id;
    end if;

    insert into public.deneme_ders (deneme_id, ogrenci_id, ders_id, dogru, yanlis, bos)
    select d.id, k.ogrenci_id, x.ders_id, x.dogru, x.yanlis, x.bos
    from jsonb_to_recordset(v_yeni) as x (ders_id uuid, dogru int, yanlis int, bos int)
    on conflict (deneme_id, ders_id) do update
      set dogru = excluded.dogru, yanlis = excluded.yanlis, bos = excluded.bos;

    -- Kazanımların toplamı dersin kaçan sorusunu aşıyorsa yanlış okunmuştur, o dersinki kullanılmaz.
    insert into public.deneme_kazanimi (deneme_id, ogrenci_id, kazanim_id, yanlis, bos)
    select d.id, k.ogrenci_id, z.kazanim_id, sum(z.yanlis), sum(z.bos)
    from (
      select gizli.kazanim_bul(k.yayin, x.ders_id, x.cumle, v_program) as kazanim_id, x.yanlis, x.bos
      from (
        select y.*, sum(y.yanlis) over w as ty, sum(y.bos) over w as tb
        from jsonb_to_recordset(k.kazanimlar) as y (ders_id uuid, cumle text, yanlis int, bos int)
        window w as (partition by y.ders_id)
      ) x
      join jsonb_to_recordset(v_yeni) as v (ders_id uuid, yanlis int, bos int) on v.ders_id = x.ders_id
      where x.ty <= v.yanlis and x.tb <= v.bos and x.yanlis + x.bos > 0
    ) z
    group by z.kazanim_id;

    update public.karne x set durum = 'kaydedildi', sorun = null, deneme_id = d.id, kayit_id = v_kayit,
      kaydedildi_at = clock_timestamp(), onceki = v_onceki where x.id = k.id;
    -- Öğrenciden istenmiş karne yüklendiyse o satır kapanır.
    update public.karne x set durum = 'vazgecildi'
    where x.ogrenci_id = k.ogrenci_id and coalesce(x.tarih, k.tarih) = k.tarih and x.durum = 'istendi' and x.id <> k.id;
    karne := k.id;
    deneme := d.id;
    return next;
  end loop;
  if v_kayit is not null and not exists (select 1 from public.karne x where x.kayit_id = v_kayit) then
    delete from public.karne_kaydi x where x.id = v_kayit;
  end if;
end $$;

-- İtirazı kapatır. Veli daha görmemişse duran saat, durduğu süre kadar ileri alınır.
create function gizli.itirazi_kapat(p_deneme uuid, p_sonuc text) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  update public.deneme set
    veliye_acik_at = case when veliye_acik_at > itiraz_at then veliye_acik_at + (now() - itiraz_at) else veliye_acik_at end,
    itiraz_at = null
  where id = p_deneme and itiraz_at is not null;
  update public.deneme_itirazi set kapandi_at = now(), sonuc = p_sonuc where deneme_id = p_deneme and kapandi_at is null;
end $$;

create function gizli.karneyi_kaldir(p_karne uuid, p_ayir boolean) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  k public.karne;
  d public.deneme;
  v_acildi boolean;
begin
  select * into k from public.karne where id = p_karne for update;
  if k.durum <> 'kaydedildi' then
    raise exception 'Bu karne kayıtlı değil';
  end if;
  if p_ayir and k.dersler = '[]' then
    raise exception 'Karnenin dosyası silindi, ayrılamaz; geri alınabilir';
  end if;
  if exists (select 1 from public.karne x where x.deneme_id = k.deneme_id and x.durum = 'kaydedildi' and x.kaydedildi_at > k.kaydedildi_at) then
    raise exception 'Bu denemeye sonra bir karne daha yüklendi, önce o geri alınır';
  end if;
  select * into d from public.deneme where id = k.deneme_id for update;
  if d.id is not null then
    v_acildi := gizli.veliye_acildi(d);
    perform gizli.itirazi_kapat(d.id, 'kaldirildi');
    delete from public.deneme_kazanimi where deneme_id = d.id;
    if k.onceki is null then
      -- Başka çocuğun sayıları kalmasın. Veli gördüyse yerinde yalnız "silindi" yazar.
      if v_acildi then
        update public.deneme set silindi_at = coalesce(silindi_at, now()) where id = d.id;
        delete from public.deneme_ders where deneme_id = d.id;
        delete from public.deneme_eksigi where deneme_id = d.id;
        delete from public.deneme_yanlis_nedeni where deneme_id = d.id;
        delete from public.deneme_duzeltmesi where deneme_id = d.id;
      else
        delete from public.deneme where id = d.id;
      end if;
    else
      delete from public.deneme_ders where deneme_id = d.id
        and ders_id not in (select (x ->> 'ders_id')::uuid from jsonb_array_elements(k.onceki -> 'dersler') x);
      insert into public.deneme_ders (deneme_id, ogrenci_id, ders_id, dogru, yanlis, bos)
      select d.id, d.ogrenci_id, x.ders_id, x.dogru, x.yanlis, x.bos
      from jsonb_to_recordset(k.onceki -> 'dersler') as x (ders_id uuid, dogru int, yanlis int, bos int)
      on conflict (deneme_id, ders_id) do update
        set dogru = excluded.dogru, yanlis = excluded.yanlis, bos = excluded.bos;
      insert into public.deneme_kazanimi (deneme_id, ogrenci_id, kazanim_id, yanlis, bos)
      select d.id, d.ogrenci_id, x.kazanim_id, x.yanlis, x.bos
      from jsonb_to_recordset(k.onceki -> 'kazanimlar') as x (kazanim_id uuid, yanlis int, bos int);
      update public.deneme set yayin = k.onceki ->> 'yayin',
        karne_yuklendi_at = (k.onceki ->> 'karne_yuklendi_at')::timestamptz where id = d.id;
      delete from public.deneme_eksigi where deneme_id = d.id;
      insert into public.deneme_eksigi (deneme_id, ogrenci_id, konu_id, programa, isaretli)
      select d.id, d.ogrenci_id, x.konu_id, x.programa, x.isaretli
      from jsonb_to_recordset(k.onceki -> 'konular') as x (konu_id uuid, programa boolean, isaretli boolean);
      -- İzler başka çocuğun netini taşır.
      delete from public.deneme_duzeltmesi where deneme_id = d.id and id > (k.onceki ->> 'son_iz')::bigint;
    end if;
  end if;
  -- Ayrılan karne kişisi belli olmayanlara döner, onu artık yalnız yükleyen görür.
  update public.karne set
    durum = case when p_ayir then 'bekliyor' else 'geri_alindi' end,
    ogrenci_id = case when p_ayir then null else ogrenci_id end,
    deneme_id = null, kayit_id = null, kaydedildi_at = null, onceki = null, ogrenci_bakti_at = null,
    yerine_gecsin = false
  where id = p_karne;
end $$;

-- "Bu karneyi geri al" ve "Bu karneyi ayır". Karne başka çocuğunsa sonradan da anlaşılabilir, süresi yoktur.
create function public.karne_geri_al(p_karne uuid, p_ayir boolean default false) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform gizli.yetki((select k.ogrenci_id from public.karne k where k.id = p_karne) in (select gizli.yonettigim()));
  -- Öğrencinin kendi yüklediği karnenin kişisi bellidir.
  if p_ayir and (select k.yukleyen_id = k.ogrenci_id from public.karne k where k.id = p_karne) then
    raise exception 'Öğrencinin yüklediği karne ayrılamaz';
  end if;
  -- Ayrılan karneyi yükleyen görür: öğrenci başka koça geçtiyse eski koça dönmesin.
  if p_ayir and exists (
    select 1 from public.karne k join public.ogrenci o on o.id = k.ogrenci_id
    where k.id = p_karne and k.yukleyen_id not in (o.koc_id, auth.uid())
  ) then
    raise exception 'Bu karneyi önceki koç yükledi, ayrılamaz; geri alınabilir';
  end if;
  perform gizli.karneyi_kaldir(p_karne, p_ayir);
end $$;

-- "Son kaydı geri al": 24 saat içinde, yalnız son kayıt. Kaldırılan karne sayısını döndürür.
create function public.karne_kaydini_geri_al() returns int
language plpgsql security definer set search_path = ''
as $$
declare
  v_kayit public.karne_kaydi;
  v_karne uuid;
  n int := 0;
begin
  perform gizli.yetki(gizli.personel_mi());
  select * into v_kayit from public.karne_kaydi
  where koc_id = auth.uid() order by kaydedildi_at desc limit 1 for update;
  if v_kayit.id is null or v_kayit.geri_alindi_at is not null or v_kayit.kaydedildi_at < now() - interval '24 hours' then
    raise exception 'Geri alınacak kayıt yok';
  end if;
  -- Bu arada başka koça geçen öğrencininkine dokunulmaz.
  for v_karne in
    select k.id from public.karne k where k.kayit_id = v_kayit.id and k.ogrenci_id in (select gizli.yonettigim())
    order by k.kaydedildi_at desc
  loop
    perform gizli.karneyi_kaldir(v_karne, false);
    n := n + 1;
  end loop;
  update public.karne_kaydi set geri_alindi_at = now() where id = v_kayit.id;
  return n;
end $$;

-- ---------------------------------------------------------------- öğrencinin gördüğü karne

-- Koçun yüklediği karnenin kaydını öğrenci doğrudan okuyamaz: karne başkasınınsa adı orada yazar.
create function public.karne_bilgisi(p_deneme uuid)
returns table (koctan boolean, bakildi boolean, yuklendi_at timestamptz, onceki_dersler jsonb)
language sql stable security definer set search_path = ''
as $$
  select k.yukleyen_id <> k.ogrenci_id, k.ogrenci_bakti_at is not null, k.kaydedildi_at, k.onceki -> 'dersler'
  from public.karne k
  where k.deneme_id = p_deneme and k.durum = 'kaydedildi'
    and (k.ogrenci_id = gizli.ben_ogrenci() or k.ogrenci_id in (select gizli.yonettigim()))
  order by k.kaydedildi_at desc limit 1
$$;

create function public.karneye_bak(p_deneme uuid) returns void
language sql security definer set search_path = ''
as $$
  update public.karne set ogrenci_bakti_at = now()
  where deneme_id = p_deneme and ogrenci_id = gizli.ben_ogrenci() and durum = 'kaydedildi' and ogrenci_bakti_at is null
$$;

-- ---------------------------------------------------------------- itiraz

create table public.deneme_itirazi (
  id uuid primary key default gen_random_uuid(),
  deneme_id uuid not null,
  ogrenci_id uuid not null,
  tur text not null check (tur in ('benim_degil', 'sayi_yanlis')),
  -- Boşsa öğrenci hangi ders olduğundan emin değildir.
  ders_id uuid references public.ders (id),
  acildi_at timestamptz not null default now(),
  kapandi_at timestamptz,
  sonuc text check (sonuc in ('dogru', 'duzeltildi', 'kaldirildi', 'geri_cekildi')),
  check ((kapandi_at is null) = (sonuc is null)),
  foreign key (deneme_id, ogrenci_id) references public.deneme (id, ogrenci_id) on delete cascade
);
create unique index tek_acik_itiraz on public.deneme_itirazi (deneme_id) where kapandi_at is null;
create index on public.deneme_itirazi (ogrenci_id);

-- "Bir yanlışlık var": yalnız koçun yüklediği karnede. Öğrenci kendi yüklediğini kendisi düzeltir.
create function public.itiraz_et(p_deneme uuid, p_tur text, p_ders uuid default null) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform gizli.yetki(p_deneme in (select gizli.duzeltebildigim()));
  if not coalesce((select b.koctan from public.karne_bilgisi(p_deneme) b), false) then
    raise exception 'Bu denemede koçunun yüklediği karne yok';
  end if;
  -- Koç bu karneye bakıp karar verdiyse saat bir daha durdurulamaz; öğrenci koçuna yazar.
  if exists (
    select 1 from public.deneme_itirazi i where i.deneme_id = p_deneme and i.sonuc in ('dogru', 'duzeltildi')
      and i.acildi_at >= (select b.yuklendi_at from public.karne_bilgisi(p_deneme) b)
  ) then
    raise exception 'Koçun bu karneye baktı';
  end if;
  if p_ders is not null and not exists (select 1 from public.deneme_ders where deneme_id = p_deneme and ders_id = p_ders) then
    raise exception 'Bu ders bu denemede yok';
  end if;
  insert into public.deneme_itirazi (deneme_id, ogrenci_id, tur, ders_id) values (p_deneme, auth.uid(), p_tur, p_ders);
  update public.deneme set itiraz_at = now() where id = p_deneme;
end $$;

create function public.itirazi_geri_cek(p_deneme uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform gizli.yetki(exists (
    select 1 from public.deneme d where d.id = p_deneme and d.ogrenci_id = gizli.ben_ogrenci() and d.itiraz_at is not null));
  perform gizli.itirazi_kapat(p_deneme, 'geri_cekildi');
end $$;

-- Koç sayıyı düzelttiyse 'duzeltildi', karne doğruysa 'dogru'. Karne başkasınınsa karne_geri_al().
create function public.itiraz_sonuclandir(p_deneme uuid, p_sonuc text) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform gizli.yetki((select d.ogrenci_id from public.deneme d where d.id = p_deneme) in (select gizli.yonettigim()));
  if p_sonuc is null or p_sonuc not in ('dogru', 'duzeltildi') then
    raise exception 'Sonuç tanınmadı';
  end if;
  if not exists (select 1 from public.deneme where id = p_deneme and itiraz_at is not null) then
    raise exception 'Açık itiraz yok';
  end if;
  perform gizli.itirazi_kapat(p_deneme, p_sonuc);
end $$;

-- ---------------------------------------------------------------- denemenin kendisi

-- Yayın eğilim için gereklidir: yalnız aynı yayının denemeleri karşılaştırılır.
drop function public.deneme_kaydet(uuid, uuid, text, date, jsonb);
create function public.deneme_kaydet(
  p_ogrenci uuid, p_sablon uuid, p_ad text, p_tarih date, p_dersler jsonb, p_yayin text default null
) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_id uuid;
begin
  perform gizli.yetki(coalesce(p_ogrenci = gizli.ben_ogrenci(), false) or p_ogrenci in (select gizli.yonettigim()));
  if p_tarih > gizli.bugun() then
    raise exception 'Deneme tarihi ileride olamaz';
  end if;
  insert into public.deneme (ogrenci_id, sablon_id, ad, tarih, yayin) values (p_ogrenci, p_sablon, p_ad, p_tarih, p_yayin)
  returning id into v_id;
  insert into public.deneme_ders (deneme_id, ogrenci_id, ders_id, dogru, yanlis, bos)
  select v_id, p_ogrenci, x.ders_id, x.dogru, x.yanlis, x.bos
  from jsonb_to_recordset(p_dersler) as x (ders_id uuid, dogru int, yanlis int, bos int);
  if not found then
    raise exception 'En az bir ders gir';
  end if;
  return v_id;
end $$;

-- Koçun yüklediği karneye bakmadan ve itiraz sürerken paylaşılamaz.
create or replace function public.deneme_paylas(p_deneme uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  update public.deneme set veliye_acik_at = now()
  where id = p_deneme and id in (select gizli.duzeltebildigim()) and veliye_acik_at > now()
    and not exists (select 1 from public.karne_bilgisi(p_deneme) b where b.koctan and not b.bakildi);
end $$;

-- Öğrenci adı, tarihi ve yayını düzeltir. Veli gördüyse iz kalır. Boş verilen alan değişmez.
create function public.deneme_duzelt(p_deneme uuid, p_ad text default null, p_tarih date default null, p_yayin text default null) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform gizli.yetki(p_deneme in (select gizli.duzeltebildigim())
    or (select d.ogrenci_id from public.deneme d where d.id = p_deneme) in (select gizli.yonettigim()));
  if p_tarih > gizli.bugun() then
    raise exception 'Deneme tarihi ileride olamaz';
  end if;
  update public.deneme set ad = coalesce(p_ad, ad), tarih = coalesce(p_tarih, tarih), yayin = coalesce(p_yayin, yayin)
  where id = p_deneme;
end $$;

-- 30 gün içinde geri getirilir. Veli gördüyse onda "silindi" yazar, sayılar gizlenir.
create function public.deneme_sil(p_deneme uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform gizli.yetki(p_deneme in (select gizli.duzeltebildigim()));
  update public.deneme set silindi_at = now() where id = p_deneme;
end $$;

create function public.deneme_geri_getir(p_deneme uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  d public.deneme;
begin
  select * into d from public.deneme where id = p_deneme for update;
  perform gizli.yetki(coalesce(d.ogrenci_id = gizli.ben_ogrenci(), false) or d.ogrenci_id in (select gizli.yonettigim()));
  -- Dersi kalmayan deneme, geri alınan karnedir.
  if d.silindi_at is null or d.silindi_at < now() - interval '30 days'
    or not exists (select 1 from public.deneme_ders where deneme_id = p_deneme) then
    raise exception 'Bu deneme geri getirilemez';
  end if;
  update public.deneme set silindi_at = null where id = p_deneme;
end $$;

-- Programa girecek konular: en çok 3, bir dersten en çok 2. Öbür işaretler durur.
create function public.deneme_konu_sec(p_deneme uuid, p_konular uuid[]) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_ogrenci uuid := (select d.ogrenci_id from public.deneme d where d.id = p_deneme and d.silindi_at is null and d.itiraz_at is null);
begin
  perform gizli.yetki(p_deneme in (select gizli.duzeltebildigim()) or v_ogrenci in (select gizli.yonettigim()));
  if (select count(distinct x) from unnest(p_konular) x) > 3 or exists (
    select 1 from public.konu where id = any (p_konular) group by ders_id having count(*) > 2
  ) then
    raise exception 'En çok 3 konu, bir dersten en çok 2';
  end if;
  if exists (
    select 1 from unnest(p_konular) x
    left join public.konu k on k.id = x and k.onay_at is not null
    left join public.deneme_ders dd on dd.ders_id = k.ders_id and dd.deneme_id = p_deneme
    where dd.deneme_id is null
  ) then
    raise exception 'Konu bu denemenin derslerinden değil';
  end if;
  update public.deneme_eksigi set programa = false where deneme_id = p_deneme and programa;
  insert into public.deneme_eksigi (deneme_id, ogrenci_id, konu_id, programa)
  select distinct p_deneme, v_ogrenci, x, true from unnest(p_konular) x
  on conflict (deneme_id, konu_id) do update set programa = true;
end $$;

-- ---------------------------------------------------------------- sunucu

-- Okunan bir karneyi kaydeder. Kişiyi ad, soyad ve sınıf birlikte gösteriyorsa bulur; emin değilse koça bırakır.
-- Okul numarası, TC ve sıralama buraya hiç verilmez.
create function sunucu.karne_ekle(p_dosya uuid, p_karne jsonb) returns uuid
language plpgsql set search_path = ''
as $$
declare
  f public.karne_dosyasi;
  v_ad text := p_karne ->> 'karnedeki_ad';
  v_sinif text := gizli.sade(p_karne ->> 'karnedeki_sinif');
  v_ogrenci uuid;
  v_id uuid;
begin
  select * into strict f from public.karne_dosyasi where id = p_dosya for update;
  if f.ogrenci_id is not null then
    -- Öğrenci yalnız kendi karnesini yükler. Başkasının sayıları hiç saklanmaz.
    if v_ad is not null and not exists (
      select 1 from public.hesap h where h.id = f.ogrenci_id and gizli.sade(h.ad || ' ' || h.soyad) = gizli.sade(v_ad)
    ) then
      update public.karne_dosyasi set durum = 'baskasinin' where id = p_dosya;
      return null;
    end if;
    v_ogrenci := f.ogrenci_id;
  else
    select (array_agg(o.id))[1] into v_ogrenci
    from public.ogrenci o join public.hesap h on h.id = o.id
    where o.koc_id = f.yukleyen_id and h.durum <> 'pasif'
      and gizli.sade(h.ad || ' ' || h.soyad) = gizli.sade(v_ad)
      and gizli.sade(concat_ws('/', o.sinif, o.sube)) = v_sinif
    having count(*) = 1;
    -- Bir kişiye aynı günün iki karnesi düşüyorsa ikisi de bekler.
    if v_ogrenci is not null then
      update public.karne set ogrenci_id = null
      where dosya_id = p_dosya and ogrenci_id = v_ogrenci and tarih = (p_karne ->> 'tarih')::date and durum = 'bekliyor';
      if found then
        v_ogrenci := null;
      end if;
    end if;
  end if;
  insert into public.karne (dosya_id, yukleyen_id, ogrenci_id, karnedeki_ad, karnedeki_sinif, sablon_id, yayin, ad, tarih,
    dersler, kazanimlar, toplam_net)
  values (p_dosya, f.yukleyen_id, v_ogrenci, v_ad, p_karne ->> 'karnedeki_sinif', (p_karne ->> 'sablon_id')::uuid,
    p_karne ->> 'yayin', p_karne ->> 'ad', (p_karne ->> 'tarih')::date,
    coalesce(p_karne -> 'dersler', '[]'), coalesce(p_karne -> 'kazanimlar', '[]'), (p_karne ->> 'toplam_net')::numeric)
  returning id into v_id;
  return v_id;
end $$;

-- Silinmesi gereken yüklemeler: öğrencininki iş bitince, en geç 24 saatte. Koçunki 7 günde; iş bittiyse son kayıttan
-- 24 saat sonra, o sürede kaydını geri alabilir.
create function sunucu.silinecek_karne_dosyalari() returns setof uuid
language sql stable set search_path = ''
as $$
  select f.id from public.karne_dosyasi f
  where f.yuklendi_at < now() - case when f.ogrenci_id is null then interval '7 days' else interval '24 hours' end
    or (f.durum <> 'okunuyor' and not exists (
      select 1 from public.karne k where k.dosya_id = f.id and (k.durum in ('bekliyor', 'bekletildi', 'istendi')
        or (f.ogrenci_id is null and k.kaydedildi_at > now() - interval '24 hours'))))
$$;

-- Kaydedilmemiş karneler ve karnedeki adlar gider, kaydedilen denemeler kalır.
create function sunucu.karne_dosyasi_silindi(p_dosya uuid) returns void
language plpgsql set search_path = ''
as $$
begin
  delete from public.karne where dosya_id = p_dosya and durum <> 'kaydedildi';
  update public.karne set karnedeki_ad = null, karnedeki_sinif = null, dersler = '[]', okunan = '[]', kazanimlar = '[]', neden = null, adaylar = '{}', dosya_id = null
  where dosya_id = p_dosya;
  delete from public.karne_dosyasi where id = p_dosya;
end $$;

-- 30 günü geçmiş silinmiş denemeler ve kimsenin karnesinde kalmayan, elle bağlanmamış kazanımlar kalıcı olarak gider.
create function sunucu.silinen_denemeleri_temizle() returns int
language plpgsql set search_path = ''
as $$
declare n int;
begin
  delete from public.deneme where silindi_at < now() - interval '30 days';
  get diagnostics n = row_count;
  delete from public.kazanim z where z.baglayan_id is null
    and not exists (select 1 from public.deneme_kazanimi dk where dk.kazanim_id = z.id);
  return n;
end $$;

-- ---------------------------------------------------------------- izinler ve satır kuralları

do $$
declare t text;
begin
  foreach t in array array['deneme_duzeltmesi', 'kazanim', 'deneme_kazanimi', 'karne_dosyasi', 'karne_kaydi', 'karne', 'deneme_itirazi'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format('grant select on public.%I to authenticated', t);
  end loop;
end $$;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema public, gizli, sunucu to service_role;

grant execute on function
  gizli.ayar_acik(text), gizli.veliye_acildi(public.deneme), gizli.duzeltebildigim(), gizli.sayisini_gordugum(), gizli.karnelerim(),
  public.deneme_kaydet(uuid, uuid, text, date, jsonb, text), public.deneme_duzelt(uuid, text, date, text),
  public.deneme_sil(uuid), public.deneme_geri_getir(uuid), public.deneme_konu_sec(uuid, uuid[]),
  public.kazanim_bagla(uuid, uuid),
  public.karne_coz(uuid, uuid, jsonb, text, text, date, uuid, boolean, boolean), public.karne_beklet(uuid, text),
  public.karne_kaydet(uuid[]), public.karne_geri_al(uuid, boolean), public.karne_kaydini_geri_al(),
  public.karne_bilgisi(uuid), public.karneye_bak(uuid),
  public.itiraz_et(uuid, text, uuid), public.itirazi_geri_cek(uuid), public.itiraz_sonuclandir(uuid, text)
to authenticated;

-- Silinen denemeyi öğrenci 30 gün geri getirebilmek için, veli "silindi" yazısı için görür.
grant update (yayin) on public.deneme to authenticated;
drop policy oku on public.deneme;
create policy oku on public.deneme for select to authenticated using (
  ((silindi_at is null or silindi_at > now() - interval '30 days') and (
    ogrenci_id = (select gizli.ben_ogrenci())
    or (ogrenci_id in (select gizli.cocuklarim()) and gizli.veliye_acildi(deneme))))
  or ogrenci_id in (select gizli.yonettigim())
);

drop policy oku on public.deneme_ders;
create policy oku on public.deneme_ders for select to authenticated using (deneme_id in (select gizli.sayisini_gordugum()));
drop policy oku on public.deneme_eksigi;
create policy oku on public.deneme_eksigi for select to authenticated using (deneme_id in (select gizli.sayisini_gordugum()));

-- Öğrenci veliye açılmış denemeyi de düzeltir, izi kalır. İtiraz sürerken düzeltemez.
do $$
declare
  t text;
  p record;
  v_yaz text := 'deneme_id in (select gizli.duzeltebildigim()) and ogrenci_id = (select gizli.ben_ogrenci()) or ogrenci_id in (select gizli.yonettigim())';
begin
  foreach t in array array['deneme_ders', 'deneme_eksigi', 'deneme_yanlis_nedeni'] loop
    for p in select policyname as ad, cmd from pg_policies
      where schemaname = 'public' and tablename = t and policyname in ('ekle', 'duzenle', 'sil') and not (t = 'deneme_ders' and policyname = 'sil')
    loop
      execute format('drop policy %I on public.%I', p.ad, t);
      execute format('create policy %I on public.%I for %s to authenticated %s %s', p.ad, t, p.cmd,
        case when p.cmd <> 'INSERT' then format('using (%s)', v_yaz) end,
        case when p.cmd <> 'DELETE' then format('with check (%s)', v_yaz) end);
    end loop;
  end loop;
end $$;
-- Programa giren konu yalnız deneme_konu_sec() ile seçilir.
revoke insert on public.deneme_eksigi from authenticated;
grant insert (deneme_id, ogrenci_id, konu_id) on public.deneme_eksigi to authenticated;

create policy oku on public.deneme_duzeltmesi for select to authenticated using (
  ogrenci_id = (select gizli.ben_ogrenci()) or ogrenci_id in (select gizli.yonettigim())
  or (veli_gorur and deneme_id in (select gizli.sayisini_gordugum()))
);

-- Öğrenci kendi karnesindeki, koç kendi öğrencilerininkindeki cümleleri görür.
create policy oku on public.deneme_kazanimi for select to authenticated
  using (ogrenci_id = (select gizli.ben_ogrenci()) or ogrenci_id in (select gizli.yonettigim()));
create policy oku on public.kazanim for select to authenticated using (
  (select gizli.yonetici_mi()) or id in (select dk.kazanim_id from public.deneme_kazanimi dk)
);

create policy oku on public.karne_dosyasi for select to authenticated using (
  (yukleyen_id = auth.uid() and (select gizli.personel_mi()))
  or ogrenci_id = (select gizli.ben_ogrenci()) or ogrenci_id in (select gizli.yonettigim())
);
create policy oku on public.karne_kaydi for select to authenticated
  using ((koc_id = auth.uid() and (select gizli.personel_mi())) or (select gizli.yonetici_mi()));
create policy oku on public.karne for select to authenticated using (id in (select gizli.karnelerim()));
create policy oku on public.deneme_itirazi for select to authenticated
  using (ogrenci_id = (select gizli.ben_ogrenci()) or ogrenci_id in (select gizli.yonettigim()));

do $$
declare t text;
begin
  foreach t in array array['kazanim', 'karne', 'deneme_itirazi'] loop
    execute format('create trigger kayit after insert or update or delete on public.%I for each row execute function gizli.kaydet()', t);
  end loop;
end $$;
