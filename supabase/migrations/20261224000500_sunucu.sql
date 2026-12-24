-- Hesap açma, davet bağlantısı, giriş beklemesi. Yalnız sunucu anahtarı çağırır.
-- Bağlantının kendisi saklanmaz, yalnız özeti saklanır.

create table sunucu.davet (
  id uuid primary key default gen_random_uuid(),
  ozet bytea not null unique,
  hesap_id uuid not null references public.hesap (id) on delete cascade,
  -- Bağlantı, onu üreten kişi bu hesabı yönetmeyi bırakınca kendiliğinden geçersizdir.
  ureten_id uuid not null references public.hesap (id) on delete cascade,
  tur text not null check (tur in ('ogrenci', 'veli', 'yenileme')),
  kod_ozeti bytea,
  bitis timestamptz not null default now() + interval '72 hours',
  yanlis int not null default 0,
  dogrulandi_at timestamptz,
  islemde_at timestamptz,
  kullanildi_at timestamptz,
  kapandi_at timestamptz
);
create index on sunucu.davet (hesap_id);

create table sunucu.giris_istegi (
  hesap_id uuid primary key references public.hesap (id) on delete cascade,
  ilk_at timestamptz not null default now(),
  sayi int not null default 1
);

-- anahtar: kullanıcı adı ve cihazın özeti. Ad kayıtlı olmasa da aynı bekleme işler.
create table sunucu.giris_denemesi (
  anahtar text primary key,
  yanlis int not null,
  son_at timestamptz not null,
  bekle_bitis timestamptz
);

create function gizli.sade(p text) returns text
language sql immutable set search_path = ''
as $$
  select btrim(regexp_replace(lower(translate(p, 'ÇĞIİÖŞÜÂÎÛçğıöşüâîû', 'cgiiosuaiucgiosuaiu')), '\s+', ' ', 'g'))
$$;

create function sunucu.davet_ozeti(p_jeton text) returns bytea
language sql immutable set search_path = ''
as $$ select sha256(convert_to(p_jeton, 'UTF8')) $$;

-- Giriş hesabı (auth.users) önce sunucuda, tahmin edilemeyen teknik adresle açılır.
-- p_yapan, sunucunun oturumundan doğruladığı koç veya yöneticidir.
create function sunucu.hesap_ac(
  p_yapan uuid, p_id uuid, p_rol text, p_ad text, p_soyad text, p_ogrenci jsonb default '{}'
) returns text
language plpgsql set search_path = ''
as $$
declare
  v_rol text := (select rol from public.hesap where id = p_yapan and durum = 'acik');
  v_kok text;
  v_ad text;
  v_no int := 1;
  v_ogrenci uuid;
