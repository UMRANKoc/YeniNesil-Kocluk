-- Yönetim paneli: kod sorma, geri alma, hesap kapatma, paket ve fiyat, bilgi isteği, konu onayı, sınav kuralı.

-- Son girilen kod p_once saniye önce yazılmış gibi.
create function test.kodlu(p_once int default 0) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', (current_setting('request.jwt.claims')::jsonb || jsonb_build_object('amr', (current_setting('request.jwt.claims')::jsonb -> 'amr')
    || jsonb_build_array(jsonb_build_object('method', 'totp', 'timestamp', extract(epoch from now())::bigint - p_once))))::text, false);
end $$;
create function test.yap(p jsonb) returns jsonb language sql as $$ select public.yonetim_yap(p) $$;
create function test.is(p_tur text, p_ek jsonb default '{}') returns jsonb language sql as $$ select public.yonetim_yap(jsonb_build_object('tur', p_tur) || p_ek) $$;
create function test.kisi_is(p_tur text, p_kisi text, p_ek jsonb default '{}') returns jsonb language sql as $$ select test.is(p_tur, jsonb_build_object('id', test.k(p_kisi)) || p_ek) $$;
create function test.gor(p_kisi text) returns jsonb language sql stable as $$ select x from jsonb_array_elements(public.yonetim_oku() -> 'hesaplar') x where x ->> 'id' = test.k(p_kisi)::text $$;
create function test.pk(p text) returns uuid language sql stable security definer as $$ select id from public.paket where ad = p $$;
create function test.pgor(p text) returns jsonb language sql stable as $$ select x from jsonb_array_elements(public.yonetim_oku() -> 'paketler') x where x ->> 'ad' = p $$;
create function test.durum(p text) returns text language sql stable security definer as $$ select durum from public.hesap where id = test.k(p) $$;
create function test.alan(p_ek jsonb default '{}') returns jsonb language sql as $$ select '{"ad": "Yeni paket", "fiyat": 5000, "ay": 2, "gorusme": 8, "icerik": "Program\n\nDeneme", "iade": "Örnek", "gor": "herkes"}'::jsonb || p_ek $$;
create function test.ziyaretci(p_link text default null) returns jsonb language sql stable security definer as $$ select sunucu.paketleri_gor(p_link) $$;
create function test.konu(p text) returns uuid language sql stable security definer as $$ select id from public.konu where ad = p order by id limit 1 $$;
create function test.link(p text) returns text language sql stable security definer as $$ select link::text from gizli.unite_gonderi where konu_id = test.konu(p) $$;
create function test.gonder(p_link text, p jsonb) returns boolean language sql security definer as $$ select sunucu.onay_gonder(p_link, p) $$;
create function test.kural(p text) returns jsonb language sql stable as $$ select x from jsonb_array_elements(public.yonetim_oku() -> 'kurallar') x where x ->> 'ad' = p $$;
create function test.sayi(p_oran int, p_soru int) returns jsonb language sql stable as $$ select jsonb_build_object('oran', p_oran, 'sure', '[]'::jsonb, 'soru', (select jsonb_agg(p_soru) from jsonb_array_elements(test.kural('LGS 2027') -> 'surumler' -> 0 -> 'dersler')), 'katsayi', '[]'::jsonb) $$;
grant execute on all functions in schema test to anon, authenticated;

-- 1. Yetki ve okuma
select test.ol('deniz');
select test.yetkisiz('koç paneli okuyamaz', 'select public.yonetim_oku()');
select test.ol('yonetici', 'aal1');
select test.yetkisiz('ikinci adımsız yönetici okuyamaz', 'select public.yonetim_oku()');
select test.ol('yonetici');
select test.deger('bütün hesaplar gelir', $$select jsonb_array_length(public.yonetim_oku() -> 'hesaplar')::text$$, '12');
select test.deger('öğrencinin satırı', $$select concat_ws('|', x ->> 'tur', x ->> 'ad', x ->> 'sinif', x ->> 'kocu' = test.k('deniz')::text, x -> 'kayit' ->> 'ucret') from test.gor('elif') x$$, 'ogrenci|Elif Naz Nalbant|8/A|t|1000');
select test.sonuc('koç notu ve yoklama panelde yok', public.yonetim_oku()::text !~* 'koc_notu|yoklama', '');
select test.yetkisiz('fiyat panel dışında yazılamaz', $$update public.paket set ad = 'x'$$);

