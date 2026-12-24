-- Mesajlaşma ve kitap kontrolü tasarımlarının ek alanları, izinleri ve satır kuralları.

-- ---------------------------------------------------------------- çalışma günleri

-- Yanıt süresi ve arama sözü tatilde işlemez. Yönetici girer.
create table public.tatil (
  gun date primary key,
  ad text not null check (length(ad) between 1 and 80)
);

insert into public.ayar (anahtar, deger) values
  ('mesaj_saatleri', '{"baslangic": 9, "bitis": 18, "ayni_gun_arama_son": 17, "ertesi_gun_arama": 12, "duzeltme_dk": 15}');

create function gizli.mesaj_saati(p_ad text) returns int
language sql stable security definer set search_path = ''
as $$ select (deger ->> p_ad)::int from public.ayar where anahtar = 'mesaj_saatleri' $$;

create function gizli.is_gunu(p date) returns boolean
language sql stable security definer set search_path = ''
as $$ select extract(isodow from p) < 6 and not exists (select 1 from public.tatil where gun = p) $$;

create function gizli.sonraki_is_gunu(p date) returns date
language sql stable security definer set search_path = ''
as $$ select min(g)::date from generate_series(p + 1, p + 60, interval '1 day') g where gizli.is_gunu(g::date) $$;

-- "En geç ne zaman yanıtlanır?" 24 saat yalnız iş günlerinde işler.
-- Bitiş çalışma saatinin dışındaysa önceki çalışma saatinin sonuna çekilir.
create function gizli.en_gec_yanit(p_an timestamptz) returns timestamptz
language plpgsql stable security definer set search_path = ''
as $$
declare
  t timestamp := p_an at time zone 'Europe/Istanbul';
  v_bas interval := make_interval(hours => gizli.mesaj_saati('baslangic'));
  v_bit interval := make_interval(hours => gizli.mesaj_saati('bitis'));
  v_gun date := t::date;
  v_saat interval := t - t::date;
  v_son date;
begin
  if not gizli.is_gunu(v_gun) then
    v_gun := gizli.sonraki_is_gunu(v_gun);
    v_saat := '0';
  end if;
  v_son := gizli.sonraki_is_gunu(v_gun);
  return (case when v_saat < v_bas then v_gun + v_bit else v_son + least(v_saat, v_bit) end) at time zone 'Europe/Istanbul';
end $$;

-- "Koçumla konuşmak istiyorum": 17.00'den önceyse aynı gün 18.00, sonra ertesi iş günü 12.00.
create function gizli.arama_sozu(p_an timestamptz) returns timestamptz
language plpgsql stable security definer set search_path = ''
as $$
declare
  t timestamp := p_an at time zone 'Europe/Istanbul';
begin
  return (case
    when gizli.is_gunu(t::date) and t < t::date + make_interval(hours => gizli.mesaj_saati('ayni_gun_arama_son'))
      then t::date + make_interval(hours => gizli.mesaj_saati('bitis'))
    else gizli.sonraki_is_gunu(t::date) + make_interval(hours => gizli.mesaj_saati('ertesi_gun_arama')) end
  ) at time zone 'Europe/Istanbul';
end $$;

-- ---------------------------------------------------------------- mesaj

alter table public.mesaj
  -- Öğrenciye ve veliye yazılan söz. Koçun mesajında boştur, sonradan değişmez.
  add column yanit_son_at timestamptz,
  -- "Sorum yanıtlanmadı": hangi mesajın altında söylendi. Mesaj başına bir kez.
  add column yanitlanmayan_id uuid unique references public.mesaj (id) on delete cascade,
  -- Koçun "Bugün görüşeceğim" ve "Ulaşamadım" yazıları soruyu kapatmaz.
  add column yanit_sayilmaz boolean not null default false,
  add column sablon text check (sablon in ('ozet', 'gorusme', 'odev_uyarisi', 'kutlama')),
  -- "Yanlış kişiye gitti": yazı kayda taşınır, yerinde yalnız geri çekildiği yazar.
  add column geri_cekildi_at timestamptz;

create function gizli.mesaj_kurali() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  y public.yazisma;
  v_koc boolean;
