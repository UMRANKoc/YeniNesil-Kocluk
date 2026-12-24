-- Kitaplar ekranları: okuma, sürüm, kimin neyi yazdığı, geri alma, kütüphane, Excel'de konusu belirsiz kalan test.

create table test.not_ (ad text primary key, id uuid);
create function test.n(p text) returns uuid language sql stable security definer as $$ select id from test.not_ where ad = p $$;
insert into public.kitap_test (kitap_id, sira, ad, soru_sayisi, konu_id)
select ok.kitap_id, n, 'Test ' || n, 12, (select n2.konu_id from public.kitap_notu n2 where n2.ogrenci_id = test.k('elif'))
from public.ogrenci_kitap ok, generate_series(2, 6) n where ok.ogrenci_id = test.k('elif') and ok.kitap_id is not null;
insert into test.not_
select 't' || t.sira, t.id from public.kitap_test t join public.ogrenci_kitap ok on ok.kitap_id = t.kitap_id where ok.ogrenci_id = test.k('elif')
union all select 'kitap', id from public.ogrenci_kitap where ogrenci_id = test.k('elif') and kitap_id is not null
union all select 'yazilan', id from public.ogrenci_kitap where ogrenci_id = test.k('elif') and kitap_id is null
union all select 'konu', konu_id from public.kitap_notu where ogrenci_id = test.k('elif')
union all select 'eski_konu', k.id from public.konu k where k.onay_at is null;
create table test.geri (ad text primary key, id uuid);
grant select, insert, update, delete on test.geri to authenticated;

-- Kişinin okuduğu hâlde bir yeri değiştirip yazar. p_yer: {testler,0,durum} gibi. Dönen: geri alma numarası.
create function test.hal(p_ogrenci text) returns jsonb language sql stable as $$ select public.kitaplarim(test.k(p_ogrenci)) #> '{ogrenciler,0}' $$;
create function test.yaz(p_ogrenci text, p_hal jsonb, p_raf jsonb default null) returns uuid language sql as $$
  select (public.kitap_yaz(test.k(p_ogrenci), test.hal(p_ogrenci) ->> 'surum', p_hal, p_raf) ->> 'geri')::uuid $$;
create function test.testle(p_ogrenci text, p_test text, p_ek jsonb) returns jsonb language sql stable as $$
  select jsonb_set(h, '{testler}', coalesce((select jsonb_agg(t) from jsonb_array_elements(h -> 'testler') t where t ->> 'test' <> test.n(p_test)::text), '[]')
    || case when p_ek is null then '[]' else jsonb_build_array(jsonb_build_object('test', test.n(p_test), 'gun', gizli.bugun()) || p_ek) end)
  from (select test.hal(p_ogrenci) -> 'hal' as h) x $$;
create function test.planla(p_ogrenci text, p_test text, p_ek jsonb) returns jsonb language sql stable as $$
  select jsonb_set(h, '{planlar}', coalesce((select jsonb_agg(t) from jsonb_array_elements(h -> 'planlar') t where t ->> 'test' <> test.n(p_test)::text), '[]') || jsonb_build_array(jsonb_build_object('test', test.n(p_test)) || p_ek))
  from (select test.hal(p_ogrenci) -> 'hal' as h) x $$;
create function test.durum(p_test text) returns text language sql stable security definer as $$
  select durum || coalesce(' ' || dogru, '') from public.ogrenci_testi where ogrenci_id = test.k('elif') and kitap_test_id = test.n(p_test) $$;
create function test.kitap(p_konu text, p_ad text default 'Dershane kitabı') returns jsonb language sql as $$
  select jsonb_build_object('ekle', jsonb_build_object('id', gen_random_uuid(), 'ad', p_ad, 'ders', 'Matematik', 'yayin', 'Örnek', 'yil', '2025', 'sinif', '8', 'program', '2018', 'testler',
    jsonb_build_array(jsonb_build_object('id', gen_random_uuid(), 'ad', 'Test 1', 'konu', p_konu, 'soru', 12), jsonb_build_object('id', gen_random_uuid(), 'ad', 'Karma', 'soru', 20, 'secenekler', '["Onaylı konu"]'::jsonb)))) $$;
create function test.belli() returns jsonb language sql stable as $$
  select jsonb_build_object('belli', jsonb_build_object('kitap', (select id from public.kitap where ad = 'Dershane kitabı'), 'testler', '[{"ad": "Karma", "konu": "Onaylı konu"}]'::jsonb)) $$;
