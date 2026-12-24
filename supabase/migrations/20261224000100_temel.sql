-- Hesaplar, öğrenci kartı, veli bağı, izinler ve "ben kimim" yardımcıları.
--
-- public : sitenin ve uygulamanın gördüğü tablolar. Her birinde satır kuralı vardır.
-- gizli  : kuralların kullandığı yardımcılar. API'ye açılmaz.
-- sunucu : yalnız sunucu anahtarının (service_role) çağırdığı giriş ve davet işleri.

create schema gizli;
create schema sunucu;

-- Supabase yeni tabloları kendiliğinden herkese açabilir; burada tersine çevrilir.
-- İzinler tek yerde, yetkiler dosyasında verilir.
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke all on functions from anon, authenticated;
alter default privileges revoke execute on functions from public;

create function gizli.bugun() returns date
language sql stable set search_path = ''
as $$ select (now() at time zone 'Europe/Istanbul')::date $$;

create table public.hesap (
  id uuid primary key references auth.users (id) on delete cascade,
  rol text not null check (rol in ('ogrenci', 'veli', 'koc', 'yonetici')),
  ad text not null check (length(ad) between 1 and 60),
  soyad text not null default '' check (length(soyad) <= 60),
  -- bekliyor: şifre henüz belirlenmedi. pasif: hiçbir veriye ulaşamaz.
  durum text not null default 'bekliyor' check (durum in ('bekliyor', 'acik', 'pasif'))
);
comment on table public.hesap is 'Giriş saati bilerek tutulmaz: veliye kapalıdır, koçun ölçüsü görev işaretidir.';

-- Bu andan önce açılmış oturumlar geçersizdir. Ayrı durur: veli çocuğunun şifre saatini görmesin.
create table gizli.oturum (
  hesap_id uuid primary key references public.hesap (id) on delete cascade,
  gecerli_at timestamptz not null
);

create function gizli.oturumlari_kapat(p_hesap uuid, p_an timestamptz default now()) returns void
language sql set search_path = ''
as $$
  insert into gizli.oturum (hesap_id, gecerli_at) values (p_hesap, p_an)
  on conflict (hesap_id) do update set gecerli_at = excluded.gecerli_at
$$;

-- Ayrı tablo: veli çocuğunun, öğrenci koçunun kullanıcı adını görmesin.
create table public.giris_bilgisi (
  hesap_id uuid primary key references public.hesap (id) on delete cascade,
  kullanici_adi text not null unique check (kullanici_adi ~ '^[a-z0-9.-]{3,40}$')
);

-- Numaraların hangi onayla tutulacağı hukukçuya sorulana dek boş kalır.
create table public.iletisim (
  hesap_id uuid primary key references public.hesap (id) on delete cascade,
  telefon text not null check (telefon ~ '^\+[0-9]{8,15}$')
);

create table public.ogrenci (
  id uuid primary key references public.hesap (id) on delete cascade,
  koc_id uuid not null references public.hesap (id),
  -- Koç "Bu öğrencim" diyene dek boştur; boşken öğrenci hiçbir verisini göremez.
  koc_onayi_at timestamptz,
  veli_onayi_gerekli boolean not null default true,
  sinav text not null check (sinav in ('LGS', 'YKS')),
  sinav_yili int not null check (sinav_yili between 2026 and 2100),
  sinif text not null check (sinif in ('5', '6', '7', '8', '9', '10', '11', '12', 'mezun')),
  sube text,
  alan text check (alan in ('sayisal', 'esit_agirlik', 'sozel', 'dil')),
  program text not null check (program in ('2018', 'maarif')),
  hedef text check (length(hedef) <= 200),
  okul_durumu text check (okul_durumu in ('okul', 'mezun', 'acik_lise')),
  dershane boolean,
  -- Yalnız 18 yaşını doldurmuş olabilecek öğrencide veli onayı aranmayabilir.
  check (veli_onayi_gerekli or sinif in ('12', 'mezun'))
);
create index on public.ogrenci (koc_id);

create table public.veli_ogrenci (
  veli_id uuid not null references public.hesap (id) on delete cascade,
  ogrenci_id uuid not null references public.ogrenci (id) on delete cascade,
  -- Yalnız 18 yaşını doldurmuş öğrencide aranır: velisi ancak o izin verirse görür.
  ogrenci_izni_at timestamptz,
  -- Bağ silinmez: yazışma kaydı kalsın. Doluysa veli hiçbir şey görmez.
  koptu_at timestamptz,
  primary key (veli_id, ogrenci_id)
);
create index on public.veli_ogrenci (ogrenci_id);