begin
  if auth.uid() is null then
    return new;
  end if;
  if new.yazisma_id not in (select gizli.yazabildigim()) then
    raise exception 'Bu işlem için yetkin yok' using errcode = '42501';
  end if;
  select * into y from public.yazisma where id = new.yazisma_id;
  v_koc := y.koc_id = auth.uid();
  new.yanit_son_at := case when not v_koc then gizli.en_gec_yanit(now()) end;
  if not v_koc and (new.yanit_sayilmaz or new.sablon is not null) then
    raise exception 'Bu işlem için yetkin yok' using errcode = '42501';
  end if;
  if new.yanitlanmayan_id is not null and (v_koc or not exists (
    select 1 from public.mesaj m where m.id = new.yanitlanmayan_id and m.yazisma_id = y.id
  )) then
    raise exception 'Bu işlem için yetkin yok' using errcode = '42501';
  end if;
  -- Velinin ödev uyarısı, öğrenciye haber gitmeden gönderilmez.
  if new.sablon = 'odev_uyarisi' and y.veli_id is not null and not exists (
    select 1 from public.mesaj m join public.yazisma o on o.id = m.yazisma_id
    where o.ogrenci_id = y.ogrenci_id and o.koc_id = y.koc_id and o.veli_id is null
      and m.sablon = 'odev_uyarisi' and m.geri_cekildi_at is null
      and m.gonderildi_at > coalesce((
        select max(x.gonderildi_at) from public.mesaj x
        where x.yazisma_id = y.id and x.sablon = 'odev_uyarisi' and x.geri_cekildi_at is null), '-infinity')
  ) then
    raise exception 'Önce öğrenciye haber ver';
  end if;
  return new;
end $$;
create trigger mesaj_kurali before insert on public.mesaj
  for each row execute function gizli.mesaj_kurali();

-- Düzeltme 15 dakika açıktır; geri çekilen mesaj düzeltilmez.
create or replace function gizli.mesaj_duzeltme() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.govde is distinct from old.govde then
    -- Süre kuralı, yetkisize mesajın varlığını belli etmesin diye yalnız yazana söylenir.
    if new.geri_cekildi_at is null and auth.uid() = old.gonderen_id
      and old.gonderildi_at < now() - make_interval(mins => gizli.mesaj_saati('duzeltme_dk')) then
      raise exception 'Düzeltme süresi doldu';
    end if;
    if old.geri_cekildi_at is not null then
      raise exception 'Geri çekilen mesaj düzeltilemez';
    end if;
    insert into gizli.mesaj_gecmisi (mesaj_id, govde, degisti_at) values (old.id, old.govde, clock_timestamp());
    if new.geri_cekildi_at is null then
      new.duzenlendi_at := now();
    end if;
  end if;
  return new;
end $$;

-- "İlk hâlini gör": yazışmanın iki tarafı da görür. Geri çekilen mesajınki kapalıdır.
create function public.mesaj_ilk_hali(p_mesaj uuid) returns text
language sql stable security definer set search_path = ''
as $$
  select g.govde from gizli.mesaj_gecmisi g join public.mesaj m on m.id = g.mesaj_id
  where m.id = p_mesaj and m.geri_cekildi_at is null and m.yazisma_id in (select gizli.yazismalarim())
  order by g.degisti_at limit 1
$$;

