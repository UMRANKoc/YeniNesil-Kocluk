-- Öğrencinin giriş kodu. Koç bağlantıyı gönderir, kodu kurum verir: ikisi tek kişide buluşmaz.
--
-- Önceden koç, öğrencinin bağlantısını kendisi açıp adını yazarak onun adına girebiliyordu.
-- Artık öğrenciye giden her bağlantı (ilk giriş ve şifre yenileme) 6 haneli kurum kodu ister.
-- Yedek kod ve açık kalan telefon koçtan geçmez, onlarda kod aranmaz.

-- Kod isteyen bağlantı: velinin ilki, öğrencinin hepsi.
create function sunucu.kod_ister(d sunucu.davet) returns boolean
language sql stable set search_path = ''
as $$
  select d.tur in ('ogrenci', 'veli')
    or (d.tur = 'yenileme' and exists (select 1 from public.hesap h where h.id = d.hesap_id and h.rol = 'ogrenci'))
$$;

-- Kodu yönetici öğrencinin kendisine söyler: yüz yüze, görüntülü görüşmede ya da doğrulanmış veli numarasından.
-- Kod yalnız son bağlantıda işler; koç yeni bağlantı üretirse yeni kod gerekir.
create function public.ogrenci_kodu_ver(p_ogrenci uuid, p_nasil text) returns text
language plpgsql security definer set search_path = ''
as $$
declare
  v_davet uuid;
  v_kod text := gizli.rasgele(6, '0123456789');
begin
  perform gizli.yetki(gizli.yonetici_mi());
  if p_nasil is null or p_nasil not in ('yuz_yuze', 'veli_telefonu') then
    raise exception 'Kodun nasıl verileceğini seç';
  end if;
  if p_nasil = 'veli_telefonu' and not exists (
    select 1 from public.veli_ogrenci vo join public.iletisim i on i.hesap_id = vo.veli_id
    where vo.ogrenci_id = p_ogrenci and vo.koptu_at is null and i.dogrulandi_at is not null
  ) then
    raise exception 'Önce velinin numarasını doğrula';
  end if;
  select d.id into v_davet from sunucu.davet d
  where d.hesap_id = p_ogrenci and d.tur in ('ogrenci', 'yenileme') and sunucu.kod_ister(d)
    and sunucu.davet_durumu(d) = 'gecerli' for update;
  if not found then
    raise exception 'Önce öğrenciye bağlantı gönderilmeli';
  end if;
  update sunucu.davet set kod_ozeti = sunucu.davet_ozeti(v_davet || v_kod), yanlis = 0, dogrulandi_at = null
  where id = v_davet;
  insert into public.islem_kaydi (yapan_id, tablo, islem, kayit_id, ogrenci_id, alanlar)
  values (auth.uid(), 'davet', 'ogrenci_kodu', p_ogrenci::text, p_ogrenci, array[p_nasil]);
  return v_kod;
end $$;

-- Yönetim panelinin "kod bekliyor" satırları. Koç görmez, yalnız "kurum kodu verecek" bilir.
create function public.kod_bekleyenler()
returns table (hesap_id uuid, rol text, ilk_giris boolean, bitis timestamptz)
language sql stable security definer set search_path = ''
as $$
  select d.hesap_id, h.rol, d.tur <> 'yenileme', d.bitis
  from sunucu.davet d join public.hesap h on h.id = d.hesap_id
  where gizli.yonetici_mi() and d.kod_ozeti is null and sunucu.kod_ister(d) and sunucu.davet_durumu(d) = 'gecerli'
  order by d.bitis
$$;

create or replace function sunucu.davet_dogrula(p_jeton text, p_yazilan text)
returns table (sonuc text, kullanici_adi text, ad text, kalan int)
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
    return query select 'kapandi', null::text, null::text, 0;
    return;
  end if;
  -- Kurum kodu henüz vermedi; deneme hakkı harcanmaz.
  if sunucu.kod_ister(d) and d.kod_ozeti is null then
    return query select 'kod_bekliyor', null::text, null::text, null::int;
    return;
  end if;
  select * into h from public.hesap x where x.id = d.hesap_id;
  select g.kullanici_adi into v_ad from public.giris_bilgisi g where g.hesap_id = h.id;
  v_uydu := case when sunucu.kod_ister(d) then sunucu.davet_ozeti(d.id || btrim(p_yazilan)) = d.kod_ozeti
    else gizli.sade(p_yazilan) = v_ad end;
  if coalesce(v_uydu, false) then
    update sunucu.davet x set dogrulandi_at = now() where x.id = d.id;
    return query select 'tamam', v_ad, h.ad, null::int;
  elsif d.yanlis + 1 >= 5 then
    update sunucu.davet x set yanlis = x.yanlis + 1, kapandi_at = now() where x.id = d.id;
    return query select 'kapandi', null::text, null::text, 0;
  else
    update sunucu.davet x set yanlis = x.yanlis + 1 where x.id = d.id;
    return query select 'uymadi', null::text, null::text, 4 - d.yanlis;
  end if;
end $$;

grant execute on function public.ogrenci_kodu_ver(uuid, text), public.kod_bekleyenler() to authenticated;
grant execute on all functions in schema public, sunucu to service_role;