begin
  if v_rol is null or v_rol not in ('koc', 'yonetici')
    or (v_rol = 'koc' and p_rol not in ('ogrenci', 'veli')) then
    raise exception 'Bu hesabı açma yetkisi yok' using errcode = '42501';
  end if;
  if v_rol = 'koc' and (p_ogrenci ->> 'veli_onayi_gerekli')::boolean is false then
    raise exception 'Veli onayını yalnız yönetici kaldırabilir' using errcode = '42501';
  end if;

  v_kok := regexp_replace(split_part(gizli.sade(p_ad), ' ', 1), '[^a-z0-9]', '', 'g') || '.' || case p_rol
    when 'ogrenci' then left(regexp_replace(gizli.sade(p_soyad), '[^a-z0-9]', '', 'g'), 1)
      || right(p_ogrenci ->> 'sinav_yili', 2)
    when 'veli' then 'v' || to_char(gizli.bugun(), 'YY')
    when 'koc' then 'koc'
    else 'yonetici' end;
  perform pg_advisory_xact_lock(hashtext('kullanici_adi'));
  v_ad := v_kok;
  while exists (select 1 from public.giris_bilgisi where kullanici_adi = v_ad) loop
    v_no := v_no + 1;
    v_ad := v_kok || '-' || v_no;
  end loop;

  insert into public.hesap (id, rol, ad, soyad) values (p_id, p_rol, btrim(p_ad), btrim(p_soyad));
  insert into public.giris_bilgisi (hesap_id, kullanici_adi) values (p_id, v_ad);

  if p_rol = 'ogrenci' then
    insert into public.ogrenci (id, koc_id, veli_onayi_gerekli, sinav, sinav_yili, sinif, sube, alan, program, hedef)
    values (
      p_id,
      case when v_rol = 'koc' then p_yapan else (p_ogrenci ->> 'koc_id')::uuid end,
      coalesce((p_ogrenci ->> 'veli_onayi_gerekli')::boolean, true),
      p_ogrenci ->> 'sinav', (p_ogrenci ->> 'sinav_yili')::int, p_ogrenci ->> 'sinif',
      p_ogrenci ->> 'sube', p_ogrenci ->> 'alan', p_ogrenci ->> 'program', p_ogrenci ->> 'hedef'
    );
  elsif p_rol = 'veli' then
    v_ogrenci := (p_ogrenci ->> 'ogrenci_id')::uuid;
    if v_rol = 'koc' and not exists (select 1 from public.ogrenci where id = v_ogrenci and koc_id = p_yapan) then
      raise exception 'Bu öğrenci size bağlı değil' using errcode = '42501';
    end if;
    insert into public.veli_ogrenci (veli_id, ogrenci_id) values (p_id, v_ogrenci);
  end if;

  insert into public.islem_kaydi (yapan_id, tablo, islem, kayit_id, ogrenci_id)
  values (p_yapan, 'hesap', case when (p_ogrenci ->> 'veli_onayi_gerekli')::boolean is false then 'veli_onaysiz_ac' else 'insert' end,
    p_id::text, case when p_rol = 'ogrenci' then p_id else v_ogrenci end);
  return v_ad;
end $$;

-- Şifre kontrolü için teknik adres. Ad yoksa veya hesap kapalıysa boş döner;
-- sunucu yine de sahte bir deneme yapıp aynı yanıtı verir.
create function sunucu.teknik_adres(p_kullanici_adi text) returns text
language sql stable security definer set search_path = ''
as $$
  select u.email::text from public.giris_bilgisi g
  join public.hesap h on h.id = g.hesap_id and h.durum <> 'pasif'
  join auth.users u on u.id = h.id
  where g.kullanici_adi = gizli.sade(p_kullanici_adi)
$$;