-- Yalnız koç ve yalnız kendi mesajı, süresiz. Öbürlerinin 10 saniyelik "Vazgeç"i göndermeden öncedir.
create function public.mesaj_geri_cek(p_mesaj uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform gizli.yetki(gizli.rolum() = 'koc' and exists (
    select 1 from public.mesaj m where m.id = p_mesaj and m.gonderen_id = auth.uid()
      and m.yazisma_id in (select gizli.yazismalarim())));
  update public.mesaj set govde = 'Bu mesaj geri çekildi.', geri_cekildi_at = now()
  where id = p_mesaj and geri_cekildi_at is null;
end $$;

-- Dosyanın kendisi kapalı depoda, adı bu kaydın numarasıdır. Sunucu bu satırı görebilene kısa süreli adres verir.
create table public.mesaj_eki (
  id uuid primary key default gen_random_uuid(),
  mesaj_id uuid not null references public.mesaj (id) on delete cascade,
  sira int not null check (sira between 1 and 3),
  tur text not null check (tur in ('jpg', 'png', 'heic', 'pdf')),
  boyut int not null check (boyut between 1 and 10485760),
  unique (mesaj_id, sira)
);

-- Konuşma isteği: söz verilen saat yazılır, sonradan değişmez. Koç "Bugün görüşeceğim" derse koctan doludur.
alter table public.konusma_istegi
  add column koctan boolean not null default false,
  add column soz_at timestamptz;
create unique index tek_acik_istek on public.konusma_istegi (ogrenci_id, koctan) where kapandi_at is null;

create function gizli.istek_kurali() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  -- Koç kaygılı bir mesaj için aynı gün görüşür, tatil beklenmez.
  new.soz_at := case when new.koctan
    then (gizli.bugun() + time '23:59') at time zone 'Europe/Istanbul' else gizli.arama_sozu(new.istendi_at) end;
  return new;
end $$;
create trigger istek_kurali before insert on public.konusma_istegi
  for each row execute function gizli.istek_kurali();

-- ---------------------------------------------------------------- duyuru

create table public.duyuru (
  id uuid primary key default gen_random_uuid(),
  koc_id uuid not null default auth.uid() references public.hesap (id) on delete cascade,
  kime text not null check (kime in ('ogrenci', 'veli')),
  kapsam text not null default 'hepsi' check (kapsam in ('hepsi', 'dershaneli', 'dershanesiz')),
  govde text not null check (length(govde) between 1 and 1000),
  gonderildi_at timestamptz not null default now()
);
create index on public.duyuru (koc_id, gonderildi_at);

-- Gönderildiği anda kime gittiyse odur. Alıcılar birbirini görmez.
create table public.duyuru_alici (
  duyuru_id uuid not null references public.duyuru (id) on delete cascade,
  hesap_id uuid not null references public.hesap (id) on delete cascade,
  ogrenci_id uuid not null references public.ogrenci (id) on delete cascade,
  primary key (duyuru_id, hesap_id, ogrenci_id)
);
create index on public.duyuru_alici (hesap_id);

create function gizli.duyuru_kisileri(p_kime text, p_kapsam text) returns table (hesap_id uuid, ogrenci_id uuid)
language sql stable security definer set search_path = ''
as $$
  select k.hesap_id, o.id
  from public.ogrenci o
  join public.hesap h on h.id = o.id and h.durum = 'acik'
  cross join lateral (
    select o.id as hesap_id where p_kime = 'ogrenci'
    union all
    select vo.veli_id from public.veli_ogrenci vo join public.hesap v on v.id = vo.veli_id and v.durum = 'acik'
    where p_kime = 'veli' and vo.ogrenci_id = o.id and vo.koptu_at is null
      and (o.veli_onayi_gerekli or vo.ogrenci_izni_at is not null)
  ) k
  where o.id in (select gizli.ogrencilerim())
    and case p_kapsam when 'hepsi' then true when 'dershaneli' then o.dershane when 'dershanesiz' then not o.dershane end
$$;

-- Önizleme: "Bu yazı 118 veliye gidecek."
create function public.duyuru_sayisi(p_kime text, p_kapsam text default 'hepsi') returns int
language sql stable security definer set search_path = ''
as $$ select count(distinct hesap_id)::int from gizli.duyuru_kisileri(p_kime, p_kapsam) $$;

create function public.duyuru_gonder(p_kime text, p_kapsam text, p_govde text) returns int
language plpgsql security definer set search_path = ''
as $$
declare
  v_id uuid;
begin
  perform gizli.yetki(gizli.rolum() = 'koc');
  insert into public.duyuru (kime, kapsam, govde) values (p_kime, p_kapsam, p_govde) returning id into v_id;
  insert into public.duyuru_alici (duyuru_id, hesap_id, ogrenci_id)
  select v_id, k.hesap_id, k.ogrenci_id from gizli.duyuru_kisileri(p_kime, p_kapsam) k;
  if not found then
    raise exception 'Bu duyuruyu alacak kimse yok';
  end if;
  return public.duyuru_sayisi(p_kime, p_kapsam);
end $$;

create function gizli.duyurularim() returns setof uuid
language sql stable security definer set search_path = ''
as $$
  select a.duyuru_id from public.duyuru_alici a
  where a.hesap_id = auth.uid() and (a.ogrenci_id = gizli.ben_ogrenci() or a.ogrenci_id in (select gizli.cocuklarim()))
  union
  select d.id from public.duyuru d where d.koc_id = auth.uid() and gizli.rolum() = 'koc'
$$;

-- ---------------------------------------------------------------- kitaplar

alter table public.ogrenci_kitap
  drop constraint ogrenci_kitap_durum_check,
  -- birakildi: "Ara ver", çözülenler durur. konusulacak: koç eklemedi, öğrenciyle konuşacak.
  add constraint ogrenci_kitap_durum_check check (durum in ('bekliyor', 'onayli', 'birakildi', 'konusulacak')),
  -- Öğrenci kaçıncı testte kaldığını hatırlamıyor; koç sorar.
  add column yeri_sorulacak boolean not null default false,
  add unique (id, ogrenci_id);

-- Konu başına bir ana kitap. Listede olmayan kitap yedektir, plana girmez.
create table public.ana_kitap (
  ogrenci_id uuid not null,
  konu_id uuid not null references public.konu (id),
  ogrenci_kitap_id uuid not null,
  primary key (ogrenci_id, konu_id),
  foreign key (ogrenci_kitap_id, ogrenci_id) references public.ogrenci_kitap (id, ogrenci_id) on delete cascade
);

-- Koçun plan ayarı. Satırı olmayan test plandadır.
create table public.test_plani (
  ogrenci_id uuid not null references public.ogrenci (id) on delete cascade,
  kitap_test_id uuid not null references public.kitap_test (id),
  plan_disi boolean not null default false,
  siraya_alindi boolean not null default false,
  primary key (ogrenci_id, kitap_test_id),
  check (not (plan_disi and siraya_alindi))
);

-- Öğrencinin kitaptaki testi. Programdaki görevle iki yönlü eşlenir.
create table public.ogrenci_testi (
  ogrenci_id uuid not null references public.ogrenci (id) on delete cascade,
  kitap_test_id uuid not null references public.kitap_test (id),
  -- yapildi: sayılar boşsa sonuç bekliyor. sonucsuz: hatırlamıyor. onceden: siteden önce çözmüş.
  -- Son ikisi hıza girmez.
  durum text not null check (durum in ('yapildi', 'yarim', 'sonucsuz', 'onceden', 'atlandi')),
  atlama_nedeni text check (atlama_nedeni in ('gormedik', 'takildim', 'sonra')),
  yanlis int check (yanlis >= 0),
  bos int check (bos >= 0),
  dogru int check (dogru >= 0),
  yazildi_at timestamptz not null default now(),
  -- Doluysa sonuç programdaki görevden geldi.
  gorev_id uuid,
  -- Koç baktı; öğrenci artık değiştiremez.
  kontrol_at timestamptz,
  primary key (ogrenci_id, kitap_test_id),
  check (atlama_nedeni is null or durum = 'atlandi'),
  check ((yanlis is null and bos is null) or durum = 'yapildi'),
  foreign key (gorev_id, ogrenci_id) references public.gorev (id, ogrenci_id) on delete set null (gorev_id)
);
create index on public.ogrenci_testi (kitap_test_id);
create index on public.ogrenci_testi (gorev_id);

create function gizli.test_kurali() returns trigger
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
  if tg_op = 'INSERT' or (new.durum, new.yanlis, new.bos) is distinct from (old.durum, old.yanlis, old.bos) then
    new.yazildi_at := now();
  end if;
  return new;
end $$;
-- gorev_id burada yok: görev silinirken boşaltılması kurala takılmamalı.
create trigger test_kurali
  before insert or update of ogrenci_id, kitap_test_id, durum, atlama_nedeni, yanlis, bos, kontrol_at on public.ogrenci_testi
  for each row execute function gizli.test_kurali();

-- Kitaplık ortaktır: sonucu yazılmış testin soru sayısı değişirse başka koçların öğrencilerinin sonucu bozulur.
-- Sonucu olan test silinemez de (yukarıdaki bağ).
create function gizli.kitap_testi_kurali() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if exists (select 1 from public.ogrenci_testi where kitap_test_id = old.id) then
    raise exception 'Bu testin sonucu yazılmış, soru sayısı ve kitabı değişmez';
  end if;
  return new;
end $$;
create trigger kitap_testi_kurali before update on public.kitap_test
  for each row when (new.soru_sayisi <> old.soru_sayisi or new.kitap_id <> old.kitap_id)
  execute function gizli.kitap_testi_kurali();

create function gizli.devredildi(p_gorev uuid) returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.gorev where onceki_id = p_gorev and silindi_at is null) $$;

