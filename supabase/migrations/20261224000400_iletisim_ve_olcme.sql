-- Denemeler, mesajlar, randevular, haftalık yoklama ve koçun özel kayıtları.

create table public.deneme (
  id uuid primary key default gen_random_uuid(),
  ogrenci_id uuid not null references public.ogrenci (id) on delete cascade,
  sablon_id uuid not null references public.sinav_sablonu (id),
  ad text not null check (length(ad) between 1 and 120),
  tarih date not null check (tarih >= '2024-01-01'),
  giren_id uuid default auth.uid() references public.hesap (id) on delete set null,
  girildi_at timestamptz not null default now(),
  -- Bu ana dek veli denemenin varlığını da görmez.
  veliye_acik_at timestamptz not null default now() + interval '24 hours',
  silindi_at timestamptz,
  unique (id, ogrenci_id)
);
create index on public.deneme (ogrenci_id, tarih);

create table public.deneme_ders (
  deneme_id uuid not null,
  ogrenci_id uuid not null,
  ders_id uuid not null references public.ders (id),
  dogru int not null check (dogru >= 0),
  yanlis int not null check (yanlis >= 0),
  bos int not null check (bos >= 0),
  primary key (deneme_id, ders_id),
  foreign key (deneme_id, ogrenci_id) references public.deneme (id, ogrenci_id) on delete cascade
);

create table public.deneme_eksigi (
  deneme_id uuid not null,
  ogrenci_id uuid not null,
  konu_id uuid not null references public.konu (id),
  primary key (deneme_id, konu_id),
  foreign key (deneme_id, ogrenci_id) references public.deneme (id, ogrenci_id) on delete cascade
);

-- Yanlışın nedeni kaygıyı da içerir. Ayrı tabloda durur, veliye kapalıdır.
create table public.deneme_yanlis_nedeni (
  deneme_id uuid not null,
  ogrenci_id uuid not null,
  konu_id uuid not null references public.konu (id),
  neden text not null check (neden in ('bilgi', 'dikkat', 'sure', 'kaygi')),
  primary key (deneme_id, konu_id),
  foreign key (deneme_id, ogrenci_id) references public.deneme (id, ogrenci_id) on delete cascade
);

create function gizli.deneme_kurali() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_soru int;
begin
  -- Kural, satır yetkisinden önce çalışır; yetkisize denemenin varlığını belli etmesin.
  if auth.uid() is not null and new.ogrenci_id is distinct from gizli.ben_ogrenci()
    and new.ogrenci_id not in (select gizli.yonettigim()) then
    raise exception 'Bu işlem için yetkin yok' using errcode = '42501';
  end if;
  select sd.soru_sayisi into v_soru
  from public.deneme d join public.sinav_sablonu_ders sd on sd.sablon_id = d.sablon_id
  where d.id = new.deneme_id and d.ogrenci_id = new.ogrenci_id and sd.ders_id = new.ders_id;
  if v_soru is null then
    raise exception 'Bu ders bu sınavda yok';
  end if;
  if new.dogru + new.yanlis + new.bos <> v_soru then
    raise exception 'Bu derste % soru var', v_soru;
  end if;
  return new;
end $$;
create trigger deneme_kurali before insert or update on public.deneme_ders
  for each row execute function gizli.deneme_kurali();

-- security_invoker: görünüm, bakan kişinin satır kurallarıyla çalışır.
create view public.deneme_neti with (security_invoker = true) as
  select dd.deneme_id, dd.ogrenci_id, dd.ders_id, dd.dogru, dd.yanlis, dd.bos,
    round(dd.dogru - case when s.yanlis_goturen > 0 then dd.yanlis::numeric / s.yanlis_goturen else 0 end, 2) as net
  from public.deneme_ders dd
  join public.deneme d on d.id = dd.deneme_id
  join public.sinav_sablonu s on s.id = d.sablon_id;

-- Veliye giden söz: 3 saat sonra açılır, 20.00-08.00 arası beklemede kalır.
create function gizli.veliye_acilis(p_an timestamptz) returns timestamptz
language sql immutable set search_path = ''
as $$
  select case
    when extract(hour from y) >= 20 then date_trunc('day', y) + interval '32 hours'
    when extract(hour from y) < 8 then date_trunc('day', y) + interval '8 hours'
    else y end at time zone 'Europe/Istanbul'
  from (select (p_an + interval '3 hours') at time zone 'Europe/Istanbul') x (y)
$$;

