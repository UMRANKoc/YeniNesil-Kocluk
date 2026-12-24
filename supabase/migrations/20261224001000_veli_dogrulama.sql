-- Veli kodu, numara doğrulama ve şifre yenileme. İlke: koç köprüdür, anahtar değildir.
--
-- İlk veli kodunu ve veli numarasını kurum (yönetici) verir, koç yalnız bağlantıyı gönderir.
-- Koçun bağlantısıyla ya da açık kalan telefondan yenilenen veli hesabı kısıtlı açılır:
-- özet, denemeler ve onayı geri alma açıktır; yazışma, randevu, yeni onay, veri talebi ve yedek kod kapalıdır.
-- Kısıt süreyle kalkmaz. Yedek kodla ya da kurumun aramasıyla kalkar.

create table gizli.kisitli (
  hesap_id uuid primary key references public.hesap (id) on delete cascade,
  an timestamptz not null default now(),
  -- "Beni arayın"a basınca velinin ekranında görünen sayı. Yönetici göremez, veliden duyar.
  sayi text check (sayi ~ '^[0-9]{4}$'),
  yanlis int not null default 0
);

-- Yöneticinin arayacağı kişiler. Koça kapalıdır: bildirim koçla ilgili olabilir.
create table public.arama_istegi (
  id uuid primary key default gen_random_uuid(),
  hesap_id uuid not null references public.hesap (id) on delete cascade,
  -- dogrula: "Beni arayın". istemedi: yenilemeyi kendisi istememiş. degistirmedi: şifresi bilgisi dışında değişmiş.
  tur text not null check (tur in ('dogrula', 'istemedi', 'degistirmedi')),
  istendi_at timestamptz not null default now(),
  sonuclandi_at timestamptz,
  sonuc text check (sonuc in ('dogrulandi', 'korundu', 'sorun_yok', 'yenilendi')),
  check ((sonuclandi_at is null) = (sonuc is null))
);
create unique index on public.arama_istegi (hesap_id, tur) where sonuclandi_at is null;

create table sunucu.yedek_kod (
  hesap_id uuid primary key references public.hesap (id) on delete cascade,
  ozet bytea not null
);

-- "Bu şifre 12 Aralık'ta değişti" uyarısı için. degisti_at boşsa yenileme yarıda demektir.
create table sunucu.eski_sifre (
  hesap_id uuid primary key references public.hesap (id) on delete cascade,
  ozet text not null,
  degisti_at timestamptz
);

-- yedek: yedek kodla, cihaz: açık kalan telefondan. İkisini de kişi kendisi başlatır.
alter table sunucu.davet
  drop constraint davet_tur_check,
  add constraint davet_tur_check check (tur in ('ogrenci', 'veli', 'yenileme', 'yedek', 'cihaz'));

alter table public.iletisim
  add column dogrulandi_at timestamptz,
  -- Numara son 30 günde değiştiyse yönetici eskisini de arar.
  add column onceki_telefon text,
  add column degisti_at timestamptz;

create function gizli.numara_kurali() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if new.telefon is distinct from old.telefon then
    new.dogrulandi_at := null;
    new.onceki_telefon := old.telefon;
    new.degisti_at := now();
  end if;
  return new;
end $$;
create trigger numara_kurali before update on public.iletisim
  for each row execute function gizli.numara_kurali();

-- Velinin numarasını yalnız yönetici yazar.
create function gizli.numarasini_yazar(p_hesap uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select gizli.hesabi_yonetir(p_hesap)
    and (gizli.yonetici_mi() or not exists (select 1 from public.hesap h where h.id = p_hesap and h.rol = 'veli'))
$$;

create function gizli.rasgele(p_uzunluk int, p_harfler text) returns text
language sql volatile set search_path = ''
as $$
  select string_agg(substr(p_harfler, get_byte(b.ham, i) % length(p_harfler) + 1, 1), '')
  from (select sha256(convert_to(gen_random_uuid()::text || gen_random_uuid()::text, 'UTF8')) as ham) b,
    generate_series(0, p_uzunluk - 1) i
$$;

-- ---------------------------------------------------------------- kısıtlı veli

create function gizli.kisitli_mi() returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from gizli.kisitli k where k.hesap_id = auth.uid()) $$;