-- Programda işaretlenen test kitaba işlenir. Koçun kontrol ettiği sonuç değişmez, yazılmış sayı silinmez.
create function gizli.isaret_kitaba() returns trigger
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
      -- Bağ, işareti kaldırınca silinecek sonucu belirler: elle ya da başka bitmiş görevle yazılmış sonuç bağlanmaz.
      gorev_id = case
        when t.gorev_id is null and t.yanlis is not null then null
        when exists (select 1 from public.gorev_isareti i where i.gorev_id = t.gorev_id and i.durum = 'yapildi') then t.gorev_id
        else excluded.gorev_id end
    where t.kontrol_at is null and (t.gorev_id = excluded.gorev_id or excluded.yanlis is not null
      or t.durum in ('yarim', 'atlandi') or (t.yanlis is null and excluded.durum = 'yapildi'));
  return null;
end $$;
create trigger isaret_kitaba after insert or update or delete on public.gorev_isareti
  for each row execute function gizli.isaret_kitaba();

-- Kitapta yazılan sonuç, gönderilmiş programdaki aynı görevi de tamamlar; silinen sonuç işareti de kaldırır.
create function gizli.kitap_isarete() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  t public.ogrenci_testi := case when tg_op = 'DELETE' then old else new end;
  v_gorev uuid;
