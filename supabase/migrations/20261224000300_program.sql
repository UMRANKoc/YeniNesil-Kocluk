-- Haftalık program, görevler, işaretler, kitaplık ve kamp ilerlemesi.
-- Çocuk tablolar ogrenci_id taşır ve üst kayda onunla birlikte bağlanır:
-- bir öğrencinin görevi başka öğrencinin programına yazılamaz.

-- Öğrencinin başlangıç yanıtları. Geçerli bilgi koçunkidir: koç bakıp öğrenci kartına işler.
-- Boş yanıt "bilmiyorum" ya da "sonra" demektir. Veli görmez.
create table public.baslangic_yaniti (
  ogrenci_id uuid primary key references public.ogrenci (id) on delete cascade,
  sinif_dogru boolean,
  okul_durumu text check (okul_durumu in ('okul', 'acik_lise')),
  dershane text check (dershane in ('dogru', 'degisti', 'gidiyor', 'gitmiyor', 'belirsiz')),
  dershane_gunleri int[] check (dershane_gunleri <@ '{1,2,3,4,5,6,7}'::int[]),
  -- Pazartesiden pazara, yapabileceği görev sayısı.
  gunler int[] check (cardinality(gunler) = 7 and 0 <= all (gunler) and 12 >= all (gunler)),
  bitti boolean not null default false,
  -- Öğrenci yanıtını değiştirince silinir, koç yeniden bakar.
  koc_bakti_at timestamptz,
  degisti_at timestamptz not null default now()
);

create function gizli.baslangic_kurali() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if new.koc_bakti_at is not distinct from old.koc_bakti_at then
    new.koc_bakti_at := null;
    new.degisti_at := now();
  end if;
  return new;
end $$;
create trigger baslangic_kurali before update on public.baslangic_yaniti
  for each row execute function gizli.baslangic_kurali();

create table public.calisma_gunu (
  ogrenci_id uuid not null references public.ogrenci (id) on delete cascade,
  gun int not null check (gun between 1 and 7),
  blok int not null check (blok between 0 and 12),
  primary key (ogrenci_id, gun)
);

create table public.dershane_dersi (
  id uuid primary key default gen_random_uuid(),
  ogrenci_id uuid not null references public.ogrenci (id) on delete cascade,
  gun int not null check (gun between 1 and 7),
  sira int not null default 1,
  ders_id uuid not null references public.ders (id),
  unique (ogrenci_id, gun, sira)
);

create table public.konu_takvimi (
  ogrenci_id uuid not null references public.ogrenci (id) on delete cascade,
  hafta_basi date not null check (extract(isodow from hafta_basi) = 1),
  konu_id uuid not null references public.konu (id),
  primary key (ogrenci_id, hafta_basi, konu_id)
);

create table public.ogrenci_kitap (
  id uuid primary key default gen_random_uuid(),
  ogrenci_id uuid not null references public.ogrenci (id) on delete cascade,
  kitap_id uuid references public.kitap (id),
  -- Listede yoksa öğrenci adını yazar, koç onaylar.
  yazilan_ad text check (length(yazilan_ad) <= 120),
  durum text not null default 'bekliyor' check (durum in ('bekliyor', 'onayli', 'birakildi')),
  check (kitap_id is not null or yazilan_ad is not null),
  unique (ogrenci_id, kitap_id)
);

create table public.ogrenci_kamp (
  ogrenci_id uuid not null references public.ogrenci (id) on delete cascade,
  kamp_id uuid not null references public.kamp (id),
  baslangic date not null default gizli.bugun(),
  gunluk_dk int not null check (gunluk_dk between 5 and 600),
  hiz numeric not null default 1 check (hiz between 0.5 and 2),
  gunler int[] not null default '{1,2,3,4,5}' check (gunler <@ '{1,2,3,4,5,6,7}'::int[]),
  primary key (ogrenci_id, kamp_id)
);