-- 2. Kod
select test.deger('koç açmak kod ister', $$select test.is('hesapAc', '{"hesap": {"tur": "koc", "ad": "Selin Uz", "brans": "Fen", "tel": "05000000099"}}') ->> 'her'$$, 'true');
select test.kodlu(300);
select test.deger('eski kod yetmez', $$select test.is('hesapAc', '{"hesap": {"tur": "koc", "ad": "Selin Uz", "brans": "Fen", "tel": "05000000099"}}') ->> 'hal'$$, 'kod');
select test.deger('fiyatta son 10 dakikanın kodu yeter', $$select test.is('paketYayinla', jsonb_build_object('alan', test.alan())) ->> 'hal'$$, 'tamam');
select test.kodlu();
select test.deger('taze kodla olur', $$select test.is('hesapAc', '{"hesap": {"tur": "koc", "ad": "Selin Uz", "brans": "Fen", "tel": "05000000099"}}') ->> 'hal'$$, 'tamam');
select test.deger('aynı kod ikinci işe yetmez', $$select test.is('hesapAc', '{"hesap": {"tur": "koc", "ad": "Selin Uz", "brans": "Fen", "tel": "05000000099"}}') ->> 'hal'$$, 'kod');
select test.ret('telefonsuz veli', $$select test.is('hesapAc', jsonb_build_object('hesap', jsonb_build_object('tur', 'veli', 'ad', 'Ece Uz', 'ogr', test.k('elif'))))$$);
select test.ret('8. sınıfta velisiz hesap', $$select test.is('hesapAc', jsonb_build_object('hesap', jsonb_build_object('tur', 'ogrenci', 'ad', 'Ece Uz', 'sinif', '8', 'kocu', test.k('deniz'))))$$);
select test.olur('mezunda velisiz olur', $$select test.is('hesapAc', jsonb_build_object('hesap', jsonb_build_object('tur', 'ogrenci', 'ad', 'Ece Uz', 'sinif', 'Mezun', 'kocu', test.k('deniz'))))$$);