create table public.metin (
  id uuid primary key default gen_random_uuid(),
  tur text not null check (tur in ('aydinlatma', 'hesap_acma', 'yoklama', 'telefon', 'tanitim')),
  surum int not null,
  govde text not null,
  yayin_at timestamptz,
  unique (tur, surum),
  unique (id, tur)
);

-- Onaylar silinmez; geri alınınca tarihi yazılır.
create table public.riza (
  id uuid primary key default gen_random_uuid(),
  ogrenci_id uuid not null references public.ogrenci (id) on delete cascade,
  veren_id uuid references public.hesap (id) on delete set null,
  metin_id uuid not null,
  tur text not null,
  verildi_at timestamptz not null default now(),
  geri_alindi_at timestamptz,
  foreign key (metin_id, tur) references public.metin (id, tur)
);
create unique index riza_gecerli on public.riza (ogrenci_id, tur) where geri_alindi_at is null;

create table public.veri_talebi (
  id uuid primary key default gen_random_uuid(),
  ogrenci_id uuid not null references public.ogrenci (id) on delete cascade,
  isteyen_id uuid not null default auth.uid() references public.hesap (id) on delete cascade,
  tur text not null check (tur in ('indirme', 'silme')),
  istendi_at timestamptz not null default now(),
  sonuclandi_at timestamptz
);
create index on public.veri_talebi (ogrenci_id);

create table public.ayar (
  anahtar text primary key,
  deger jsonb not null
);

create table public.islem_kaydi (
  id bigint generated always as identity primary key,
  an timestamptz not null default now(),
  yapan_id uuid,
  tablo text not null,
  islem text not null,
  kayit_id text,
  ogrenci_id uuid,
  -- Yalnız değişen alanların adı; içerik yazılmaz.
  alanlar text[]
);
create index on public.islem_kaydi (an);

-- ---------------------------------------------------------------- ben kimim

-- Şifreyle girilen an. Yenilenen oturumda da değişmez. Şifresiz oturum boş döner.
create function gizli.oturum_ani() returns timestamptz
language sql stable set search_path = ''
as $$
  select to_timestamp(min((a ->> 'timestamp')::bigint))
  from jsonb_array_elements(
    case when jsonb_typeof(auth.jwt() -> 'amr') = 'array' then auth.jwt() -> 'amr' else '[]'::jsonb end
  ) a
  where a ->> 'method' = 'password'
$$;

-- Hesap açık değilse, oturum eskiyse veya koçun ikinci adımı eksikse boş döner.
-- Bütün kurallar buna dayanır: boş rol hiçbir şey göremez.
create function gizli.rolum() returns text
language sql stable security definer set search_path = ''
as $$
  select h.rol from public.hesap h
  left join gizli.oturum o on o.hesap_id = h.id
  where h.id = auth.uid()
    and h.durum = 'acik'
    and gizli.oturum_ani() >= coalesce(o.gecerli_at, '-infinity')
    and (h.rol in ('ogrenci', 'veli') or auth.jwt() ->> 'aal' = 'aal2')
$$;

create function gizli.yonetici_mi() returns boolean
language sql stable security definer set search_path = ''
as $$ select coalesce(gizli.rolum() = 'yonetici', false) $$;

create function gizli.personel_mi() returns boolean
language sql stable security definer set search_path = ''
as $$ select coalesce(gizli.rolum() in ('koc', 'yonetici'), false) $$;

create function gizli.ben_ogrenci() returns uuid
language sql stable security definer set search_path = ''
as $$
  select o.id from public.ogrenci o
  where o.id = auth.uid() and o.koc_onayi_at is not null and gizli.rolum() = 'ogrenci'
$$;

-- Hesabı kapalı çocuk da burada: veli izni geri aldıktan sonra da silme isteyebilmeli.
create function gizli.velisi_oldugum() returns setof uuid
language sql stable security definer set search_path = ''
as $$
  select vo.ogrenci_id
  from public.veli_ogrenci vo
  join public.ogrenci o on o.id = vo.ogrenci_id
  where vo.veli_id = auth.uid()
    and vo.koptu_at is null
    and gizli.rolum() = 'veli'
    and (o.veli_onayi_gerekli or vo.ogrenci_izni_at is not null)