-- p_kim bu hesabı yönetebilir mi? Oturuma bakmaz; davet, üretenin yetkisi sürdükçe geçerlidir.
create function gizli.yonetebilir(p_kim uuid, p_hesap uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select p_kim <> p_hesap and exists (
    select 1 from public.hesap k where k.id = p_kim and k.durum = 'acik' and (
      k.rol = 'yonetici'
      or (k.rol = 'koc' and (
        exists (select 1 from public.ogrenci o where o.id = p_hesap and o.koc_id = p_kim)
        -- Velinin bağlı olduğu bütün çocuklar bu koçunsa.
        or (
          exists (select 1 from public.veli_ogrenci vo join public.ogrenci o on o.id = vo.ogrenci_id
            where vo.veli_id = p_hesap and o.koc_id = p_kim)
          and not exists (select 1 from public.veli_ogrenci vo join public.ogrenci o on o.id = vo.ogrenci_id
            where vo.veli_id = p_hesap and vo.koptu_at is null and o.koc_id <> p_kim)
        )
      ))
    )
  )
$$;

create function sunucu.davet_durumu(d sunucu.davet) returns text
language sql stable set search_path = ''
as $$
  select case
    when d.kullanildi_at is not null then 'kullanilmis'
    when d.kapandi_at is not null or not gizli.yonetebilir(d.ureten_id, d.hesap_id) then 'kapali'
    when d.bitis <= now() then 'dolmus'
    else 'gecerli' end
$$;

-- Ad veya kullanıcı adı dönmez.
create function sunucu.davet_oku(p_jeton text) returns table (tur text, durum text)
language sql stable set search_path = ''
as $$
  select d.tur, sunucu.davet_durumu(d) from sunucu.davet d where d.ozet = sunucu.davet_ozeti(p_jeton)
$$;

-- Öğrenci adını, veli kodu, şifresini yenileyen kullanıcı adını yazar.
create function sunucu.davet_dogrula(p_jeton text, p_yazilan text)
returns table (sonuc text, kullanici_adi text, ad text)
language plpgsql set search_path = ''
as $$
declare
  d sunucu.davet;
  h public.hesap;
  v_ad text;
  v_uydu boolean;
begin
  select * into d from sunucu.davet x where x.ozet = sunucu.davet_ozeti(p_jeton) for update;
  if not found or sunucu.davet_durumu(d) <> 'gecerli' then
    return query select 'kapandi', null::text, null::text;
    return;
  end if;
  select * into h from public.hesap x where x.id = d.hesap_id;
  select g.kullanici_adi into v_ad from public.giris_bilgisi g where g.hesap_id = h.id;
  v_uydu := case d.tur
    when 'ogrenci' then gizli.sade(p_yazilan) = gizli.sade(h.ad || ' ' || h.soyad)
    when 'veli' then sunucu.davet_ozeti(p_jeton || btrim(p_yazilan)) = d.kod_ozeti
    else gizli.sade(p_yazilan) = v_ad end;
  if coalesce(v_uydu, false) then
    update sunucu.davet x set dogrulandi_at = now() where x.id = d.id;
    return query select 'tamam', v_ad, h.ad;
  elsif d.yanlis + 1 >= (case d.tur when 'veli' then 5 else 3 end) then
    update sunucu.davet x set yanlis = x.yanlis + 1, kapandi_at = now() where x.id = d.id;
    return query select 'kapandi', null::text, null::text;
  else
    update sunucu.davet x set yanlis = x.yanlis + 1 where x.id = d.id;
    return query select 'uymadi', null::text, null::text;
  end if;
end $$;

-- "Bu bağlantı bana ait değil"
create function sunucu.davet_kapat(p_jeton text) returns void
language sql set search_path = ''
as $$
  update sunucu.davet set kapandi_at = now()
  where ozet = sunucu.davet_ozeti(p_jeton) and kullanildi_at is null and kapandi_at is null
$$;

create function sunucu.veli_onayla(p_jeton text, p_metin uuid) returns void
language plpgsql set search_path = ''
as $$
declare
  d sunucu.davet;
begin
  select * into d from sunucu.davet x where x.ozet = sunucu.davet_ozeti(p_jeton) for update;
  if not found or d.tur <> 'veli' or d.dogrulandi_at is null or sunucu.davet_durumu(d) <> 'gecerli' then
    raise exception 'Bağlantı geçerli değil' using errcode = '42501';
  end if;
  insert into public.riza (ogrenci_id, veren_id, metin_id, tur)
  select vo.ogrenci_id, d.hesap_id, m.id, m.tur
  from public.veli_ogrenci vo
  join public.ogrenci o on o.id = vo.ogrenci_id and o.veli_onayi_gerekli
  cross join public.metin m
  where vo.veli_id = d.hesap_id and vo.koptu_at is null and m.id = p_metin and m.yayin_at <= now()
  on conflict (ogrenci_id, tur) where geri_alindi_at is null do nothing;
end $$;

-- Şifre iki adımda belirlenir: önce bağlantı tutulur, sunucu şifreyi yazar, sonra bitirilir.
-- Sunucu yarıda kalırsa bağlantı 1 dakika sonra yeniden kullanılabilir.
create function sunucu.davet_tut(p_jeton text) returns uuid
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
  update sunucu.davet x set islemde_at = now() where x.id = d.id;
  return d.hesap_id;
end $$;

-- Bağlantı burada kullanılmış sayılır; önceki bütün oturumlar geçersiz olur.
-- Hata verirse (arada kapatılmışsa) sunucu yazdığı şifreyi rastgele bir şifreyle değiştirmelidir.
create function sunucu.davet_bitir(p_jeton text) returns void
language plpgsql set search_path = ''
as $$
declare
  d sunucu.davet;
begin
  select * into d from sunucu.davet x where x.ozet = sunucu.davet_ozeti(p_jeton) for update;
  if not found or d.islemde_at is null or sunucu.davet_durumu(d) <> 'gecerli' then
    raise exception 'Bağlantı geçerli değil' using errcode = '42501';
  end if;
  update public.hesap set durum = 'acik' where id = d.hesap_id and durum <> 'pasif';
  if not found then
    raise exception 'Bağlantı geçerli değil' using errcode = '42501';
  end if;
  perform gizli.oturumlari_kapat(d.hesap_id, date_trunc('second', now()));
  insert into public.islem_kaydi (yapan_id, tablo, islem, kayit_id)
  values (d.ureten_id, 'davet', 'sifre_belirlendi', d.hesap_id::text);
  update sunucu.davet x set kullanildi_at = now() where x.id = d.id;
end $$;

-- Ad kayıtlı olmasa da sessizce biter. Aynı kişinin istekleri tek satırda birleşir.
create function sunucu.giris_istegi_yaz(p_kullanici_adi text) returns void
language sql set search_path = ''
as $$
  insert into sunucu.giris_istegi (hesap_id)
  select g.hesap_id from public.giris_bilgisi g
  join public.hesap h on h.id = g.hesap_id and h.durum <> 'pasif'
  where g.kullanici_adi = gizli.sade(p_kullanici_adi)
  on conflict (hesap_id) do update set sayi = sunucu.giris_istegi.sayi + 1
$$;

-- Şifre denenmeden önce çağrılır ve denemeyi baştan sayar; aynı anda gelen istekler sınırı aşamaz.
-- izin false ise şifreye bakılmaz. Doğru şifreden sonra giris_dogru() sayacı siler.
-- 5. denemeyle 1, sonrakilerde 5, 15 ve en çok 30 dakika bekleme başlar. 24 saatte sıfırlanır.
-- Sunucu iki anahtarla çağırır: ad + cihaz (sınır 5) ve yalnız ad (sınır 50; cihaz değiştirerek deneyene karşı).
create function sunucu.giris_dene(p_anahtar text, p_sinir int default 5)
returns table (izin boolean, bekle_bitis timestamptz)
language plpgsql set search_path = ''
as $$
declare
  g sunucu.giris_denemesi;
begin
  insert into sunucu.giris_denemesi (anahtar, yanlis, son_at) values (p_anahtar, 0, now()) on conflict do nothing;
  select * into g from sunucu.giris_denemesi x where x.anahtar = p_anahtar for update;
  if g.bekle_bitis > clock_timestamp() then
    return query select false, g.bekle_bitis;
    return;
  end if;
  g.yanlis := case when g.son_at < now() - interval '24 hours' then 1 else g.yanlis + 1 end;
  g.bekle_bitis := case when g.yanlis >= p_sinir then
    clock_timestamp() + make_interval(mins => (array[1, 5, 15, 30])[least(g.yanlis - p_sinir + 1, 4)]) end;
  update sunucu.giris_denemesi x set yanlis = g.yanlis, son_at = now(), bekle_bitis = g.bekle_bitis
  where x.anahtar = p_anahtar;
  return query select true, g.bekle_bitis;
end $$;

create function sunucu.giris_dogru(p_anahtar text) returns void
language sql set search_path = ''
as $$ delete from sunucu.giris_denemesi where anahtar = p_anahtar $$;

-- Saklama süresi dolan hesaplar: sınav yılı bittikten 6 ay sonra. Yalnız listeler, silmez.
-- Silme, giriş hesabı silinerek yapılır; bağlı bütün kayıtlar onunla gider.
create function sunucu.silinecekler() returns table (hesap_id uuid, rol text)
language sql stable set search_path = ''
as $$
  with giden as (
    select o.id from public.ogrenci o where make_date(o.sinav_yili + 1, 7, 1) <= gizli.bugun()
  )
  select id, 'ogrenci' from giden
  union all
  select h.id, 'veli' from public.hesap h
  where h.rol = 'veli' and not exists (
    select 1 from public.veli_ogrenci vo where vo.veli_id = h.id and vo.koptu_at is null and vo.ogrenci_id not in (select id from giden)
  )
$$;