-- 3. Paketler
select test.deger('yayınlanan fiyat', $$select concat_ws('|', p ->> 'fiyat', p ->> 'yayin', p ->> 'icerik', p ->> 'beri' = gizli_bugun::text) from test.pgor('Yeni paket') p, (select (now() at time zone 'Europe/Istanbul')::date as gizli_bugun) b$$, E'5000|true|Program\nDeneme|t');
select test.ret('garanti sözü', $$select test.is('paketYayinla', jsonb_build_object('alan', test.alan('{"icerik": "Net garantisi"}')))$$);
select test.ret('iade koşulu olmadan', $$select test.is('paketYayinla', jsonb_build_object('alan', test.alan('{"iade": " "}')))$$);
select test.olur('tarihli zam', $$select test.is('paketYayinla', jsonb_build_object('id', test.pk('Yeni paket'), 'gun', current_date + 10, 'alan', test.alan('{"fiyat": 6000}')))$$);
select test.deger('bugünkü fiyat durur', $$select concat_ws('|', p ->> 'fiyat', p -> 'ileri' ->> 'fiyat') from test.pgor('Yeni paket') p$$, '5000|6000');
select test.olur('geri alınır', $$select test.is('geriAl')$$);
select test.deger('zam kalktı', $$select concat_ws('|', p ->> 'fiyat', coalesce(p ->> 'ileri', 'yok')) from test.pgor('Yeni paket') p$$, '5000|yok');
select test.ret('ikinci kez geri alınmaz', $$select test.is('geriAl')$$);
select test.olur('taslak', $$select test.is('paketTaslak', jsonb_build_object('id', test.pk('Yeni paket'), 'alan', test.alan('{"fiyat": 7000}')))$$);
select test.deger('taslak ziyaretçiye gitmez', $$select string_agg(concat_ws(' ', x ->> 'ad', x ->> 'fiyat', x ? 'taslak'), ',') from jsonb_array_elements(test.ziyaretci() -> 'paketler') x$$, 'Kapalı 0 f,Bağlantılı 0 f,Açık 1000 f,Yeni paket 5000 f');
select test.deger('kapalı fiyatın bağlantısı da gitmez', $$select count(*)::text from jsonb_array_elements(test.ziyaretci() -> 'paketler') x where x ->> 'link' is not null$$, '0');
select test.deger('bağlantıyla yalnız o paket', $$select string_agg(concat_ws(' ', x ->> 'ad', x ->> 'fiyat'), ',') from jsonb_array_elements(test.ziyaretci(test.pgor('Bağlantılı') ->> 'link') -> 'paketler') x$$, 'Bağlantılı 1000');
create temp table eski_link as select test.pgor('Bağlantılı') ->> 'link' as l;
select test.olur('bütün fiyatlar kapanır', $$select test.is('fiyatlariKapat')$$);
select test.deger('eski bağlantı çalışmaz', $$select count(*)::text from jsonb_array_elements(test.ziyaretci((select l from eski_link)) -> 'paketler') x where (x ->> 'fiyat')::int > 0$$, '0');
select test.olur('sıra değişir', $$select test.is('paketSira', jsonb_build_object('id', test.pk('Açık'), 'yon', -1))$$);
select test.deger('yeni sıra', $$select string_agg(x ->> 'ad', ',') from jsonb_array_elements(public.yonetim_oku() -> 'paketler') x$$, 'Kapalı,Açık,Bağlantılı,Yeni paket');
select test.olur('çöpe', $$select test.is('paketAt', jsonb_build_object('id', test.pk('Kapalı')))$$);
select test.olur('çöpten taslak olarak döner', $$select test.is('copGeri', jsonb_build_object('id', test.pk('Kapalı')))$$);
select test.deger('dönen paket', $$select concat_ws('|', p ->> 'yayin', p ->> 'fiyat', p ->> 'gorusme') from test.pgor('Kapalı') p$$, 'false|1000|4');
select test.is('paketAt', jsonb_build_object('id', test.pk('Kapalı')));
select test.ret('kalıcı silmede ad sorulur', $$select test.is('copSil', jsonb_build_object('id', test.pk('Kapalı'), 'ad', 'x'))$$);
select test.kodlu(-1);
select test.olur('kalıcı silinir', $$select test.is('copSil', jsonb_build_object('id', test.pk('Kapalı'), 'ad', 'kapalı'))$$);
select test.deger('kilitli kayıt durur', $$select concat_ws('|', x -> 'kayit' ->> 'ad', x -> 'kayit' ->> 'ucret') from test.gor('elif') x$$, 'Kapalı|1000');

-- 4. Kayıt ve söz
select test.olur('yenileme yazısı', $$select test.kisi_is('yenilemeYazildi', 'elif', jsonb_build_object('paket', test.pk('Yeni paket')))$$);
select test.kodlu();
select test.is('paketYayinla', jsonb_build_object('id', test.pk('Yeni paket'), 'alan', test.alan('{"fiyat": 9000}')));
select test.olur('kayıt yenilenir', $$select test.kisi_is('kayitYenile', 'elif', jsonb_build_object('paket', test.pk('Yeni paket')))$$);
select test.deger('söz verilen fiyat kilitlenir, eskisinin bitişinden başlar', $$select concat_ws('|', x -> 'sonraki' ->> 'ucret', (x -> 'sonraki' ->> 'bas') = (x -> 'kayit' ->> 'bit'), coalesce(x ->> 'teklif', 'yok')) from test.gor('elif') x$$, '5000|t|yok');