create table public.video_ilerleme (
  ogrenci_id uuid not null references public.ogrenci (id) on delete cascade,
  video_id uuid not null references public.kamp_video (id) on delete cascade,
  izlenen_yuzde int not null default 0 check (izlenen_yuzde between 0 and 100),
  kaldigi_sn int not null default 0 check (kaldigi_sn >= 0),
  -- Site ölçtü ile öğrenci işaretledi ayrı görünür.
  ogrenci_bitti_dedi boolean not null default false,
  son_at timestamptz not null default now(),
  primary key (ogrenci_id, video_id)
);

create table public.haftalik_program (
  id uuid primary key default gen_random_uuid(),
  ogrenci_id uuid not null references public.ogrenci (id) on delete cascade,
  hafta_basi date not null check (extract(isodow from hafta_basi) = 1),
  -- Boşsa taslaktır, öğrenci ve veli görmez.
  gonderildi_at timestamptz,
  ogrenci_acti_at timestamptz,
  -- Gönderildiği andaki plan. Veli bunu görür: hafta içindeki taşıma ve yarım iş ona yansımaz.
  veli_plani jsonb not null default '[]',
  -- "Bu hafta neden böyle?" Öğrenci hemen, veli 3 saat sonra okur.
  aciklama text check (length(aciklama) <= 500),
  aciklama_at timestamptz not null default now(),
  unique (ogrenci_id, hafta_basi),
  unique (id, ogrenci_id)
);

create function gizli.aciklama_kurali() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if new.aciklama is distinct from old.aciklama then
    new.aciklama_at := now();
  end if;
  return new;
end $$;

create function gizli.plan_kopyasi() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.gonderildi_at is not null and old.gonderildi_at is null then
    -- Başlık, neden ve devir yazmaz: "kalan 5 soru" yarım işi, "son denemede eksik çıktı"
    -- veliye açılmamış denemeyi ele verir.
    select coalesce(jsonb_agg(jsonb_build_object('gun', g.gun, 'ders', d.ad, 'konu', k.ad, 'tur', g.tur,
      'soru_sayisi', g.soru_sayisi, 'sure_dk', g.sure_dk) order by g.gun, g.sira), '[]')
    into new.veli_plani
    from public.gorev g
    join public.ders d on d.id = g.ders_id
    left join public.konu k on k.id = g.konu_id and k.onay_at is not null
    where g.program_id = new.id and g.silindi_at is null;
  end if;
  return new;
end $$;
create trigger plan_kopyasi before update on public.haftalik_program
  for each row execute function gizli.plan_kopyasi();
create trigger aciklama_kurali before update on public.haftalik_program
  for each row execute function gizli.aciklama_kurali();

create table public.program_gunu (
  program_id uuid not null,
  ogrenci_id uuid not null,
  gun date not null,
  tur text not null check (tur in ('yogun', 'calisamaz', 'dershane_yok', 'dinlenme', 'tatil')),
  primary key (program_id, gun),
  foreign key (program_id, ogrenci_id) references public.haftalik_program (id, ogrenci_id) on delete cascade
);

create table public.gorev (
  id uuid primary key default gen_random_uuid(),
  program_id uuid not null,
  ogrenci_id uuid not null,
  gun date not null,
  sira int not null default 0,
  tur text not null check (tur in ('test', 'not', 'video', 'konu_ogren', 'deneme')),
  ders_id uuid not null references public.ders (id),
  konu_id uuid references public.konu (id),
  baslik text not null check (length(baslik) between 1 and 200),
  kaynak text check (length(kaynak) <= 200),
  kitap_test_id uuid references public.kitap_test (id),
  video_id uuid references public.kamp_video (id),
  soru_sayisi int check (soru_sayisi > 0),
  sure_dk int not null check (sure_dk between 1 and 600),
  neden text not null check (length(neden) <= 200),
  -- Önce bitmesi gereken görev (videonun testi).
  bagli_id uuid,
  onceki_id uuid,
  devir_sayisi int not null default 0 check (devir_sayisi between 0 and 2),
  silindi_at timestamptz,
  unique (id, ogrenci_id),
  foreign key (program_id, ogrenci_id) references public.haftalik_program (id, ogrenci_id) on delete cascade,
  foreign key (bagli_id, ogrenci_id) references public.gorev (id, ogrenci_id) on delete set null (bagli_id),
  foreign key (onceki_id, ogrenci_id) references public.gorev (id, ogrenci_id) on delete set null (onceki_id)
);
create index on public.gorev (program_id);
create index on public.gorev (ogrenci_id, gun);
create index on public.gorev (onceki_id);

