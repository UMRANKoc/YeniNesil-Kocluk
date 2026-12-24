-- Koç, öğrencinin adına giremez. Elif Naz'ın koçu Deniz, velisi Sevgi (numarası doğrulanmış). Kerem'in velisi Nur (doğrulanmamış).

create table test.j (ad text primary key, deger text);
create function test.yaz(p text, d text) returns text language sql security definer as $$
  insert into test.j values (p, d) on conflict (ad) do update set deger = excluded.deger; select 'yazıldı' $$;
create function test.al(p text) returns text language sql stable security definer as $$ select deger from test.j where ad = p $$;
create function test.dogrula(p text, y text) returns text language sql as $$ select sonuc from sunucu.davet_dogrula(test.al(p), y) $$;
grant execute on all functions in schema test to anon, authenticated;
update auth.users set encrypted_password = 'ozet-1' where id in (test.k('elif'), test.k('kerem'));

-- Saldırı: koç bağlantıyı üretip kendisi açar.
select test.ol('deniz');
select test.olur('koç öğrenciye yenileme bağlantısı üretir', $$select test.yaz('elif', jeton) from public.davet_uret(test.k('elif')) where tur = 'yenileme'$$);
select test.yetkisiz('koç öğrenci kodunu alamaz', $$select public.ogrenci_kodu_ver(test.k('elif'), 'yuz_yuze')$$);
select test.satir('koç kod bekleyenleri görmez', 'select 1 from public.kod_bekleyenler()', 0);
select test.sahne();
select test.deger('koç kullanıcı adını yazsa da geçemez', $$select test.dogrula('elif', 'elif.n27')$$, 'kod_bekliyor');
select test.deger('adını soyadını yazsa da geçemez', $$select test.dogrula('elif', 'Elif Naz Nalbant')$$, 'kod_bekliyor');
select test.deger('doğrulanmadan şifre belirlenemez', $$select sunucu.davet_tut(test.al('elif'))::text$$, null);
select test.deger('eski şifre değişmez', $$select encrypted_password from auth.users where id = test.k('elif')$$, 'ozet-1');
select test.ol('elif');
select test.yetkisiz('öğrenci kendine kod veremez', $$select public.ogrenci_kodu_ver(test.k('elif'), 'yuz_yuze')$$);
select test.satir('öğrenci kod bekleyenleri görmez', 'select 1 from public.kod_bekleyenler()', 0);
select test.ol('sevgi');
select test.yetkisiz('veli kod veremez', $$select public.ogrenci_kodu_ver(test.k('elif'), 'yuz_yuze')$$);
select test.ol('anon');
select test.yetkisiz('ziyaretçi kod veremez', $$select public.ogrenci_kodu_ver(test.k('elif'), 'yuz_yuze')$$);
select test.yetkisiz('ziyaretçi bekleyenleri soramaz', 'select 1 from public.kod_bekleyenler()');
select test.ol('yonetici', 'aal1');
select test.yetkisiz('ikinci adımı geçmeyen yönetici kod veremez', $$select public.ogrenci_kodu_ver(test.k('elif'), 'yuz_yuze')$$);

-- Kurum kodu
select test.ol('yonetici');
select test.deger('yönetici kim kod bekliyor görür', $$select string_agg(rol || ilk_giris, ',') from public.kod_bekleyenler() where hesap_id = test.k('elif')$$, 'ogrencifalse');
select test.ret('nasıl verdiğini yazmadan kod çıkmaz', $$select public.ogrenci_kodu_ver(test.k('elif'), null)$$);
select test.ret('bağlantısı olmayana kod verilmez', $$select public.ogrenci_kodu_ver(test.k('kerem'), 'yuz_yuze')$$);
select test.ret('veliye bu yolla kod verilmez', $$select public.ogrenci_kodu_ver(test.k('sevgi'), 'yuz_yuze')$$);
select test.olur('doğrulanmış veli numarasından verilir', $$select test.yaz('elif-kod', public.ogrenci_kodu_ver(test.k('elif'), 'veli_telefonu'))$$);
select test.satir('nasıl verdiği kayda geçer', $$select 1 from public.islem_kaydi where islem = 'ogrenci_kodu' and ogrenci_id = test.k('elif') and alanlar = '{veli_telefonu}'$$, 1);
select test.satir('kodun kendisi kayda geçmez', $$select 1 from public.islem_kaydi i where i.islem = 'ogrenci_kodu' and i.alanlar::text like '%' || test.al('elif-kod') || '%'$$, 0);
select test.satir('kodu verilen listeden düşer', $$select 1 from public.kod_bekleyenler() where hesap_id = test.k('elif')$$, 0);
select test.ol('deniz');
select test.yaz('kerem', jeton) from public.davet_uret(test.k('kerem'));
select test.ol('yonetici');
select test.ret('numarası doğrulanmamış veliden kod verilmez', $$select public.ogrenci_kodu_ver(test.k('kerem'), 'veli_telefonu')$$);
select test.yaz('kerem-kod', public.ogrenci_kodu_ver(test.k('kerem'), 'yuz_yuze'));
select test.sahne();
select test.deger('kod başkasının bağlantısında işlemez', $$select test.dogrula('elif', test.al('kerem-kod'))$$, case when test.al('kerem-kod') = test.al('elif-kod') then 'tamam' else 'uymadi' end);

-- Koç bağlantıyı yenilerse eldeki kod düşer.
select test.ol('deniz');
select test.yaz('eski', test.al('elif'));
select test.yaz('elif', jeton) from public.davet_uret(test.k('elif'));
select test.sahne();
select test.deger('eski bağlantı kapanır', $$select test.dogrula('eski', test.al('elif-kod'))$$, 'kapandi');
select test.deger('eski kod yeni bağlantıda işlemez', $$select test.dogrula('elif', test.al('elif-kod'))$$, 'kod_bekliyor');

-- Doğru yol
select test.ol('yonetici');
select test.yaz('elif-kod', public.ogrenci_kodu_ver(test.k('elif'), 'yuz_yuze'));
select test.sahne();
select test.deger('kod kullanıcı adını da söyler', $$select sonuc || ' ' || kullanici_adi from sunucu.davet_dogrula(test.al('elif'), ' ' || test.al('elif-kod') || ' ')$$, 'tamam elif.n27');
select test.ol('yonetici');
select test.yaz('elif-kod2', public.ogrenci_kodu_ver(test.k('elif'), 'yuz_yuze'));
select test.sahne();
select test.deger('kod yenilenince önceki doğrulama düşer', $$select sunucu.davet_tut(test.al('elif'))::text$$, null);
select test.deger('yeni kod işler', $$select test.dogrula('elif', test.al('elif-kod2'))$$, 'tamam');
select test.deger('şifre belirlenir', $$select (sunucu.davet_tut(test.al('elif')) = test.k('elif'))::text$$, 'true');
select test.olur('bağlantı biter', $$select sunucu.davet_bitir(test.al('elif'))$$);

-- Koçtan geçmeyen yollar kod istemez.
select test.deger('yedek kod kurum kodu istemez', $$select (sunucu.davet_tut(sunucu.yedek_kod_dogrula('elif.n27', sunucu.yedek_kod_uret(test.k('elif')))) = test.k('elif'))::text$$, 'true');
-- Koçun ve velinin yenilemesi eskisi gibi.
select test.ol('yonetici');
select test.yaz('deniz', jeton) from public.davet_uret(test.k('deniz'));
select test.sahne();
select test.deger('koçun yenilemesi kullanıcı adıyla doğrulanır', $$select test.dogrula('deniz', 'deniz.koc')$$, 'tamam');