-- Koçun haftalık özette görünen açıklaması. Öğrenci veliden önce okur; düzeltilince süre yeniden başlar.
create table public.koc_aciklamasi (
  id uuid primary key default gen_random_uuid(),
  ogrenci_id uuid not null references public.ogrenci (id) on delete cascade,
  koc_id uuid not null default auth.uid() references public.hesap (id),
  govde text not null check (length(govde) between 1 and 200),
  yazildi_at timestamptz not null default now(),
  veliye_acik_at timestamptz not null default gizli.veliye_acilis(now())
);
create index on public.koc_aciklamasi (ogrenci_id, yazildi_at);

create function gizli.aciklama_duzeltme() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if new.govde is distinct from old.govde then
    new.yazildi_at := now();
    new.veliye_acik_at := gizli.veliye_acilis(now());
  end if;
  return new;
end $$;
create trigger aciklama_duzeltme before update on public.koc_aciklamasi
  for each row execute function gizli.aciklama_duzeltme();

-- ---------------------------------------------------------------- mesajlar

-- Öğrenci ile koçun kutusu ve her velinin kutusu ayrıdır. Koç değişince yeni kutu açılır.
create table public.yazisma (
  id uuid primary key default gen_random_uuid(),
  ogrenci_id uuid not null references public.ogrenci (id) on delete cascade,
  koc_id uuid not null references public.hesap (id),
  -- Boşsa öğrencinin kutusu, doluysa o velinin kutusudur.
  veli_id uuid,
  yanit_gerekmiyor_at timestamptz,
  unique nulls not distinct (ogrenci_id, koc_id, veli_id),
  foreign key (veli_id, ogrenci_id) references public.veli_ogrenci (veli_id, ogrenci_id) on delete cascade
);

create table public.mesaj (
  id uuid primary key default gen_random_uuid(),
  yazisma_id uuid not null references public.yazisma (id) on delete cascade,
  gonderen_id uuid not null default auth.uid() references public.hesap (id) on delete cascade,
  govde text not null check (length(govde) between 1 and 4000),
  gonderildi_at timestamptz not null default now(),
  duzenlendi_at timestamptz
);
create index on public.mesaj (yazisma_id, gonderildi_at);

create table public.mesaj_okundu (
  yazisma_id uuid not null references public.yazisma (id) on delete cascade,
  hesap_id uuid not null default auth.uid() references public.hesap (id) on delete cascade,
  okundu_at timestamptz not null default now(),
  primary key (yazisma_id, hesap_id)
);

-- Düzeltilen mesajın eski hâli. Kimseye açık değildir, anlaşmazlıkta sunucudan okunur.
create table gizli.mesaj_gecmisi (
  mesaj_id uuid not null references public.mesaj (id) on delete cascade,
  govde text not null,
  degisti_at timestamptz not null default now()
);

create function gizli.mesaj_duzeltme() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.govde is distinct from old.govde then
    insert into gizli.mesaj_gecmisi (mesaj_id, govde) values (old.id, old.govde);
    new.duzenlendi_at := now();
  end if;
  return new;
end $$;
create trigger mesaj_duzeltme before update on public.mesaj
  for each row execute function gizli.mesaj_duzeltme();

create function gizli.yazismalarim() returns setof uuid
language sql stable security definer set search_path = ''
as $$
  select y.id from public.yazisma y
  where (y.veli_id is null and y.ogrenci_id = gizli.ben_ogrenci())
    or (y.veli_id = auth.uid() and y.ogrenci_id in (select gizli.cocuklarim()))
    or (y.koc_id = auth.uid() and y.ogrenci_id in (select gizli.ogrencilerim()))
$$;

-- Eski koçun kutusu okunur ama ona yeni mesaj yazılmaz.
create function gizli.yazabildigim() returns setof uuid
language sql stable security definer set search_path = ''
as $$
  select y.id from public.yazisma y
  join public.ogrenci o on o.id = y.ogrenci_id and o.koc_id = y.koc_id
  where y.id in (select gizli.yazismalarim())
    and not exists (
      select 1 from public.veli_ogrenci vo
      where vo.veli_id = y.veli_id and vo.ogrenci_id = y.ogrenci_id and vo.koptu_at is not null
    )
$$;

create table public.konusma_istegi (
  id uuid primary key default gen_random_uuid(),
  ogrenci_id uuid not null references public.ogrenci (id) on delete cascade,
  istendi_at timestamptz not null default now(),
  son_arama_at timestamptz,
  kapandi_at timestamptz
);
create index on public.konusma_istegi (ogrenci_id);

-- ---------------------------------------------------------------- randevular

