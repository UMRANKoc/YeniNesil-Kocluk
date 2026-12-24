-- Randevu alma, davet, taşıma, geri alma; koçun izni; haftalık yoklama.

delete from public.randevu;
delete from public.uygun_saat;
-- Yerler bugünden sonraki günlerde; tatile denk gelen yer yeniden açılmazdı.
delete from public.tatil;
create function test.an(p_gun int, p_saat text) returns timestamptz language sql stable as $$
  select (gizli.bugun() + p_gun + replace(p_saat, '.', ':')::time) at time zone 'Europe/Istanbul' $$;
create function test.yer(p_koc text, p_kime text, p_gun int, p_saat text) returns uuid language sql security definer as $$
  insert into public.uygun_saat (koc_id, kime, baslangic, bitis) values (test.k(p_koc), p_kime, test.an(p_gun, p_saat), test.an(p_gun, p_saat) + interval '15 minutes') returning id $$;
create function test.y(p_gun int, p_saat text, p_koc text default 'deniz') returns uuid language sql stable security definer as $$
  select id from public.uygun_saat where koc_id = test.k(p_koc) and baslangic = test.an(p_gun, p_saat) $$;
create function test.no(p int) returns uuid language sql immutable as $$ select ('00000000-0000-4000-9000-' || lpad(p::text, 12, '0'))::uuid $$;
create function test.yap(p_tur text, p_no int, p_ek jsonb default '{}') returns boolean language sql as $$
  select public.randevu_yap(jsonb_build_object('tur', p_tur, 'id', test.no(p_no)) || p_ek) $$;
-- Kişinin gördüğü randevu ve boş yerler
create function test.goren(p_no int, p_alan text) returns text language sql as $$
  select x ->> p_alan from jsonb_array_elements(public.randevularim() -> 'randevular') x where x ->> 'id' = test.no(p_no)::text $$;
create function test.boslar() returns text language sql as $$
  select string_agg(to_char((x ->> 'baslangic')::timestamptz at time zone 'Europe/Istanbul', 'HH24.MI'), ' ' order by x ->> 'baslangic') from jsonb_array_elements(public.randevularim() -> 'yerler') x $$;
grant execute on all functions in schema test to anon, authenticated;

-- ---------------------------------------------------------------- yer açma
select test.ol('deniz');
select test.olur('koç yer açar', $$select public.randevu_yap(jsonb_build_object('tur', 'yerAc', 'tarih', gizli.bugun() + 2, 'saatler', '["15.10","15.20","15.30","20.50"]'::jsonb, 'kime', 'koc'))$$);
select test.deger('çakışan ve 21.00''i aşan açılmaz', 'select test.boslar()', '15.10 15.30');
select test.ret('anlaşılmayan saat açılmaz', $$select public.randevu_yap(jsonb_build_object('tur', 'yerAc', 'tarih', gizli.bugun() + 2, 'saatler', '["25.00"]'::jsonb, 'kime', 'koc'))$$);
select test.ret('geçen güne yer açılmaz', $$select public.randevu_yap(jsonb_build_object('tur', 'yerAc', 'tarih', gizli.bugun() - 1, 'saatler', '["15.10"]'::jsonb, 'kime', 'koc'))$$);
select test.ol('elif');
select test.yetkisiz('öğrenci yer açamaz', $$select public.randevu_yap(jsonb_build_object('tur', 'yerAc', 'tarih', gizli.bugun() + 2, 'saatler', '["16.10"]'::jsonb, 'kime', 'ogrenci'))$$);
select test.deger('koçun koyacağı yerleri öğrenci görmez', 'select test.boslar()', null);
select test.sahne();
select test.yer('deniz', 'ogrenci', 2, '16.10') is null, test.yer('deniz', 'ogrenci', 3, '16.10') is null, test.yer('deniz', 'veli', 2, '18.10') is null,
  test.yer('deniz', 'veli', 3, '18.30') is null, test.yer('mine', 'ogrenci', 2, '16.10') is null;