-- 5. Hesap kapatma
select test.olur('kapanış günü', $$select test.kisi_is('kapat', 'kerem', '{"neden": "Veli istedi"}')$$);
select test.deger('hesap daha açık', $$select concat_ws('|', test.durum('kerem'), (x ->> 'kapanacak')::date - (now() at time zone 'Europe/Istanbul')::date) from test.gor('kerem') x$$, 'acik|1');
select test.olur('hemen kapat', $$select test.kisi_is('kapat', 'kerem', '{"neden": "Yanlış açıldı"}')$$);
select test.deger('velisi de kapandı', $$select test.durum('kerem') || test.durum('nur')$$, 'pasifpasif');
select test.olur('kapatma geri alınır', $$select test.is('geriAl')$$);
select test.deger('ikisi de açık, eski gün durur', $$select test.durum('kerem') || test.durum('nur') || ((test.gor('kerem') ->> 'neden'))$$, 'acikacikVeli istedi');
select test.kisi_is('kapat', 'kerem', '{"neden": "Güvenlik"}');
select test.deger('güvenlikte yeni bağlantı gerekir', $$select test.kisi_is('yenidenAc', 'kerem') ->> 'yeniBaglanti'$$, 'true');
select test.deger('... ve bekler', $$select test.durum('kerem')$$, 'bekliyor');
select test.ret('koç buradan kapanmaz', $$select test.kisi_is('kapat', 'deniz', '{"neden": "Güvenlik"}')$$);

-- 6. Koçlar
select test.ret('öğrencisi olan koç yeni koç seçilmeden ayrılmaz', $$select test.kisi_is('ayir', 'mine', '{"yeni": {}}')$$);
select test.olur('koç ayrılır', $$select test.kisi_is('ayir', 'mine', jsonb_build_object('not', 'Fende yavaş git', 'yeni', jsonb_build_object(test.k('toprak'), test.k('deniz'), test.k('irmak'), test.k('deniz'))))$$);
select test.deger('öğrencileri geçti', $$select concat_ws('|', test.durum('mine'), (test.gor('toprak') ->> 'kocu')::uuid = test.k('deniz'), test.gor('mine') ->> 'neden')$$, 'pasif|t|Ayrıldı');
select test.olur('ayrılık geri alınır', $$select test.is('geriAl')$$);
select test.deger('koçları geri geldi', $$select concat_ws('|', test.durum('mine'), (test.gor('toprak') ->> 'kocu')::uuid = test.k('mine'))$$, 'acik|t');
select test.ret('kendi erişimini kesemez', $$select test.kisi_is('kes', 'yonetici')$$);
select test.olur('erişim kesilir', $$select test.kisi_is('kes', 'mine')$$);
select test.deger('öğrencileri geçici olarak yöneticide görünür', $$select concat_ws('|', x ->> 'gecici', (x ->> 'kocu')::uuid = test.k('yonetici')) from test.gor('toprak') x$$, 'true|t');
select test.ret('kesme geri alınmaz', $$select test.is('geriAl')$$);
select test.deger('koçu yeniden açmak kod ister', $$select test.kisi_is('yenidenAc', 'mine') ->> 'hal'$$, 'kod');
select test.olur('yeni koç', $$select test.kisi_is('kocSec', 'toprak', jsonb_build_object('koc', test.k('deniz')))$$);
select test.kodlu();
select test.deger('girişi yenilenen koçun bağlantısı', $$select left(test.kisi_is('girisYenile', 'deniz') ->> 'link', 6)$$, 'davet/');
select test.sahne();
select test.satir('koç bağlantısı 1 saatte dolar', $$select 1 from sunucu.davet where hesap_id = test.k('deniz') and kapandi_at is null and bitis <= now() + interval '1 hour'$$, 1);

-- 7. Veli: numara ve arama
select test.ol('yonetici');
select test.olur('numara değişir', $$select test.kisi_is('telYaz', 'murat', '{"tel": "05000000077"}')$$);
select test.deger('eski numara görünür', $$select concat_ws('|', x ->> 'tel', x ->> 'eskiTel' is not null, coalesce(x ->> 'telDogru', 'yok')) from test.gor('murat') x$$, '05000000077|t|yok');
select test.deger('bekleyen arama yokken', $$select test.kisi_is('veliArama', 'murat', '{"ne": "dogrula", "sayi": "1234"}') ->> 'arama'$$, 'duruyor');

