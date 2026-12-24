-- Giriş işlevinin (supabase/functions/giris) ve veli ekranının eksik okumaları.

drop function sunucu.davet_oku(text);
-- Ad veya kullanıcı adı dönmez. rol, ekranın "sen" mi "siz" mi diyeceğini belirler.
create function sunucu.davet_oku(p_jeton text) returns table (tur text, durum text, rol text)
language sql stable set search_path = ''
as $$
  select d.tur, sunucu.davet_durumu(d), h.rol
  from sunucu.davet d join public.hesap h on h.id = d.hesap_id
  where d.ozet = sunucu.davet_ozeti(p_jeton)
$$;

-- Şifresi ya da bağlantısı doğrulanmış kişinin kimliği. Önce doğrulanır, sonra çağrılır.
create function sunucu.kimlik(p_hesap uuid)
returns table (kullanici_adi text, rol text, durum text, ad text, cocuklar text[])
language sql stable set search_path = ''
as $$
  select g.kullanici_adi, h.rol, h.durum, h.ad,
    (select array_agg(c.ad order by c.ad, c.id) from public.veli_ogrenci vo join public.hesap c on c.id = vo.ogrenci_id
      where vo.veli_id = h.id and vo.koptu_at is null)
  from public.hesap h join public.giris_bilgisi g on g.hesap_id = h.id
  where h.id = p_hesap
$$;

create function sunucu.davet_hesabi(p_jeton text) returns uuid
language sql stable set search_path = ''
as $$ select d.hesap_id from sunucu.davet d where d.ozet = sunucu.davet_ozeti(p_jeton) and d.dogrulandi_at is not null $$;

-- Yayındaki son açık onay metni. Taslak dönmez.
create function sunucu.son_metin(p_tur text) returns uuid
language sql stable set search_path = ''
as $$ select id from public.metin where tur = p_tur and yayin_at <= now() order by surum desc limit 1 $$;

-- Açık kalan oturum neden kapandı? Oturum açıldıktan sonra şifre değişmediyse boş döner.
create function sunucu.sifre_degisti_mi(p_hesap uuid, p_oturum_ani timestamptz)
returns table (an timestamptz, yol text)
language sql stable set search_path = ''
as $$
  select d.kullanildi_at, d.tur from sunucu.davet d
  join public.hesap h on h.id = d.hesap_id and h.durum = 'acik'
  where d.hesap_id = p_hesap and d.kullanildi_at > p_oturum_ani and d.kullanildi_at > now() - interval '30 days'
  order by d.kullanildi_at desc limit 1
$$;

drop function public.hesap_durumum();
-- bildirdi: "Ben değiştirmedim" dedi, kurum arayacak. acildi_at: kurum son 30 günde kısıtı kaldırdı.
create function public.hesap_durumum()
returns table (
  kisitli boolean, arama_bekliyor boolean, sayi text, yenileme_istendi_at timestamptz, yedek_kod_var boolean,
  bildirdi boolean, acildi_at timestamptz
)
language sql stable security definer set search_path = ''
as $$
  select k.hesap_id is not null,
    exists (select 1 from public.arama_istegi a where a.hesap_id = h.id and a.sonuclandi_at is null),
    k.sayi, gizli.yenileme_istendi(h.id),
    exists (select 1 from sunucu.yedek_kod y where y.hesap_id = h.id),
    exists (select 1 from public.arama_istegi a where a.hesap_id = h.id and a.tur = 'degistirmedi' and a.sonuclandi_at is null),
    case when k.hesap_id is null then (select max(a.sonuclandi_at) from public.arama_istegi a
      where a.hesap_id = h.id and a.sonuc = 'dogrulandi' and a.sonuclandi_at > now() - interval '30 days') end
  from public.hesap h left join gizli.kisitli k on k.hesap_id = h.id
  where h.id = auth.uid() and gizli.rolum() in ('ogrenci', 'veli')
$$;

grant execute on function public.hesap_durumum() to authenticated;
grant execute on all functions in schema public, sunucu to service_role;