-- ---------------------------------------------------------------- öğrenci alır
select test.ol('elif');
select test.deger('öğrenci yalnız kendine açık yerleri görür', 'select test.boslar()', '16.10 16.10');
select test.deger('koçun yerini alamaz', $$select test.yap('al', 1, jsonb_build_object('yer', test.y(2, '15.10')))::text$$, 'false');
select test.deger('başka koçun yerini alamaz', $$select test.yap('al', 1, jsonb_build_object('yer', test.y(2, '16.10', 'mine')))::text$$, 'false');
select test.deger('öğrenci randevu alır', $$select test.yap('al', 1, jsonb_build_object('yer', test.y(2, '16.10'), 'konu', 'Denemelerim'))::text$$, 'true');
select test.deger('aynı istek yeniden gelir', $$select test.yap('al', 1, jsonb_build_object('yer', test.y(2, '16.10')))::text$$, 'true');
select test.deger('ikinci açık randevu olmaz', $$select test.yap('al', 2, jsonb_build_object('yer', test.y(3, '16.10')))::text$$, 'false');
select test.ol('kerem');
select test.deger('dolu yeri başkası alamaz', $$select test.yap('al', 3, jsonb_build_object('yer', test.y(2, '16.10')))::text$$, 'false');
select test.satir('başkasının randevusunu görmez', $$select jsonb_array_elements(public.randevularim() -> 'randevular')$$, 0);
select test.yetkisiz('başkasının randevusunu değiştiremez', $$select test.yap('degistir', 1, jsonb_build_object('yer', test.y(3, '16.10')))$$);
select test.olur('yer açılınca haber ister', $$select public.randevu_yap('{"tur":"bekle"}')$$);
select test.deger('... isteği görünür', $$select public.randevularim() ->> 'bekliyor'$$, 'true');

-- Veli yalnız günü ve saati görür
select test.ol('sevgi');
select test.deger('veli çocuğunun randevusunun gününü görür', $$select test.goren(1, 'durum')$$, 'planli');
select test.deger('... konusunu görmez', $$select test.goren(1, 'konu')$$, null);
select test.yetkisiz('... değiştiremez', $$select test.yap('iptal', 1)$$);

-- Değiştirme, geri alma, iptal
select test.ol('elif');
select test.deger('saatini değiştirir', $$select test.yap('degistir', 1, jsonb_build_object('yer', test.y(3, '16.10')))::text$$, 'true');
select test.deger('eski yer açılır', 'select test.boslar()', '16.10');
select test.deger('geri alır', $$select test.yap('geriAl', 1)::text$$, 'true');
select test.deger('... eski yerinde', $$select ((test.goren(1, 'baslangic'))::timestamptz = test.an(2, '16.10'))::text$$, 'true');
select test.deger('iptal eder', $$select test.yap('iptal', 1)::text$$, 'true');
select test.ol('kerem');
select test.deger('boşalan yeri başkası alır', $$select test.yap('al', 3, jsonb_build_object('yer', test.y(2, '16.10')))::text$$, 'true');
select test.ol('elif');
select test.deger('dolan yere geri dönülmez', $$select test.yap('geriAl', 1)::text$$, 'false');

-- ---------------------------------------------------------------- veli alır
select test.ol('sevgi');
select test.ret('kimin katılacağı söylenmeden alınmaz', $$select test.yap('al', 4, jsonb_build_object('yer', test.y(2, '18.10'), 'cocuk', test.k('elif')))$$);
select test.yetkisiz('başka çocuk için alınmaz', $$select test.yap('al', 4, jsonb_build_object('yer', test.y(2, '18.10'), 'cocuk', test.k('kerem'), 'katilan', 'veli'))$$);
select test.deger('veli randevu alır', $$select test.yap('al', 4, jsonb_build_object('yer', test.y(2, '18.10'), 'cocuk', test.k('elif'), 'katilan', 'veli'))::text$$, 'true');
select test.ol('elif');
select test.deger('öğrenci velisinin randevusunu görür', $$select test.goren(4, 'katilan')$$, 'veli');
select test.yetkisiz('katılmadığı randevuya karışamaz', $$select test.yap('iptal', 4)$$);
select test.ol('sevgi');
select test.olur('veli iptal eder, birliktesini alır', $$select test.yap('iptal', 4), test.yap('al', 5, jsonb_build_object('yer', test.y(3, '18.30'), 'cocuk', test.k('elif'), 'katilan', 'birlikte'))$$);
select test.ol('elif');
select test.deger('öğrenci uymuyor der', $$select test.yap('yanit', 5, '{"yanit":"uymuyor"}')::text$$, 'true');
select test.deger('velinin yerleriyle değiştirir', $$select test.yap('degistir', 5, jsonb_build_object('yer', test.y(2, '18.10')))::text$$, 'true');
select test.ol('sevgi');
select test.deger('veli değişikliği yeni görür', $$select test.goren(5, 'yeni') || test.goren(5, 'veli_yanit')$$, 'truedegisti');
select test.ol('hakan');
select test.satir('başka veli görmez', $$select 1 where test.goren(5, 'durum') is not null$$, 0);