-- Velinin adına bir şey yapılan yerler bunu, yalnız okunan yerler cocuklarim() kullanır.
create function gizli.tam_cocuklarim() returns setof uuid
language sql stable security definer set search_path = ''
as $$ select c from gizli.cocuklarim() c where not gizli.kisitli_mi() $$;

-- Açık bildirimler durur; onları yönetici sonuçlandırır.
create function gizli.kisidi_kaldir(p_hesap uuid, p_sonuc text) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  delete from gizli.kisitli where hesap_id = p_hesap;
  update public.arama_istegi set sonuclandi_at = now(), sonuc = p_sonuc
  where hesap_id = p_hesap and tur = 'dogrula' and sonuclandi_at is null;
end $$;

create or replace function gizli.yazismalarim() returns setof uuid
language sql stable security definer set search_path = ''
as $$
  select y.id from public.yazisma y
  where (y.veli_id is null and y.ogrenci_id = gizli.ben_ogrenci())
    or (y.veli_id = auth.uid() and y.ogrenci_id in (select gizli.tam_cocuklarim()))
    or (y.koc_id = auth.uid() and y.ogrenci_id in (select gizli.ogrencilerim()))
$$;

create or replace function public.yazisma_ac(p_ogrenci uuid, p_veli uuid default null) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_veli uuid;
  v_koc uuid := (select koc_id from public.ogrenci where id = p_ogrenci);
  v_id uuid;
begin
  if p_ogrenci = gizli.ben_ogrenci() then
    v_veli := null;
  elsif p_ogrenci in (select gizli.tam_cocuklarim()) then
    v_veli := auth.uid();
  else
    perform gizli.yetki(p_ogrenci in (select gizli.ogrencilerim()));
    perform gizli.yetki(p_veli is null or exists (
      select 1 from public.veli_ogrenci where veli_id = p_veli and ogrenci_id = p_ogrenci and koptu_at is null));
    v_veli := p_veli;
  end if;
  insert into public.yazisma (ogrenci_id, koc_id, veli_id) values (p_ogrenci, v_koc, v_veli)
  on conflict (ogrenci_id, koc_id, veli_id) do nothing;
  select id into v_id from public.yazisma
  where ogrenci_id = p_ogrenci and koc_id = v_koc and veli_id is not distinct from v_veli;
  return v_id;
end $$;

create or replace function gizli.duyurularim() returns setof uuid
language sql stable security definer set search_path = ''
as $$
  select a.duyuru_id from public.duyuru_alici a
  where a.hesap_id = auth.uid() and (a.ogrenci_id = gizli.ben_ogrenci() or a.ogrenci_id in (select gizli.tam_cocuklarim()))
  union
  select d.id from public.duyuru d where d.koc_id = auth.uid() and gizli.rolum() = 'koc'
$$;

create or replace function public.randevu_al(p_saat uuid, p_ogrenci uuid) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  s public.uygun_saat;
  v_id uuid;
begin
  perform gizli.yetki(coalesce(p_ogrenci = gizli.ben_ogrenci(), false) or p_ogrenci in (select gizli.tam_cocuklarim()));
  select u.* into s from public.uygun_saat u
  join public.ogrenci o on o.koc_id = u.koc_id and o.id = p_ogrenci
  where u.id = p_saat for update of u;
  if not found or s.dolu or s.baslangic <= now() then
    raise exception 'Bu saat artık uygun değil';
  end if;
  update public.uygun_saat set dolu = true where id = s.id;
  insert into public.randevu (ogrenci_id, koc_id, veli_id, uygun_saat_id, baslangic, bitis)
  values (p_ogrenci, s.koc_id, case when gizli.rolum() = 'veli' then auth.uid() end, s.id, s.baslangic, s.bitis)
  returning id into v_id;
  return v_id;
end $$;

create or replace function gizli.randevularim() returns setof uuid
language sql stable security definer set search_path = ''
as $$
  select r.id from public.randevu r
  where (r.veli_id is null and r.ogrenci_id = gizli.ben_ogrenci())
    or (r.veli_id = auth.uid() and r.ogrenci_id in (select gizli.tam_cocuklarim()))
    or (r.koc_id = auth.uid() and r.ogrenci_id in (select gizli.ogrencilerim()))