begin
  if pg_trigger_depth() > 1 then
    return null;
  end if;
  if tg_op = 'DELETE' or t.durum not in ('yapildi', 'sonucsuz') then
    if gizli.devredildi(t.gorev_id) is not true then
      delete from public.gorev_isareti where gorev_id = t.gorev_id and kontrol_at is null and durum in ('yapildi', 'yarim');
    end if;
    if tg_op <> 'DELETE' then
      update public.ogrenci_testi set gorev_id = null where ogrenci_id = t.ogrenci_id and kitap_test_id = t.kitap_test_id and gorev_id is not null;
    end if;
    return null;
  end if;
  select g.id into v_gorev from public.gorev g
  join public.haftalik_program p on p.id = g.program_id and p.gonderildi_at is not null
  join public.kitap_test x on x.id = g.kitap_test_id and x.soru_sayisi = g.soru_sayisi
  left join public.gorev_isareti i on i.gorev_id = g.id
  where g.ogrenci_id = t.ogrenci_id and g.kitap_test_id = t.kitap_test_id and g.silindi_at is null
    and i.kontrol_at is null and i.durum is distinct from 'mazeretli' and not gizli.devredildi(g.id)
    -- Sonuç bir göreve bağlıysa yalnız o görev düzelir.
    and (g.id = t.gorev_id or t.gorev_id is null or gizli.devredildi(t.gorev_id))
  order by g.gun desc limit 1;
  if v_gorev is not null then
    insert into public.gorev_isareti (gorev_id, ogrenci_id, durum, yanlis, bos)
    values (v_gorev, t.ogrenci_id, 'yapildi', t.yanlis, t.bos)
    on conflict (gorev_id) do update set durum = 'yapildi', neden = null, yapilan_soru = null, yanlis = excluded.yanlis, bos = excluded.bos;
    update public.ogrenci_testi set gorev_id = v_gorev where ogrenci_id = t.ogrenci_id and kitap_test_id = t.kitap_test_id;
  end if;
  return null;
end $$;
create trigger kitap_isarete after insert or update of durum, yanlis, bos or delete on public.ogrenci_testi
  for each row execute function gizli.kitap_isarete();