-- ---------------------------------------------------------------- koçun daveti
select test.ol('mine');
select test.yetkisiz('başka koç davet edemez', $$select test.yap('davet', 6, jsonb_build_object('yer', test.y(2, '16.10', 'mine'), 'ogrenciId', test.k('elif')))$$);
select test.yetkisiz('başka koç randevuya dokunamaz', $$select test.yap('iptal', 3)$$);
select test.ol('deniz');
select test.deger('koç davet eder', $$select test.yap('davet', 6, jsonb_build_object('yer', test.y(2, '15.10'), 'ogrenciId', test.k('elif'), 'konu', 'Denemelerin'))::text$$, 'true');
select test.ol('sevgi');
select test.deger('veli yanıtlanmamış daveti görmez', $$select test.goren(6, 'durum')$$, null);
select test.ol('elif');
select test.deger('öğrenci daveti görür', $$select test.goren(6, 'durum') || ' ' || test.goren(6, 'konu')$$, 'davet Denemelerin');
select test.deger('uygun der', $$select test.yap('yanit', 6, '{"yanit":"uygun"}')::text$$, 'true');
select test.deger('ikinci yanıt işlemez', $$select test.yap('yanit', 6, '{"yanit":"istemiyorum"}')::text$$, 'false');

-- Koçun değişikliği bir dakika görünmez
select test.ol('deniz');
select test.deger('koç saatini değiştirir', $$select test.yap('degistir', 6, jsonb_build_object('yer', test.y(2, '15.30')))::text$$, 'true');
select test.ol('elif');
select test.deger('öğrenci bir dakika eskisini görür', $$select ((test.goren(6, 'baslangic'))::timestamptz = test.an(2, '15.10'))::text || coalesce(test.goren(6, 'onceki'), '')$$, 'true');
select test.deger('koçun değişikliğini geri alamaz', $$select test.yap('geriAl', 6)::text$$, 'false');
select test.sahne();
update public.randevu set bildirim_at = now() - interval '1 second' where id = test.no(6);
select test.ol('elif');
select test.deger('sonra yenisini görür', $$select ((test.goren(6, 'baslangic'))::timestamptz = test.an(2, '15.30'))::text$$, 'true');

-- Not
select test.yetkisiz('öğrenci not yazamaz', $$select test.yap('not', 6, '{"not":{"karar":"x","odev":"","sonraki":""}}')$$);
select test.ol('deniz');
select test.olur('koç not yazar', $$select test.yap('not', 6, '{"not":{"karar":"Örnek karar","odev":"Örnek ödev","sonraki":"Haftaya"}}')$$);
select test.olur('veliyle görüşmesine de', $$select test.yap('not', 5, '{"not":{"karar":"Örnek","odev":"","sonraki":""}}')$$);
select test.ol('elif');
select test.deger('öğrenci kendi notunu görür', $$select test.goren(6, 'not')::jsonb ->> 'odev'$$, 'Örnek ödev');
select test.deger('veliyle görüşmenin notunu görmez', $$select test.goren(5, 'not')$$, null);
select test.ol('sevgi');
select test.deger('veli de görmez', $$select coalesce(test.goren(5, 'not'), test.goren(6, 'not'))$$, null);

-- Süresi geçen davet
select test.ol('deniz');
select test.yap('davet', 7, jsonb_build_object('yer', test.y(2, '15.10'), 'ogrenciId', test.k('kerem'))) as x;
select test.sahne();
update public.randevu set davet_at = now() - interval '25 hours' where id = test.no(7);
select test.ol('deniz');
select test.deger('24 saat sonra düşer, yeri açılır', $$select test.goren(7, 'durum') || (test.boslar() like '%15.10%')::text$$, 'dustutrue');

-- Bağlantı yalnız günü gelince, yalnız katılana
select test.sahne();
insert into public.randevu (id, ogrenci_id, koc_id, tur, baslangic, bitis, yuz_yuze) values
  (test.no(8), test.k('kerem'), test.k('deniz'), 'sabit', now(), now() + interval '15 minutes', false),
  (test.no(9), test.k('kerem'), test.k('deniz'), 'sabit', now() + interval '7 days', now() + interval '7 days 15 minutes', false);