-- 8. Kalıcı silme
select test.ret('8. sınıfta kendisi isteyemez', $$select test.kisi_is('veriSil', 'elif', '{"kim": "kendi", "dogrulandi": true, "ad": "Elif Naz Nalbant"}')$$);
select test.ret('ad tutmalı', $$select test.kisi_is('veriSil', 'elif', '{"kim": "veli", "dogrulandi": true, "haber": true, "ad": "Elif"}')$$);
select test.kodlu(-5);
select test.deger('velileriyle birlikte silinecekler', $$select jsonb_array_length(test.kisi_is('veriSil', 'elif', '{"kim": "veli", "dogrulandi": true, "haber": true, "ad": "elif naz nalbant"}') -> 'silinecek')::text$$, '3');
select test.deger('panelden kalktı', $$select coalesce(test.gor('elif')::text, 'yok')$$, 'yok');
select test.sahne();
select test.satir('zamanlanmış silme de bulur', $$select 1 from sunucu.silinecekler() where hesap_id in (test.k('elif'), test.k('sevgi'), test.k('murat'))$$, 3);
select test.olur('silinince bağlı her şey gider', $$delete from auth.users where id = test.k('elif')$$);

-- 9. Bilgi isteği
select test.yetkisiz('eksik form', $$select sunucu.bilgi_iste('{"ad": "Hakan", "kim": "Veli", "sinif": "8"}')$$);
select test.yetkisiz('18 yaş altı kendisi isteyemez', $$select sunucu.bilgi_iste('{"ad": "Can", "kim": "Öğrenci", "sinif": "8", "tel": "05000000011"}')$$);
create table test.sil as select sunucu.bilgi_iste('{"ad": "Hakan", "kim": "Veli", "sinif": "8", "tel": "05000000011"}') as kod;
select sunucu.bilgi_iste('{"ad": "Nur", "kim": "Veli", "sinif": "7", "eposta": "nur@ornek.com"}');
create function test.istek(p text) returns jsonb language sql stable as $$ select x from jsonb_array_elements(public.yonetim_oku() -> 'istekler') x where x ->> 'ad' = p $$;
grant execute on all functions in schema test to authenticated;
select test.ol('yonetici');
select test.deger('silme kodu panelde görünmez', $$select concat_ws('|', x ->> 'sinif', x ->> 'durum', x ? 'silKodu') from test.istek('Hakan') x$$, '8. sınıf|Yeni|f');
select test.olur('yazılı fiyat', $$select test.is('teklif', jsonb_build_object('id', test.istek('Hakan') ->> 'id', 'paket', test.pk('Yeni paket')))$$);
select test.deger('fiyat 14 gün sözdür', $$select concat_ws('|', x ->> 'durum', x -> 'teklif' ->> 'fiyat', (x -> 'teklif' ->> 'son')::date - (now() at time zone 'Europe/Istanbul')::date) from test.istek('Hakan') x$$, 'Dönüldü|9000|14');
select test.sahne();
select sunucu.bilgi_sil((select kod::text from test.sil));
select test.satir('kişi kendi siler', $$select 1 from gizli.bilgi_istegi$$, 1);

