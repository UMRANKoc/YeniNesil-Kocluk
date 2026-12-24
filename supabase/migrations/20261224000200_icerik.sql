-- Panelden değişen içerik: dersler, konular, sınav kuralları, kitaplar, kamplar, paketler.

create table public.ders (
  id uuid primary key default gen_random_uuid(),
  sinav text not null check (sinav in ('LGS', 'YKS')),
  ad text not null,
  sira int not null default 0,
  unique (sinav, ad)
);

create table public.konu (
  id uuid primary key default gen_random_uuid(),
  ders_id uuid not null references public.ders (id),
  ust_id uuid references public.konu (id),
  program text not null check (program in ('2018', 'maarif')),
  sinif text not null,
  ad text not null,
  sira int not null default 0,
  kaynak text,
  -- Onaysız konu öğrenciye ve veliye görünmez.
  onaylayan text,
  onay_at timestamptz,
  check ((onaylayan is null) = (onay_at is null))
);
create index on public.konu (ders_id);

create table public.konu_esleme (
  eski_id uuid not null references public.konu (id) on delete cascade,
  yeni_id uuid references public.konu (id) on delete cascade,
  tur text not null check (tur in ('ayni', 'kismen', 'yeni', 'kalkti')),
  unique nulls not distinct (eski_id, yeni_id)
);

create table public.sinav_sablonu (
  id uuid primary key default gen_random_uuid(),
  ad text not null,
  sinav text not null check (sinav in ('LGS', 'YKS')),
  yil int not null,
  -- LGS'de 3, YKS'de 4 yanlış bir doğruyu götürür. 0: götürmez.
  yanlis_goturen int not null check (yanlis_goturen between 0 and 10),
  yayinda boolean not null default false
);

create table public.sinav_sablonu_ders (
  sablon_id uuid not null references public.sinav_sablonu (id) on delete cascade,
  ders_id uuid not null references public.ders (id),
  soru_sayisi int not null check (soru_sayisi > 0),
  katsayi numeric not null default 1,
  sure_dk int,
  primary key (sablon_id, ders_id)
);

create table public.kitap (
  id uuid primary key default gen_random_uuid(),
  ders_id uuid not null references public.ders (id),
  ad text not null,
  yayinevi text not null,
  basim_yili int not null,
  sinif text not null,
  program text not null check (program in ('2018', 'maarif')),
  ekleyen_id uuid default auth.uid() references public.hesap (id) on delete set null
);

create table public.kitap_test (
  id uuid primary key default gen_random_uuid(),
  kitap_id uuid not null references public.kitap (id) on delete cascade,
  konu_id uuid references public.konu (id),
  sira int not null,
  ad text not null,
  soru_sayisi int not null check (soru_sayisi > 0),
  unique (kitap_id, sira)
);

create table public.kamp (
  id uuid primary key default gen_random_uuid(),
  ad text not null,
  youtube_listesi text,
  calisma_payi numeric not null default 1.5 check (calisma_payi between 1 and 5),
  ekleyen_id uuid default auth.uid() references public.hesap (id) on delete set null
);

create table public.kamp_video (
  id uuid primary key default gen_random_uuid(),
  kamp_id uuid not null references public.kamp (id) on delete cascade,
  konu_id uuid references public.konu (id),
  sira int not null,
  baslik text not null,
  youtube_id text not null check (youtube_id ~ '^[A-Za-z0-9_-]{11}$'),
  sure_sn int not null check (sure_sn > 0),
  gomulebilir boolean not null default true,
  -- Çocuklara yönelik videoda izleme ölçülmez, öğrenci kendisi işaretler.
  cocuklara_yonelik boolean not null default false,
  youtube_yenilendi_at timestamptz not null default now(),
  unique (kamp_id, sira)
);

create table public.paket (
  id uuid primary key default gen_random_uuid(),
  ad text not null,
  sure_ay int not null check (sure_ay > 0),
  gorusme_sayisi int not null default 0,
  dahil text[] not null default '{}',
  sira int not null default 0,
  gorunurluk text not null default 'kapali' check (gorunurluk in ('kapali', 'baglanti', 'acik')),
  baglanti_kodu uuid not null default gen_random_uuid() unique
);

-- Fiyat değişmez, yenisi eklenir: geçmiş kendiliğinden kalır.
create table public.paket_fiyati (
  id uuid primary key default gen_random_uuid(),
  paket_id uuid not null references public.paket (id) on delete cascade,
  tutar_kurus bigint not null check (tutar_kurus >= 0),
  gecerli_at timestamptz not null default now(),
  ekleyen_id uuid default auth.uid() references public.hesap (id) on delete set null,
  eklendi_at timestamptz not null default now()
);
create index on public.paket_fiyati (paket_id, gecerli_at);

insert into public.ayar (anahtar, deger) values
  ('fiyat_listesi_acik', 'false');