select test.ol('kerem');
select test.deger('bugünkü görüşmenin bağlantısı gelir', $$select test.goren(8, 'baglanti')$$, 'https://ornek.invalid/oda');
select test.deger('haftaya olanınki gelmez', $$select test.goren(9, 'baglanti')$$, null);
select test.ol('nur');
select test.deger('veliye çocuğunun bağlantısı gelmez', $$select test.goren(8, 'baglanti')$$, null);
select test.ol('deniz');
select test.deger('koç görüştüm der', $$select test.yap('gorustum', 8)::text$$, 'true');
select test.deger('görüşülen iptal edilmez', $$select test.yap('iptal', 8)::text$$, 'false');

-- Tatile denk gelenler ya hep birlikte taşınır ya hiç
select test.deger('biri doluysa hiçbiri taşınmaz', $$select public.randevu_yap(jsonb_build_object('tur', 'tasi', 'oneriler', jsonb_build_array(
  jsonb_build_object('id', test.no(9), 'yer', test.y(2, '15.10')), jsonb_build_object('id', test.no(3), 'yer', test.y(2, '15.10')))))::text$$, 'false');
select test.deger('... yer boş kalır', $$select (test.boslar() like '%15.10%')::text || test.goren(9, 'durum')$$, 'trueplanli');
select test.deger('taşınır', $$select public.randevu_yap(jsonb_build_object('tur', 'tasi', 'oneriler', jsonb_build_array(jsonb_build_object('id', test.no(9), 'yer', test.y(2, '15.10')))))::text$$, 'true');
select test.ol('kerem');
select test.deger('öğrenciye davet gibi gider', $$select test.goren(9, 'durum')$$, 'davet');

-- ---------------------------------------------------------------- izin
select test.sahne();
insert into public.randevu (id, ogrenci_id, koc_id, tur, baslangic, bitis) values
  (test.no(10), test.k('kerem'), test.k('deniz'), 'sabit', least(now() + interval '1 minute', test.an(1, '00.00') - interval '1 second'), test.an(1, '00.10'));
select test.ol('deniz');
select test.ret('tanınmayan izin', $$select public.izin_yaz('ay')$$);
select test.olur('koç bugün izinli', $$select public.izin_yaz('bugun')$$);
select test.deger('bugünkü görüşme iptal olur', $$select test.goren(10, 'durum') || test.goren(6, 'durum')$$, 'koc_iptalplanli');
select test.ol('elif');
select test.deger('öğrenci koçunun iznini görür', $$select sure from public.koc_izni$$, 'bugun');
select test.ol('toprak');
select test.satir('başka koçunkini görmez', $$select 1 from public.koc_izni where koc_id = test.k('deniz')$$, 0);
select test.ol('deniz');
select test.olur('izni kaldırır', $$select public.izin_yaz(null)$$);
select test.satir('izin kalmaz', 'select 1 from public.koc_izni', 0);

-- ---------------------------------------------------------------- yoklama
select test.ol('kerem');
select test.ret('hepsi geçilmiş yoklama gitmez', 'select public.yoklama_yaz(null, null, null, null)');
select test.ret('10''dan büyük yanıt gitmez', 'select public.yoklama_yaz(11, null, null, null)');
select test.deger('soru geçilebilir', 'select public.yoklama_yaz(5, null, 7, 8)::text', 'true');
select test.deger('kendi yanıtını görür', 'select yanit::text || okundu from public.yoklamam()', '{5,NULL,7,8}false');
select test.ol('deniz');
create temp table okunan as select b.id, b.gonderildi_at from public.yoklama_bekleyen() b where b.ogrenci_id = test.k('kerem') and b.hafta_basi = date_trunc('week', gizli.bugun())::date;
select test.deger('koç geçen haftayla birlikte okur', $$select yanit::text || onceki::text from public.yoklama_oku(array(select id from okunan))$$, '{5,NULL,7,8}{5,6,7,8}');
select test.ol('kerem');
select test.deger('koç karar vermeden değiştirir', 'select public.yoklama_yaz(4, null, 7, 8)::text', 'true');
select test.sahne();
update public.yoklama set gonderildi_at = now() + interval '1 second' where ogrenci_id = test.k('kerem') and degisti;
select test.ol('deniz');
select test.ret('eski yanıta karar verilmez', $$select public.yoklama_karar_ver(id, 'okundu', gonderildi_at) from okunan$$);
select test.olur('yenisine verilir', $$select public.yoklama_karar_ver(b.id, 'okundu', b.gonderildi_at) from public.yoklama_bekleyen() b where b.degisti$$);
select test.ol('kerem');
select test.deger('okunan yanıt değişmez', 'select public.yoklama_yaz(1, 1, 1, 1)::text', 'false');
select test.deger('okundu yazar', 'select okundu::text from public.yoklamam()', 'true');