create table public.uygun_saat (
  id uuid primary key default gen_random_uuid(),
  koc_id uuid not null default auth.uid() references public.hesap (id) on delete cascade,
  baslangic timestamptz not null,
  bitis timestamptz not null,
  dolu boolean not null default false,
  check (bitis > baslangic),
  unique (koc_id, baslangic)
);

create table public.randevu (
  id uuid primary key default gen_random_uuid(),
  ogrenci_id uuid not null references public.ogrenci (id) on delete cascade,
  koc_id uuid not null default auth.uid() references public.hesap (id),
  -- Boşsa görüşme öğrenciyledir, doluysa o veliyledir.
  veli_id uuid,
  uygun_saat_id uuid references public.uygun_saat (id) on delete set null,
  baslangic timestamptz not null,
  bitis timestamptz not null,
  yuz_yuze boolean not null default false,
  baglanti text check (baglanti ~ '^https://'),
  durum text not null default 'planli' check (durum in ('planli', 'yapildi', 'iptal')),
  check (bitis > baslangic),
  foreign key (veli_id, ogrenci_id) references public.veli_ogrenci (veli_id, ogrenci_id) on delete cascade
);
create index on public.randevu (ogrenci_id);
create index on public.randevu (koc_id, baslangic);
create unique index randevu_tek_saat on public.randevu (uygun_saat_id) where durum <> 'iptal';

-- Öğrencinin kaydı silinince koçun saati boşa çıkar.
create function gizli.saati_bosalt() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if old.durum <> 'iptal' then
    update public.uygun_saat set dolu = false where id = old.uygun_saat_id;
  end if;
  return null;
end $$;
create trigger saati_bosalt after delete on public.randevu
  for each row execute function gizli.saati_bosalt();

create table public.gorusme_notu (
  randevu_id uuid primary key references public.randevu (id) on delete cascade,
  karar text,
  odev text,
  sonraki_tarih date
);

-- ---------------------------------------------------------------- yoklama

create table public.yoklama (
  id uuid primary key default gen_random_uuid(),
  ogrenci_id uuid not null references public.ogrenci (id) on delete cascade,
  hafta_basi date not null check (extract(isodow from hafta_basi) = 1),
  uyku int not null check (uyku between 1 and 10),
  stres int not null check (stres between 1 and 10),
  odak int not null check (odak between 1 and 10),
  motivasyon int not null check (motivasyon between 1 and 10),
  gonderildi_at timestamptz not null default now(),
  unique (ogrenci_id, hafta_basi)
);
comment on table public.yoklama is 'Koç doğrudan okuyamaz; yoklama_oku() her bakışı kaydeder.';

create table public.yoklama_karari (
  yoklama_id uuid primary key references public.yoklama (id) on delete cascade,
  karar text not null check (karar in ('okundu', 'gorusulecek', 'gorusuldu')),
  karar_at timestamptz not null default now()
);

create table public.yoklama_goruntuleme (
  id bigint generated always as identity primary key,
  yoklama_id uuid not null references public.yoklama (id) on delete cascade,
  goren_id uuid not null references public.hesap (id),
  an timestamptz not null default now()
);

-- ---------------------------------------------------------------- koçun kendi kayıtları

create table public.koc_notu (
  id uuid primary key default gen_random_uuid(),
  ogrenci_id uuid not null references public.ogrenci (id) on delete cascade,
  koc_id uuid not null default auth.uid() references public.hesap (id),
  govde text not null check (length(govde) between 1 and 4000),
  yazildi_at timestamptz not null default now()
);
create index on public.koc_notu (ogrenci_id);

-- "Bugün kime bakmalıyım" satırlarında koçun verdiği karar.
create table public.takip (
  id uuid primary key default gen_random_uuid(),
  ogrenci_id uuid not null references public.ogrenci (id) on delete cascade,
  koc_id uuid not null default auth.uid() references public.hesap (id),
  neden text not null,
  kayit_id uuid,
  durum text not null check (durum in ('ertelendi', 'yanit_bekliyor', 'kapandi')),
  an timestamptz not null default now()
);
create index on public.takip (ogrenci_id);

create table public.kayit_paketi (
  id uuid primary key default gen_random_uuid(),
  ogrenci_id uuid not null references public.ogrenci (id) on delete cascade,
  paket_id uuid not null references public.paket (id),
  -- Kayıt anındaki fiyat; liste değişince değişmez.
  tutar_kurus bigint not null,
  basladi date not null default gizli.bugun()
);
create index on public.kayit_paketi (ogrenci_id);