$$;

create or replace function public.riza_ver(p_ogrenci uuid, p_metin uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_tur text := (select tur from public.metin where id = p_metin and yayin_at <= now());
begin
  perform gizli.yetki(v_tur is not null and (
    case when (select veli_onayi_gerekli from public.ogrenci where id = p_ogrenci)
      then p_ogrenci in (select gizli.velisi_oldugum()) and not gizli.kisitli_mi()
      else p_ogrenci = gizli.ben_ogrenci() end
  ));
  insert into public.riza (ogrenci_id, veren_id, metin_id, tur) values (p_ogrenci, auth.uid(), p_metin, v_tur)
  on conflict (ogrenci_id, tur) where geri_alindi_at is null do nothing;
end $$;

drop policy iste on public.veri_talebi;
create policy iste on public.veri_talebi for insert to authenticated with check (
  isteyen_id = auth.uid()
  and (ogrenci_id = (select gizli.ben_ogrenci())
    or (ogrenci_id in (select gizli.velisi_oldugum()) and not (select gizli.kisitli_mi())))
);

-- ---------------------------------------------------------------- bağlantı ve ilk kod

-- Kişinin kendi başlattığı yenileme, hesap açık kaldıkça geçerlidir.
create or replace function sunucu.davet_durumu(d sunucu.davet) returns text
language sql stable set search_path = ''
as $$
  select case
    when d.kullanildi_at is not null then 'kullanilmis'
    when d.kapandi_at is not null then 'kapali'
    when d.tur in ('yedek', 'cihaz') and not exists (
      select 1 from public.hesap h where h.id = d.hesap_id and h.durum = 'acik') then 'kapali'
    when d.tur not in ('yedek', 'cihaz') and not gizli.yonetebilir(d.ureten_id, d.hesap_id) then 'kapali'
    when d.bitis <= now() then 'dolmus'
    else 'gecerli' end
$$;

drop function public.davet_uret(uuid);
-- Bağlantı yalnız bir kez, burada döner. Önceki bağlantı kapanır. Velinin kodunu veli_kodu_ver() verir.
create function public.davet_uret(p_hesap uuid)
returns table (jeton text, tur text, bitis timestamptz)
language plpgsql security definer set search_path = ''
as $$
declare
  h public.hesap;
  v_jeton text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  v_tur text;
  v_bitis timestamptz;
begin
  perform gizli.yetki(gizli.hesabi_yonetir(p_hesap));
  select * into h from public.hesap x where x.id = p_hesap for update;
  if h.durum = 'pasif' then
    raise exception 'Hesap kapalı';
  end if;
  if h.rol = 'ogrenci' and exists (
    select 1 from public.ogrenci o where o.id = h.id and o.veli_onayi_gerekli
  ) and not gizli.riza_var(h.id, 'hesap_acma') then
    raise exception 'Önce veli onayı gerekiyor';
  end if;
  v_tur := case when h.durum = 'bekliyor' and h.rol in ('ogrenci', 'veli') then h.rol else 'yenileme' end;
  update sunucu.davet d set kapandi_at = now()
  where d.hesap_id = h.id and d.kullanildi_at is null and d.kapandi_at is null
    and d.tur not in ('yedek', 'cihaz');
  insert into sunucu.davet as d (ozet, hesap_id, ureten_id, tur)
  values (sunucu.davet_ozeti(v_jeton), h.id, auth.uid(), v_tur)
  returning d.bitis into v_bitis;
  delete from sunucu.giris_istegi g where g.hesap_id = h.id;
  insert into public.islem_kaydi (yapan_id, tablo, islem, kayit_id) values (auth.uid(), 'davet', v_tur, h.id::text);
  return query select v_jeton, v_tur, v_bitis;
end $$;

-- Yönetici, doğruladığı numarayı arar ve kodu okur. Kod koçun gönderdiği son bağlantıya bağlıdır.
create function public.veli_kodu_ver(p_veli uuid) returns text
language plpgsql security definer set search_path = ''
as $$
declare
  v_davet uuid;
  v_kod text := gizli.rasgele(6, '0123456789');
begin
  perform gizli.yetki(gizli.yonetici_mi());
  if not exists (select 1 from public.iletisim i where i.hesap_id = p_veli and i.dogrulandi_at is not null) then
    raise exception 'Önce velinin numarasını doğrula';
  end if;
  select d.id into v_davet from sunucu.davet d
  where d.hesap_id = p_veli and d.tur = 'veli' and sunucu.davet_durumu(d) = 'gecerli' for update;
  if not found then
    raise exception 'Önce veliye bağlantı gönderilmeli';
  end if;
  update sunucu.davet set kod_ozeti = sunucu.davet_ozeti(v_davet || v_kod), yanlis = 0, dogrulandi_at = null
  where id = v_davet;
  insert into public.islem_kaydi (yapan_id, tablo, islem, kayit_id) values (auth.uid(), 'davet', 'veli_kodu', p_veli::text);
  return v_kod;
end $$;

-- p_telefon, yöneticinin gerçekten aradığı numaradır; arada değiştiyse doğrulanmaz.
create function public.numara_dogrula(p_veli uuid, p_telefon text) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform gizli.yetki(gizli.yonetici_mi());
  update public.iletisim i set dogrulandi_at = now()
  where i.hesap_id = p_veli and i.telefon = p_telefon
    and exists (select 1 from public.hesap h where h.id = p_veli and h.rol = 'veli');
  if not found then
    raise exception 'Bu numara velide kayıtlı değil';
  end if;
end $$;

drop function sunucu.davet_dogrula(text, text);
create function sunucu.davet_dogrula(p_jeton text, p_yazilan text)
returns table (sonuc text, kullanici_adi text, ad text, kalan int)
language plpgsql set search_path = ''
as $$
declare
  d sunucu.davet;
  h public.hesap;
  v_ad text;
  v_uydu boolean;
  v_sinir int;
begin
  select * into d from sunucu.davet x where x.ozet = sunucu.davet_ozeti(p_jeton) for update;
  if not found or sunucu.davet_durumu(d) <> 'gecerli' then
    return query select 'kapandi', null::text, null::text, 0;
    return;
  end if;
  -- Kurum kodu henüz vermedi; deneme hakkı harcanmaz.
  if d.tur = 'veli' and d.kod_ozeti is null then
    return query select 'kod_bekliyor', null::text, null::text, null::int;
    return;
  end if;
  v_sinir := case d.tur when 'ogrenci' then 3 else 5 end;
  select * into h from public.hesap x where x.id = d.hesap_id;
  select g.kullanici_adi into v_ad from public.giris_bilgisi g where g.hesap_id = h.id;
  v_uydu := case d.tur
    when 'ogrenci' then gizli.sade(p_yazilan) = gizli.sade(h.ad || ' ' || h.soyad)
    when 'veli' then sunucu.davet_ozeti(d.id || btrim(p_yazilan)) = d.kod_ozeti
    else gizli.sade(p_yazilan) = v_ad end;
  if coalesce(v_uydu, false) then
    update sunucu.davet x set dogrulandi_at = now() where x.id = d.id;
    return query select 'tamam', v_ad, h.ad, null::int;
  elsif d.yanlis + 1 >= v_sinir then
    update sunucu.davet x set yanlis = x.yanlis + 1, kapandi_at = now() where x.id = d.id;
    return query select 'kapandi', null::text, null::text, 0;
  else
    update sunucu.davet x set yanlis = x.yanlis + 1 where x.id = d.id;
    return query select 'uymadi', null::text, null::text, v_sinir - d.yanlis - 1;
  end if;
end $$;

-- ---------------------------------------------------------------- şifre yenileme

create function sunucu.eski_sifreyi_tut(p_hesap uuid) returns void
language sql security definer set search_path = ''
as $$
  insert into sunucu.eski_sifre as e (hesap_id, ozet)
  select u.id, u.encrypted_password from auth.users u where u.id = p_hesap and u.encrypted_password <> ''
  -- Yarıda kalan yenileme tekrarlanırsa ilk tutulan kalır; ikincisi yeni şifre olabilir.
  on conflict (hesap_id) do update set ozet = excluded.ozet, degisti_at = null where e.degisti_at is not null
$$;

create or replace function sunucu.davet_tut(p_jeton text) returns uuid
language plpgsql set search_path = ''
as $$
declare
  d sunucu.davet;
begin
  select * into d from sunucu.davet x where x.ozet = sunucu.davet_ozeti(p_jeton) for update;
  if not found or d.dogrulandi_at is null or sunucu.davet_durumu(d) <> 'gecerli'
    or d.islemde_at > now() - interval '1 minute'
    or (select durum from public.hesap where id = d.hesap_id) = 'pasif' then
    return null;
  end if;
  if d.tur in ('yenileme', 'yedek', 'cihaz') then
    perform sunucu.eski_sifreyi_tut(d.hesap_id);
  end if;
  update sunucu.davet x set islemde_at = now() where x.id = d.id;
  return d.hesap_id;
end $$;

create or replace function sunucu.davet_bitir(p_jeton text) returns void
language plpgsql set search_path = ''
as $$
declare
  d sunucu.davet;
  v_rol text;
begin
  select * into d from sunucu.davet x where x.ozet = sunucu.davet_ozeti(p_jeton) for update;
  if not found or d.islemde_at is null or sunucu.davet_durumu(d) <> 'gecerli' then
    raise exception 'Bağlantı geçerli değil' using errcode = '42501';
  end if;
  update public.hesap set durum = 'acik' where id = d.hesap_id and durum <> 'pasif'
  returning rol into v_rol;
  if not found then
    raise exception 'Bağlantı geçerli değil' using errcode = '42501';
  end if;
  perform gizli.oturumlari_kapat(d.hesap_id, date_trunc('second', now()));
  insert into public.islem_kaydi (yapan_id, tablo, islem, kayit_id, alanlar)
  values (d.ureten_id, 'davet', 'sifre_belirlendi', d.hesap_id::text, array[d.tur]);
  update sunucu.davet x set kullanildi_at = now() where x.id = d.id;
  update sunucu.davet x set kapandi_at = now()
  where x.hesap_id = d.hesap_id and x.kullanildi_at is null and x.kapandi_at is null;
  delete from sunucu.giris_istegi g where g.hesap_id = d.hesap_id;

  if d.tur = 'yedek' then
    -- Kod tek kullanımlıktır; arada yenilendiyse ya da silindiyse şifre de değişmez.
    delete from sunucu.yedek_kod y where y.hesap_id = d.hesap_id;
    if not found then
      raise exception 'Yedek kod geçerli değil' using errcode = '42501';
    end if;
  end if;
  if d.tur in ('ogrenci', 'veli') then
    -- Hesap baştan veriliyor: önceki sahibinden kod kalmasın.
    delete from sunucu.yedek_kod y where y.hesap_id = d.hesap_id;
    delete from sunucu.eski_sifre e where e.hesap_id = d.hesap_id;
  else
    delete from sunucu.eski_sifre e where e.degisti_at < now() - interval '30 days';
    update sunucu.eski_sifre e set degisti_at = now() where e.hesap_id = d.hesap_id and e.degisti_at is null;
  end if;

  if v_rol = 'veli' and d.tur in ('yenileme', 'cihaz') then
    insert into gizli.kisitli (hesap_id) values (d.hesap_id)
    on conflict (hesap_id) do update set an = now(), sayi = null, yanlis = 0;
    -- Aranmayı yeni şifreyi belirleyen kişi yeniden ister.
    update public.arama_istegi a set sonuclandi_at = now(), sonuc = 'yenilendi'
    where a.hesap_id = d.hesap_id and a.tur = 'dogrula' and a.sonuclandi_at is null;
  elsif v_rol = 'veli' then
    perform gizli.kisidi_kaldir(d.hesap_id, 'yenilendi');
  end if;
end $$;

create function sunucu.kendi_daveti(p_hesap uuid, p_tur text) returns text
language plpgsql set search_path = ''
as $$
declare
  v_jeton text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  update sunucu.davet set kapandi_at = now()
  where hesap_id = p_hesap and tur = p_tur and kullanildi_at is null and kapandi_at is null;
  insert into sunucu.davet (ozet, hesap_id, ureten_id, tur, bitis, dogrulandi_at)
  values (sunucu.davet_ozeti(v_jeton), p_hesap, p_hesap, p_tur, now() + interval '1 hour', now());
  return v_jeton;
end $$;

-- Sunucu önce şifreyi yeniden sorar. Kod yalnız burada, bir kez döner; öncekinin yerine geçer.
create function sunucu.yedek_kod_uret(p_hesap uuid) returns text
language plpgsql set search_path = ''
as $$
declare
  v_kod text := gizli.rasgele(12, 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789');
begin
  if not exists (select 1 from public.hesap h where h.id = p_hesap and h.durum = 'acik' and h.rol in ('ogrenci', 'veli'))
    or exists (select 1 from gizli.kisitli k where k.hesap_id = p_hesap) then
    raise exception 'Bu hesap yedek kod alamaz' using errcode = '42501';
  end if;
  insert into sunucu.yedek_kod (hesap_id, ozet) values (p_hesap, sunucu.davet_ozeti(p_hesap || v_kod))
  on conflict (hesap_id) do update set ozet = excluded.ozet;
  -- Eski kodla başlamış yenileme yarıda kalır.
  update sunucu.davet set kapandi_at = now()
  where hesap_id = p_hesap and tur = 'yedek' and kullanildi_at is null and kapandi_at is null;
  return v_kod;
end $$;

-- Dönen jetonla davet_tut ve davet_bitir çağrılır. Kod uymadıysa boş döner; ad kayıtlı olmasa da aynısı olur.
-- Sunucu önce giris_dene() ile sayar.
create function sunucu.yedek_kod_dogrula(p_kullanici_adi text, p_kod text) returns text
language plpgsql set search_path = ''
as $$
declare
  v_hesap uuid;
begin
  select y.hesap_id into v_hesap
  from sunucu.yedek_kod y
  join public.giris_bilgisi g on g.hesap_id = y.hesap_id
  join public.hesap h on h.id = y.hesap_id and h.durum = 'acik'
  where g.kullanici_adi = gizli.sade(p_kullanici_adi)
    and y.ozet = sunucu.davet_ozeti(y.hesap_id || regexp_replace(upper(p_kod), '[^A-Z0-9]', '', 'g'));
  if not found then
    return null;
  end if;
  return sunucu.kendi_daveti(v_hesap, 'yedek');
end $$;

create function gizli.yenileme_istendi(p_hesap uuid) returns timestamptz
language sql stable security definer set search_path = ''
as $$
  select min(x.an) from (
    select g.ilk_at as an from sunucu.giris_istegi g where g.hesap_id = p_hesap
    union all
    select d.bitis - interval '72 hours' from sunucu.davet d
    where d.hesap_id = p_hesap and d.tur = 'yenileme' and sunucu.davet_durumu(d) = 'gecerli'
  ) x
$$;

-- "Evet, ben istedim". Sunucu, oturumu ve cihazın "Yalnız ben" olduğunu doğrular; p_oturum_ani şifreyle girilen andır.
create function sunucu.cihazdan_yenile(p_hesap uuid, p_oturum_ani timestamptz) returns text
language plpgsql set search_path = ''
as $$
begin
  if gizli.yenileme_istendi(p_hesap) is null or not exists (
    select 1 from public.hesap h left join gizli.oturum o on o.hesap_id = h.id
    where h.id = p_hesap and h.durum = 'acik' and h.rol in ('ogrenci', 'veli')
      and p_oturum_ani >= coalesce(o.gecerli_at, '-infinity')
  ) then
    raise exception 'Bu cihazdan yenilenemez' using errcode = '42501';
  end if;
  return sunucu.kendi_daveti(p_hesap, 'cihaz');
end $$;

-- Ekranın üstündeki kutular buradan çıkar.
create function public.hesap_durumum()
returns table (kisitli boolean, arama_bekliyor boolean, sayi text, yenileme_istendi_at timestamptz, yedek_kod_var boolean)
language sql stable security definer set search_path = ''
as $$
  select k.hesap_id is not null,
    exists (select 1 from public.arama_istegi a where a.hesap_id = h.id and a.sonuclandi_at is null),
    k.sayi, gizli.yenileme_istendi(h.id),
    exists (select 1 from sunucu.yedek_kod y where y.hesap_id = h.id)
  from public.hesap h left join gizli.kisitli k on k.hesap_id = h.id
  where h.id = auth.uid() and gizli.rolum() in ('ogrenci', 'veli')
$$;

-- "Ben istemedim": bağlantı kapanır, yönetici haber alır.
create function public.yenilemeyi_istemedim() returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform gizli.yetki(gizli.rolum() in ('ogrenci', 'veli'));
  if gizli.yenileme_istendi(auth.uid()) is null then
    return;
  end if;
  update sunucu.davet set kapandi_at = now()
  where hesap_id = auth.uid() and tur in ('yenileme', 'cihaz') and kullanildi_at is null and kapandi_at is null;
  delete from sunucu.giris_istegi where hesap_id = auth.uid();
  insert into public.arama_istegi (hesap_id, tur) values (auth.uid(), 'istemedi') on conflict do nothing;
end $$;

-- "Beni arayın": yöneticiye düşer, ekranda okunacak sayı görünür.
create function public.beni_ara() returns text
language plpgsql security definer set search_path = ''
as $$
declare
  v_sayi text;
begin
  perform gizli.yetki(gizli.rolum() = 'veli');
  update gizli.kisitli set sayi = coalesce(sayi, gizli.rasgele(4, '0123456789')) where hesap_id = auth.uid()
  returning sayi into v_sayi;
  perform gizli.yetki(found);
  insert into public.arama_istegi (hesap_id, tur) values (auth.uid(), 'dogrula') on conflict do nothing;
  return v_sayi;
end $$;

-- ---------------------------------------------------------------- yöneticinin araması

-- Sayı uyarsa kısıt kalkar. 3 yanlışta sayı değişir, veli ekranında yenisini görür.
create function public.arama_dogrula(p_istek uuid, p_sayi text) returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  v_hesap uuid;
  k gizli.kisitli;
begin
  perform gizli.yetki(gizli.yonetici_mi());
  select a.hesap_id into v_hesap from public.arama_istegi a
  where a.id = p_istek and a.tur = 'dogrula' and a.sonuclandi_at is null;
  select * into k from gizli.kisitli x where x.hesap_id = v_hesap for update;
  if not found then
    raise exception 'Bu istek kapanmış';
  end if;
  if exists (select 1 from public.arama_istegi a
    where a.hesap_id = v_hesap and a.tur <> 'dogrula' and a.sonuclandi_at is null) then
    raise exception 'Önce velinin bildirimini sonuçlandır';
  end if;
  if not exists (select 1 from public.iletisim i where i.hesap_id = v_hesap and i.dogrulandi_at is not null) then
    raise exception 'Önce velinin numarasını doğrula';
  end if;
  if k.sayi is distinct from btrim(p_sayi) then
    update gizli.kisitli x set
      yanlis = case when x.yanlis >= 2 then 0 else x.yanlis + 1 end,
      sayi = case when x.yanlis >= 2 then gizli.rasgele(4, '0123456789') else x.sayi end
    where x.hesap_id = v_hesap;
    insert into public.islem_kaydi (yapan_id, tablo, islem, kayit_id) values (auth.uid(), 'arama_istegi', 'sayi_uymadi', p_istek::text);
    return false;
  end if;
  perform gizli.kisidi_kaldir(v_hesap, 'dogrulandi');
  return true;
end $$;

-- Aramada sorun çıkmadı. Kısıtı kaldırmaz; bunun için veli "Beni arayın"a basar.
create function public.arama_kapat(p_istek uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform gizli.yetki(gizli.yonetici_mi());
  update public.arama_istegi set sonuclandi_at = now(), sonuc = 'sorun_yok'
  where id = p_istek and sonuclandi_at is null;
end $$;

-- "Hesabı koru": içerideki herkes çıkar, hesap baştan verilir. Veliye yeni bağlantı ve yeni kurum kodu gerekir.
create function public.hesabi_koru(p_hesap uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform gizli.yetki(gizli.yonetici_mi() and exists (
    select 1 from public.hesap h where h.id = p_hesap and h.rol in ('ogrenci', 'veli')));
  update public.hesap set durum = 'bekliyor' where id = p_hesap and durum = 'acik';
  -- Bu saniyede açılmış oturum da kapansın diye bir sonraki saniye yazılır.
  perform gizli.oturumlari_kapat(p_hesap, date_trunc('second', now()) + interval '1 second');
  update sunucu.davet set kapandi_at = now()
  where hesap_id = p_hesap and kullanildi_at is null and kapandi_at is null;
  delete from sunucu.yedek_kod where hesap_id = p_hesap;
  delete from sunucu.eski_sifre where hesap_id = p_hesap;
  update public.arama_istegi set sonuclandi_at = now(), sonuc = 'korundu'
  where hesap_id = p_hesap and sonuclandi_at is null;
end $$;

-- ---------------------------------------------------------------- "Ben değiştirmedim"

-- Son 30 günde değişen şifrenin özeti. Sunucu, yanlış girilen şifreyi bununla karşılaştırır.
create function sunucu.eski_sifre_oku(p_kullanici_adi text) returns table (hesap_id uuid, ozet text, degisti_at timestamptz)
language sql stable set search_path = ''
as $$
  select e.hesap_id, e.ozet, e.degisti_at from sunucu.eski_sifre e
  join public.giris_bilgisi g on g.hesap_id = e.hesap_id
  join public.hesap h on h.id = e.hesap_id and h.durum = 'acik'
  where g.kullanici_adi = gizli.sade(p_kullanici_adi) and e.degisti_at > now() - interval '30 days'
$$;

-- Bildiren kişi eski şifreyi bilir. İçerideki dışarı atılmaz ama veli adına bir şey yapamaz;
-- yedek kodu da silinir, çünkü onu içerideki kişi almış olabilir. Şifreyi yönetici iptal eder.
create function sunucu.degistirmedim(p_hesap uuid) returns void
language plpgsql set search_path = ''
as $$
declare
  v_rol text := (select h.rol from public.hesap h where h.id = p_hesap and h.durum = 'acik');
begin
  if v_rol is null or v_rol not in ('ogrenci', 'veli') then
    return;
  end if;
  if v_rol = 'veli' then
    insert into gizli.kisitli (hesap_id) values (p_hesap) on conflict do nothing;
  end if;
  delete from sunucu.yedek_kod where hesap_id = p_hesap;
  update sunucu.davet set kapandi_at = now()
  where hesap_id = p_hesap and tur in ('yedek', 'cihaz') and kullanildi_at is null and kapandi_at is null;
  insert into public.arama_istegi (hesap_id, tur) values (p_hesap, 'degistirmedi') on conflict do nothing;
end $$;

-- Kullanılmış bağlantıyı açan kişi: "Ben belirlemedim".
create function sunucu.davet_ben_belirlemedim(p_jeton text) returns void
language plpgsql set search_path = ''
as $$
begin
  perform sunucu.degistirmedim(d.hesap_id) from sunucu.davet d
  where d.ozet = sunucu.davet_ozeti(p_jeton) and d.kullanildi_at > now() - interval '30 days';
end $$;

-- ---------------------------------------------------------------- izinler

alter table public.arama_istegi enable row level security;
grant select on public.arama_istegi to authenticated;
create policy oku on public.arama_istegi for select to authenticated using ((select gizli.yonetici_mi()));
create trigger kayit after insert or update or delete on public.arama_istegi
  for each row execute function gizli.kaydet();

drop policy yaz on public.iletisim;
create policy yaz on public.iletisim for all to authenticated
  using (gizli.numarasini_yazar(hesap_id)) with check (gizli.numarasini_yazar(hesap_id));
-- Doğrulama yalnız numara_dogrula() ile yazılır.
revoke insert on public.iletisim from authenticated;
grant insert (hesap_id, telefon) on public.iletisim to authenticated;

grant execute on function gizli.numarasini_yazar(uuid), gizli.kisitli_mi() to authenticated;
grant execute on function
  public.davet_uret(uuid), public.veli_kodu_ver(uuid), public.numara_dogrula(uuid, text),
  public.hesap_durumum(), public.yenilemeyi_istemedim(), public.beni_ara(),
  public.arama_dogrula(uuid, text), public.arama_kapat(uuid), public.hesabi_koru(uuid)
to authenticated;

grant all on public.arama_istegi, gizli.kisitli, sunucu.yedek_kod, sunucu.eski_sifre to service_role;
grant execute on all functions in schema public, gizli, sunucu to service_role;