create table public.gorev_isareti (
  gorev_id uuid primary key,
  ogrenci_id uuid not null,
  durum text not null check (durum in ('yapildi', 'yarim', 'yapilmadi', 'islenmedi', 'mazeretli')),
  neden text check (neden in ('anlamadim', 'zaman_yetmedi', 'kitap_yoktu', 'hastaydim', 'isteksizdim')),
  yapilan_soru int check (yapilan_soru >= 0),
  yanlis int check (yanlis >= 0),
  bos int check (bos >= 0),
  dogru int check (dogru >= 0),
  dershanede boolean not null default false,
  anladi boolean,
  -- Koç kapattı; öğrenci artık değiştiremez.
  kontrol_at timestamptz,
  isaretleyen_id uuid references public.hesap (id) on delete set null,
  isaretlendi_at timestamptz not null default now(),
  foreign key (gorev_id, ogrenci_id) references public.gorev (id, ogrenci_id) on delete cascade
);
create index on public.gorev_isareti (ogrenci_id);

create function gizli.gorev_kurali() returns trigger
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
    if new.gun is distinct from old.gun and old.gun < gizli.bugun() and v_program.gonderildi_at is not null then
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
create trigger gorev_kurali before insert or update on public.gorev
  for each row execute function gizli.gorev_kurali();

create function gizli.gun_kurali() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.haftalik_program p
    where p.id = new.program_id and new.gun between p.hafta_basi and p.hafta_basi + 6
  ) then
    raise exception 'Gün programın haftasında değil';
  end if;
  return new;
end $$;
create trigger gun_kurali before insert or update on public.program_gunu
  for each row execute function gizli.gun_kurali();

-- Kim, ne zaman işaretledi sunucuda yazılır. Doğru sayısını site hesaplar.
create function gizli.isaret_kurali() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_soru int;
begin
  -- Kural, satır yetkisinden önce çalışır; yetkisize görev hakkında bilgi vermesin.
  if auth.uid() is not null then
    if new.ogrenci_id is distinct from gizli.ben_ogrenci() and new.ogrenci_id not in (select gizli.yonettigim()) then
      raise exception 'Bu işlem için yetkin yok' using errcode = '42501';
    end if;
    new.isaretleyen_id := auth.uid();
    new.isaretlendi_at := now();
  end if;
  select soru_sayisi into v_soru from public.gorev where id = new.gorev_id and ogrenci_id = new.ogrenci_id;
  if coalesce(new.yapilan_soru, 0) > v_soru or coalesce(new.yanlis, 0) + coalesce(new.bos, 0) > v_soru then
    raise exception 'Bu test % soru', v_soru;
  end if;
  new.dogru := case when new.durum = 'yapildi' and new.yanlis is not null and new.bos is not null
    then v_soru - new.yanlis - new.bos end;
  return new;
end $$;
-- isaretleyen_id burada yok: hesap silinirken boşaltılması kurala takılmamalı.
create trigger isaret_kurali
  before insert or update of gorev_id, ogrenci_id, durum, neden, yapilan_soru, yanlis, bos, dershanede, anladi, kontrol_at
  on public.gorev_isareti
  for each row execute function gizli.isaret_kurali();

create function gizli.kitap_kurali() returns trigger
language plpgsql set search_path = ''
as $$
begin
  new.durum := case when new.kitap_id is null then 'bekliyor' else 'onayli' end;
  return new;
end $$;
create trigger kitap_kurali before insert on public.ogrenci_kitap
  for each row execute function gizli.kitap_kurali();