-- "Kaçıncı teste kadar çözdün?" Sonuç istenmez, hıza girmez. Yazılmış sonuca dokunmaz.
create function public.onceden_cozdum(p_kitap uuid, p_konu uuid, p_kacinci int) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  k public.ogrenci_kitap;
begin
  select * into k from public.ogrenci_kitap where id = p_kitap;
  perform gizli.yetki(coalesce(k.ogrenci_id = gizli.ben_ogrenci(), false) or k.ogrenci_id in (select gizli.yonettigim()));
  with t as (
    select x.id, row_number() over (order by x.sira) as n from public.kitap_test x
    where x.kitap_id = k.kitap_id and x.konu_id = p_konu
  ), sil as (
    delete from public.ogrenci_testi o using t
    where o.kitap_test_id = t.id and o.ogrenci_id = k.ogrenci_id and o.durum = 'onceden' and o.kontrol_at is null and t.n > p_kacinci
  )
  insert into public.ogrenci_testi (ogrenci_id, kitap_test_id, durum)
  select k.ogrenci_id, t.id, 'onceden' from t where t.n <= p_kacinci
  on conflict (ogrenci_id, kitap_test_id) do nothing;
end $$;

create function public.kitapta_yerimi_hatirlamiyorum(p_kitap uuid) returns void
language sql security definer set search_path = ''
as $$ update public.ogrenci_kitap set yeri_sorulacak = true where id = p_kitap and ogrenci_id = gizli.ben_ogrenci() $$;

-- Koçun daha onaylamadığı kitapta çözülen test. Onayda koç kitaptaki teste bağlar.
create table public.bekleyen_test (
  id uuid primary key default gen_random_uuid(),
  ogrenci_id uuid not null,
  ogrenci_kitap_id uuid not null,
  konu_id uuid references public.konu (id),
  ad text not null check (length(ad) between 1 and 80),
  soru_sayisi int not null check (soru_sayisi between 1 and 200),
  yanlis int not null check (yanlis >= 0),
  bos int not null check (bos >= 0),
  yazildi_at timestamptz not null default now(),
  check (yanlis + bos <= soru_sayisi),
  foreign key (ogrenci_kitap_id, ogrenci_id) references public.ogrenci_kitap (id, ogrenci_id) on delete cascade
);
create index on public.bekleyen_test (ogrenci_kitap_id);