$$;

create function gizli.cocuklarim() returns setof uuid
language sql stable security definer set search_path = ''
as $$
  select h.id from public.hesap h
  where h.id in (select gizli.velisi_oldugum()) and h.durum <> 'pasif'
$$;

-- Yalnız koçun kendi öğrencileri. Yöneticiye kapalı veriler bunu kullanır.
create function gizli.ogrencilerim() returns setof uuid
language sql stable security definer set search_path = ''
as $$ select o.id from public.ogrenci o where o.koc_id = auth.uid() and gizli.rolum() = 'koc' $$;

-- Koçta kendi öğrencileri, yöneticide hepsi.
create function gizli.yonettigim() returns setof uuid
language sql stable security definer set search_path = ''
as $$
  select gizli.ogrencilerim()
  union all
  select o.id from public.ogrenci o where gizli.yonetici_mi()
$$;

create function gizli.koclarim() returns setof uuid
language sql stable security definer set search_path = ''
as $$
  select o.koc_id from public.ogrenci o
  where o.id = gizli.ben_ogrenci() or o.id in (select gizli.cocuklarim())
$$;

create function gizli.gorunen_kisiler() returns setof uuid
language sql stable security definer set search_path = ''
as $$
  select auth.uid() where gizli.rolum() is not null
  union select gizli.koclarim()
  union select gizli.cocuklarim()
  union select gizli.yonettigim()
  union select vo.veli_id from public.veli_ogrenci vo where vo.ogrenci_id in (select gizli.yonettigim())
  union select h.id from public.hesap h where gizli.yonetici_mi()
$$;

create function gizli.riza_var(p_ogrenci uuid, p_tur text) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.riza r
    where r.ogrenci_id = p_ogrenci and r.tur = p_tur and r.geri_alindi_at is null
  )
$$;

-- 18 yaş altında veli onayı olmadan hesap açılamaz. Hangi yoldan denenirse denensin.
create function gizli.hesap_kurali() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.rol = 'ogrenci' and new.durum = 'acik' and not exists (
    select 1 from public.ogrenci o
    where o.id = new.id and (not o.veli_onayi_gerekli or gizli.riza_var(o.id, 'hesap_acma'))
  ) then
    raise exception 'Veli onayı olmadan öğrenci hesabı açılamaz' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger hesap_kurali before insert or update of durum, rol on public.hesap
  for each row execute function gizli.hesap_kurali();

-- Bağlanan hesapların türü doğru olmalı: öğrenci, koç yerine yazılamaz.
create function gizli.tur_kurali() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_table_name = 'ogrenci' then
    if (select rol from public.hesap where id = new.id) <> 'ogrenci'
      or (select rol from public.hesap where id = new.koc_id) <> 'koc' then
      raise exception 'Hesap türü uymuyor';
    end if;
  elsif (select rol from public.hesap where id = new.veli_id) <> 'veli' then
    raise exception 'Hesap türü uymuyor';
  end if;
  return new;
end $$;
create trigger tur_kurali before insert or update on public.ogrenci
  for each row execute function gizli.tur_kurali();
create trigger tur_kurali before insert or update on public.veli_ogrenci
  for each row execute function gizli.tur_kurali();

-- Koç ve yönetici işlemlerinin kaydı.
create function gizli.kaydet() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_yeni jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  v_eski jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  v_satir jsonb := coalesce(v_yeni, v_eski);
  v_alanlar text[];
begin
  if not gizli.personel_mi() then
    return null;
  end if;
  if tg_op = 'UPDATE' then
    select array_agg(key order by key) into v_alanlar
    from jsonb_each(v_yeni) where value is distinct from v_eski -> key;
    if v_alanlar is null then
      return null;
    end if;
  end if;
  insert into public.islem_kaydi (yapan_id, tablo, islem, kayit_id, ogrenci_id, alanlar)
  values (
    auth.uid(), tg_table_name, lower(tg_op),
    coalesce(v_satir ->> 'id', v_satir ->> 'gorev_id', v_satir ->> 'hesap_id', v_satir ->> 'deneme_id', v_satir ->> 'veli_id', v_satir ->> 'anahtar'),
    case when tg_table_name = 'ogrenci' then (v_satir ->> 'id')::uuid else (v_satir ->> 'ogrenci_id')::uuid end,
    v_alanlar
  );
  return null;
end $$;