grant execute on all functions in schema test to anon, authenticated;

-- 1. Okuma
select test.ol('elif');
select test.deger('öğrenci yalnız kendini okur', $$select jsonb_array_length(public.kitaplarim() -> 'ogrenciler')::text$$, '1');
select test.deger('hâlinde kitapları var', $$select jsonb_array_length(test.hal('elif') #> '{hal,kitaplar}')::text$$, '2');
select test.deger('kütüphanede yalnız kendi sınavı ve sınıfı', $$select jsonb_array_length(public.kitaplarim() -> 'raf')::text$$, '2');
select test.deger('öğrenciye konu listesi gitmez', $$select (public.kitaplarim() -> 'konular')::text$$, '[]');
select test.ol('deniz');
select test.deger('koç bütün öğrencilerini okur', $$select jsonb_array_length(public.kitaplarim() -> 'ogrenciler')::text$$, '2');
select test.deger('sürüm iki okumada aynı', $$select (test.hal('elif') ->> 'surum' = test.hal('elif') ->> 'surum')::text$$, 'true');

-- 2. Öğrencinin yazdığı
select test.ol('elif');
select test.olur('sonucunu yazar', $$select test.yaz('elif', test.testle('elif', 't2', '{"durum": "yapildi", "yanlis": 2, "bos": 1}'))$$);
select test.deger('... işlenir', $$select test.durum('t2')$$, 'yapildi 9');
select test.satir('eski sürümle yazılmaz, site yeniden okur', $$select 1 where public.kitap_yaz(test.k('elif'), 'eski', test.hal('elif') -> 'hal') is not null$$, 0);
select test.ret('soruyu aşan sonuç', $$select test.yaz('elif', test.testle('elif', 't2', '{"durum": "yapildi", "yanlis": 12, "bos": 1}'))$$);
select test.ret('eksi sayı', $$select test.yaz('elif', test.testle('elif', 't2', '{"durum": "yapildi", "yanlis": -1, "bos": 1}'))$$);
select test.ret('gelecek tarih', $$select test.yaz('elif', test.testle('elif', 't3', jsonb_build_object('durum', 'yapildi', 'gun', gizli.bugun() + 1)))$$);
select test.olur('çözmediğini söyler', $$select test.yaz('elif', test.testle('elif', 't3', '{"durum": "atlandi", "cozmedi": true}'))$$);
select test.olur('kitap ekler', $$select test.yaz('elif', jsonb_set(test.hal('elif') -> 'hal', '{kitaplar}', test.hal('elif') #> '{hal,kitaplar}' || jsonb_build_array(jsonb_build_object('id', gen_random_uuid(), 'ad', 'Yeni kitap', 'durum', 'bekliyor', 'tur', 'yedek', 'yeni', false, 'oto', false, 'yazilan', '[]'::jsonb))))$$);
select test.ret('kitabını silemez', $$select test.yaz('elif', jsonb_set(test.hal('elif') -> 'hal', '{kitaplar}', '[]'))$$);
select test.ret('kitabı ana yapamaz', $$select test.yaz('elif', replace((test.hal('elif') -> 'hal')::text, '"yedek"', '"ana"')::jsonb)$$);
select test.ret('kontrol edilmiş gösteremez', $$select test.yaz('elif', test.testle('elif', 't2', '{"durum": "yapildi", "yanlis": 2, "bos": 1, "kontrol": "2026-01-01"}'))$$);
select test.olur('planı değiştirse de', $$select test.yaz('elif', test.planla('elif', 't4', '{"plan": true}'))$$);
select test.satir('... yazılmaz', $$select 1 from public.test_plani where kitap_test_id = test.n('t4')$$, 0);
select test.yetkisiz('kütüphaneye ekleyemez', $$select public.kitap_yaz(test.k('elif'), test.hal('elif') ->> 'surum', null, '{"ekle": {}}')$$);

-- 3. Koçun yazdığı ve geri alma
select test.ol('deniz');
insert into test.geri select 'kontrol', test.yaz('elif', test.testle('elif', 't2', '{"durum": "yapildi", "yanlis": 2, "bos": 1, "kontrol": "2026-12-01T10:00:00Z"}'));
select test.ol('elif');
select test.ret('koçun baktığı değişmez', $$select test.yaz('elif', test.testle('elif', 't2', '{"durum": "yapildi", "yanlis": 0, "bos": 0, "kontrol": "2026-12-01T10:00:00Z"}'))$$);
select test.ret('... silinmez', $$select test.yaz('elif', test.testle('elif', 't2', null))$$);
select test.ol('mine');
select test.ret('başkasının işini geri alamaz', $$select public.kitap_geri_al((select id from test.geri where ad = 'kontrol'))$$);
select test.ol('deniz');
select test.olur('koç geri alır', $$select public.kitap_geri_al((select id from test.geri where ad = 'kontrol'))$$);
select test.satir('... kontrol kalkar', $$select 1 from public.ogrenci_testi where kitap_test_id = test.n('t2') and kontrol_at is null$$, 1);
select test.ret('iki kez geri alınmaz', $$select public.kitap_geri_al((select id from test.geri where ad = 'kontrol'))$$);
insert into test.geri select 'plan', test.yaz('elif', test.planla('elif', 't5', '{"plan": true, "sirada": true}'));
select test.deger('sıraya alınan programa gelir', $$select siradaki::text from public.kitap_konulari(test.k('elif'))$$, '4');
select test.ol('elif');
select test.yaz('elif', test.testle('elif', 't6', '{"durum": "yapildi"}')) is null;
select test.ol('deniz');
select test.ret('öğrenci arada yazdıysa geri alınmaz', $$select public.kitap_geri_al((select id from test.geri where ad = 'plan'))$$);
select test.ret('öğrencinin kitabında olmayan test plana girmez', $$select test.yaz('kerem', jsonb_set(test.hal('kerem') -> 'hal', '{planlar}', jsonb_build_array(jsonb_build_object('test', gen_random_uuid(), 'plan', true))))$$);

-- 4. Kütüphane
select test.ret('listede olmayan konu', $$select public.kitap_yaz(null, null, null, test.kitap('Uydurma konu'))$$);
insert into test.geri select 'ekle', (public.kitap_yaz(null, null, null, test.kitap('Onaylı konu')) ->> 'geri')::uuid;
select test.ret('aynı kitap iki kez', $$select public.kitap_yaz(null, null, null, test.kitap('Onaylı konu', 'dershane kitabi'))$$);
select test.satir('kitap ve testleri eklendi', $$select 1 from public.kitap_test t join public.kitap b on b.id = t.kitap_id where b.ad = 'Dershane kitabı'$$, 2);
select test.deger('konusu belirsiz test ekleyene sorulur', $$select jsonb_path_query_first(public.kitaplarim() -> 'raf', '$[*] ? (@.ad == "Dershane kitabı").belirsiz[0].ad') #>> '{}'$$, 'Karma');
select test.ol('mine');
select test.yetkisiz('başka koçun kitabını düzeltemez', $$select public.kitap_yaz(null, null, null, test.belli())$$);
select test.ol('deniz');
insert into test.geri select 'belli', (public.kitap_yaz(null, null, null, test.belli()) ->> 'geri')::uuid;
select test.satir('konusu yazılınca sona eklenir', $$select 1 from public.kitap_test where ad = 'Karma' and konu_id is not null and sira = 4$$, 1);
select test.olur('konu geri alınır', $$select public.kitap_geri_al((select id from test.geri where ad = 'belli'))$$);
select test.satir('... yeniden belirsiz', $$select 1 from public.kitap_test where ad = 'Karma' and konu_id is null and sira = 2$$, 1);
select test.olur('eklenen kitap geri alınır', $$select public.kitap_geri_al((select id from test.geri where ad = 'ekle'))$$);
select test.satir('... kalkar', $$select 1 from public.kitap where ad = 'Dershane kitabı'$$, 0);

-- 5. Eski programın kitabı
select test.sahne();
update public.kitap set program = 'maarif' where id = (select kitap_id from public.ogrenci_kitap where id = test.n('kitap'));
select test.ol('deniz');
select test.deger('eşlemede kalkan konu', $$select test.hal('elif') -> 'uyum' ->> test.n('konu')::text$$, 'kalkti');
select test.sahne();
delete from public.konu_esleme;
select test.ol('deniz');
select test.deger('eşlemesi yoksa aynı adlı konuya bakılır', $$select test.hal('elif') -> 'uyum' ->> test.n('konu')::text$$, 'ayni');