create function public.bekleyen_testi_isle(p_bekleyen uuid, p_test uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  b public.bekleyen_test;
begin
  select * into b from public.bekleyen_test where id = p_bekleyen for update;
  perform gizli.yetki(b.ogrenci_id in (select gizli.yonettigim()));
  if not exists (
    select 1 from public.kitap_test t join public.ogrenci_kitap ok on ok.kitap_id = t.kitap_id
    where t.id = p_test and ok.id = b.ogrenci_kitap_id and t.soru_sayisi = b.soru_sayisi
  ) then
    raise exception 'Test bu kitapta yok ya da soru sayısı farklı';
  end if;
  insert into public.ogrenci_testi as t (ogrenci_id, kitap_test_id, durum, yanlis, bos)
  values (b.ogrenci_id, p_test, 'yapildi', b.yanlis, b.bos)
  on conflict (ogrenci_id, kitap_test_id) do update
    set durum = 'yapildi', atlama_nedeni = null, yanlis = excluded.yanlis, bos = excluded.bos
    where t.yanlis is null and t.kontrol_at is null;
  if not found then
    raise exception 'Bu testin sonucu zaten yazılmış';
  end if;
  delete from public.bekleyen_test where id = b.id;
end $$;

-- ---------------------------------------------------------------- izinler ve satır kuralları

do $$
declare t text;
begin
  foreach t in array array['tatil', 'mesaj_eki', 'duyuru', 'duyuru_alici', 'ana_kitap', 'test_plani', 'ogrenci_testi', 'bekleyen_test'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format('grant select on public.%I to authenticated', t);
  end loop;
end $$;
grant execute on all functions in schema public, gizli, sunucu to service_role;
grant execute on function
  gizli.duyurularim(),
  public.mesaj_ilk_hali(uuid), public.mesaj_geri_cek(uuid),
  public.duyuru_sayisi(text, text), public.duyuru_gonder(text, text, text),
  public.onceden_cozdum(uuid, uuid, int), public.kitapta_yerimi_hatirlamiyorum(uuid), public.bekleyen_testi_isle(uuid, uuid)
to authenticated;

grant insert, update, delete on public.tatil to authenticated;
create policy oku on public.tatil for select to authenticated using ((select gizli.rolum()) is not null);
create policy yonet on public.tatil for all to authenticated
  using ((select gizli.yonetici_mi())) with check ((select gizli.yonetici_mi()));

grant insert (yanitlanmayan_id, yanit_sayilmaz, sablon) on public.mesaj to authenticated;

-- Eki, mesajı gören görür; geri çekilen mesajınki kapanır.
grant insert on public.mesaj_eki to authenticated;
create policy oku on public.mesaj_eki for select to authenticated
  using (mesaj_id in (select m.id from public.mesaj m where m.geri_cekildi_at is null));
create policy ekle on public.mesaj_eki for insert to authenticated with check (
  mesaj_id in (select m.id from public.mesaj m where m.gonderen_id = auth.uid() and m.geri_cekildi_at is null
    and m.gonderildi_at > now() - interval '1 hour' and m.yazisma_id in (select gizli.yazabildigim()))
);

grant insert (koctan) on public.konusma_istegi to authenticated;
drop policy iste on public.konusma_istegi;
create policy iste on public.konusma_istegi for insert to authenticated with check (
  (not koctan and ogrenci_id = (select gizli.ben_ogrenci())) or (koctan and ogrenci_id in (select gizli.ogrencilerim()))
);

-- Duyuru da mesaj gibi yöneticiye kapalıdır.
create policy oku on public.duyuru for select to authenticated using (id in (select gizli.duyurularim()));
create policy oku on public.duyuru_alici for select to authenticated using (
  duyuru_id in (select gizli.duyurularim())
  and (hesap_id = auth.uid() or ogrenci_id in (select gizli.ogrencilerim()))
);

grant update (yeri_sorulacak) on public.ogrenci_kitap to authenticated;

-- Koçun yazdığı, öğrencinin okuduğu.
grant insert, update, delete on public.ana_kitap, public.test_plani to authenticated;
do $$
declare t text;
begin
  foreach t in array array['ana_kitap', 'test_plani', 'ogrenci_testi', 'bekleyen_test'] loop
    execute format('create policy oku on public.%I for select to authenticated using (ogrenci_id = (select gizli.ben_ogrenci()) or ogrenci_id in (select gizli.yonettigim()))', t);
    execute format('create policy koc on public.%I for all to authenticated using (ogrenci_id in (select gizli.yonettigim())) with check (ogrenci_id in (select gizli.yonettigim()))', t);
  end loop;
end $$;

grant delete, insert (ogrenci_id, kitap_test_id, durum, atlama_nedeni, yanlis, bos, kontrol_at),
  update (durum, atlama_nedeni, yanlis, bos, kontrol_at) on public.ogrenci_testi to authenticated;
create policy ogrenci_ekle on public.ogrenci_testi for insert to authenticated
  with check (ogrenci_id = (select gizli.ben_ogrenci()) and kontrol_at is null);
-- Koçun programda kontrol ettiği görevin testi de kapalıdır.
create policy ogrenci_duzenle on public.ogrenci_testi for update to authenticated
  using (ogrenci_id = (select gizli.ben_ogrenci()) and kontrol_at is null and not exists (
    select 1 from public.gorev_isareti i where i.gorev_id = ogrenci_testi.gorev_id and i.kontrol_at is not null))
  with check (ogrenci_id = (select gizli.ben_ogrenci()) and kontrol_at is null);
create policy ogrenci_sil on public.ogrenci_testi for delete to authenticated
  using (ogrenci_id = (select gizli.ben_ogrenci()) and kontrol_at is null and not exists (
    select 1 from public.gorev_isareti i where i.gorev_id = ogrenci_testi.gorev_id and i.kontrol_at is not null));

grant delete, insert (id, ogrenci_id, ogrenci_kitap_id, konu_id, ad, soru_sayisi, yanlis, bos),
  update (konu_id, ad, soru_sayisi, yanlis, bos) on public.bekleyen_test to authenticated;
create policy ogrenci on public.bekleyen_test for all to authenticated
  using (ogrenci_id = (select gizli.ben_ogrenci())) with check (ogrenci_id = (select gizli.ben_ogrenci()));

do $$
declare t text;
begin
  foreach t in array array['tatil', 'ana_kitap', 'test_plani', 'ogrenci_testi'] loop
    execute format('create trigger kayit after insert or update or delete on public.%I for each row execute function gizli.kaydet()', t);
  end loop;
end $$;