-- 10. Konu onayı
insert into public.konu (ders_id, program, sinif, ad) select id, 'maarif', '7', 'Örnek ünite' from public.ders where ad = 'Matematik' and sinav = 'LGS';
insert into public.konu (ders_id, ust_id, program, sinif, ad, sira) select ders_id, id, 'maarif', '7', x.ad, x.sira from public.konu, (values ('Alt 1', 1), ('Alt 2', 2)) x (ad, sira) where konu.ad = 'Örnek ünite';
insert into public.konu_esleme select test.konu('Onaylı konu'), test.konu('Alt 1'), 'ayni';
select test.ol('yonetici');
select test.olur('öğretmene gönderilir', $$select test.is('uniteGonder', jsonb_build_object('id', test.konu('Örnek ünite'), 'kim', 'Örnek Öğretmen'))$$);
select test.sahne();
create table test.l as select test.link('Örnek ünite') as l;
select test.deger('öğretmen sayfası', $$select concat_ws('|', s ->> 'kim', s -> 'unite' ->> 'esleme', s -> 'unite' -> 'konular' -> 0 ->> 'eski', s -> 'unite' ? 'plan') from sunucu.onay_sayfasi((select l from test.l)) s$$, 'Örnek Öğretmen|true|Onaylı konu|f');
select test.deger('karşılaştırmasız yanıt alınmaz', $$select sunucu.onay_gonder((select l from test.l), '{"konular": [{}, {}]}')::text$$, 'false');
select test.deger('yanıt işlenir', $$select sunucu.onay_gonder((select l from test.l), '{"konular": [{"fark": "Kısmen", "not": "örnek"}, {"ayri": "Kaynak eksik"}]}')::text$$, 'true');
select test.deger('bağlantı bir kez', $$select sunucu.onay_gonder((select l from test.l), '{"konular": [{"fark": "Aynı"}, {"fark": "Aynı"}]}')::text$$, 'false');
select test.deger('onaylanan açık, ayrılan kapalı', $$select string_agg((onay_at is not null)::text, ',' order by ust_id nulls first, sira) from public.konu where ad in ('Örnek ünite', 'Alt 1', 'Alt 2')$$, 'true,true,false');
select test.deger('eşleme de değişir', $$select tur from public.konu_esleme where yeni_id = test.konu('Alt 1')$$, 'kismen');
select test.ol('yonetici');
select test.deger('kayıtta öğretmen', $$select concat_ws('|', x ->> 'kim', x ->> 'yazi') from jsonb_array_elements(public.yonetim_oku() -> 'kayit') x where x ->> 'tur' = 'Konu' limit 1$$, 'Örnek Öğretmen, matematik öğretmeni|Örnek ünite: 1 konu onaylandı');
select test.olur('yayından kalkar', $$select test.is('uniteKaldir', jsonb_build_object('id', test.konu('Örnek ünite')))$$);
select test.olur('geri alınır', $$select test.is('geriAl')$$);

-- 11. Sınav kuralı
select test.deger('taslak kural', $$select concat_ws('|', k ->> 'durum', k -> 'surumler' -> 0 ->> 'no') from test.kural('LGS 2028') k$$, 'taslak|0');
select test.ret('kaynaksız kesinleşmez', $$select test.is('kuralKesinlestir', jsonb_build_object('id', test.kural('LGS 2027') ->> 'id', 'sayilar', test.sayi(3, 20)))$$);
select test.olur('sayı değişince yeni sürüm', $$select test.is('kuralKesinlestir', jsonb_build_object('id', test.kural('LGS 2027') ->> 'id', 'kaynak', 'Kılavuz', 'sayilar', test.sayi(3, 25)))$$);
select test.deger('eski denemeler eski sürümde', $$select concat_ws('|', k ->> 'durum', jsonb_array_length(k -> 'surumler'), (k -> 'surumler' -> 0 ->> 'deneme')::int > 0, k -> 'surumler' -> 1 ->> 'deneme', k -> 'surumler' -> 0 -> 'dersler' -> 0 ->> 'soru', k -> 'surumler' -> 1 -> 'dersler' -> 0 ->> 'soru') from test.kural('LGS 2027') k$$, 'kesin|2|t|0|20|25');
select test.olur('geri alınır', $$select test.is('geriAl')$$);
select test.deger('tek sürüm kaldı', $$select concat_ws('|', k ->> 'durum', jsonb_array_length(k -> 'surumler')) from test.kural('LGS 2027') k$$, 'gecici|1');
select test.olur('giriş hatası düzelir', $$select test.is('kuralDuzelt', jsonb_build_object('id', test.kural('LGS 2027') ->> 'id', 'surum', 1, 'neden', 'Yanlış yazılmış', 'sayilar', test.sayi(4, 20)))$$);

-- 12. Günlük iş
select test.kisi_is('kapat', 'irmak', '{"neden": "Veli istedi"}');
select test.sahne();
update gizli.hesap_kapanisi set kapanacak = gizli.bugun() where hesap_id = test.k('irmak');
update gizli.bilgi_istegi set geldi = gizli.bugun() - 90;
select sunucu.yonetim_gunluk();
select test.deger('günü gelen kapanır', $$select test.durum('irmak') || (select neden from gizli.hesap_kapanisi where hesap_id = test.k('irmak'))$$, 'pasifVeli istedi');
select test.satir('90 günlük istek silinir', 'select 1 from gizli.bilgi_istegi', 0);
