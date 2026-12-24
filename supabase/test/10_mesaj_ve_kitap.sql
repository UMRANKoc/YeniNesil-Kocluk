-- Yanıt sözü, geri çekme, ek, duyuru; kitaptaki testler ve programla eşlenmesi.

create table test.not_ (ad text primary key, id uuid);
grant select, insert on test.not_ to authenticated;
create function test.n(p text) returns uuid language sql stable security definer as $$ select id from test.not_ where ad = p $$;
insert into test.not_
select 'kutu', id from public.yazisma where ogrenci_id = test.k('elif') and veli_id is null
union all select 'kutu_sevgi', id from public.yazisma where ogrenci_id = test.k('elif') and veli_id = test.k('sevgi')
union all select 'kutu_murat', id from public.yazisma where ogrenci_id = test.k('elif') and veli_id = test.k('murat')
union all select 'kutu_kerem', id from public.yazisma where ogrenci_id = test.k('kerem') and veli_id is null
union all select 'soru', m.id from public.mesaj m join public.yazisma y on y.id = m.yazisma_id where y.ogrenci_id = test.k('elif') and y.veli_id is null
union all select 'soru_kerem', m.id from public.mesaj m join public.yazisma y on y.id = m.yazisma_id where y.ogrenci_id = test.k('kerem') and y.veli_id is null
union all select x, gen_random_uuid() from unnest(array['m1', 'm2', 'm3', 'm4']) x;
grant execute on all functions in schema test to anon, authenticated;

-- 1. Yanıt süresi ve arama sözü: tasarımdaki örnekler. 1 Ocak 2027 Cuma tatil.
create function test.gun(p timestamptz) returns text language sql as $$ select to_char(p at time zone 'Europe/Istanbul', 'YYYY-MM-DD HH24:MI') $$;
select test.deger('yanıt: ' || an, format('select test.gun(gizli.en_gec_yanit(%L))', an || '+03'), son) from (values
  ('2026-12-24 08:50', '2026-12-24 18:00'), ('2026-12-24 22:40', '2026-12-25 18:00'), ('2026-12-25 16:00', '2026-12-28 16:00'),
  ('2026-12-26 11:00', '2026-12-28 18:00'), ('2026-12-31 15:00', '2027-01-04 15:00'), ('2026-12-23 14:10', '2026-12-24 14:10'),
  ('2026-12-24 09:00', '2026-12-25 09:00'), ('2027-01-01 10:00', '2027-01-04 18:00')) x (an, son);
select test.deger('arama: ' || an, format('select test.gun(gizli.arama_sozu(%L))', an || '+03'), son) from (values
  ('2026-12-24 10:40', '2026-12-24 18:00'), ('2026-12-24 17:00', '2026-12-25 12:00'), ('2026-12-26 09:00', '2026-12-28 12:00'),
  ('2026-12-31 20:00', '2027-01-04 12:00')) x (an, son);
select test.ol('deniz');
select test.yetkisiz('koç tatil ekleyemez', $$insert into public.tatil values ('2027-05-01', 'x')$$);
select test.ol('yonetici');
select test.olur('yönetici tatil ekler', $$insert into public.tatil values ('2027-04-23', 'Tatil')$$);

-- 2. Mesaj kuralları
select test.ol('elif');
insert into public.mesaj (id, yazisma_id, govde) values (test.n('m1'), test.n('kutu'), 'Anlamadım');
select test.yetkisiz('sözü kendi yazamaz', $$insert into public.mesaj (yazisma_id, govde, yanit_son_at) values (test.n('kutu'), 'x', now())$$);
select test.yetkisiz('koç şablonunu kullanamaz', $$insert into public.mesaj (yazisma_id, govde, sablon) values (test.n('kutu'), 'x', 'kutlama')$$);
select test.yetkisiz('"yanıt sayılmaz" diyemez', $$insert into public.mesaj (yazisma_id, govde, yanit_sayilmaz) values (test.n('kutu'), 'x', true)$$);
select test.olur('sorum yanıtlanmadı', $$insert into public.mesaj (yazisma_id, govde, yanitlanmayan_id) values (test.n('kutu'), 'x', test.n('soru'))$$);
select test.yetkisiz('başka yazışmanın mesajına bağlanamaz', $$insert into public.mesaj (yazisma_id, govde, yanitlanmayan_id) values (test.n('kutu'), 'x', test.n('soru_kerem'))$$);
select test.sahne();
select test.deger('öğrencinin mesajına söz yazılır', $$select (yanit_son_at = gizli.en_gec_yanit(gonderildi_at))::text from public.mesaj where id = test.n('m1')$$, 'true');
select test.deger('mesaj başına bir kez', $$select count(*)::text from pg_constraint where conrelid = 'public.mesaj'::regclass and contype = 'u' and pg_get_constraintdef(oid) like '%yanitlanmayan_id%'$$, '1');
select test.ol('kerem');
select test.yetkisiz('başkasının kutusunda genel hata', $$insert into public.mesaj (yazisma_id, govde, sablon) values (test.n('kutu'), 'x', 'odev_uyarisi')$$);

select test.ol('deniz');
insert into public.mesaj (id, yazisma_id, govde) values (test.n('m2'), test.n('kutu'), 'Yanlış kişiye yazdım');
select test.deger('koçun mesajında söz olmaz', $$select yanit_son_at::text from public.mesaj where id = test.n('m2')$$, null);
select test.ret('ödev uyarısı önce öğrenciye', $$insert into public.mesaj (yazisma_id, govde, sablon) values (test.n('kutu_sevgi'), 'x', 'odev_uyarisi')$$);
select test.olur('öğrenciye haber gider', $$insert into public.mesaj (yazisma_id, govde, sablon) values (test.n('kutu'), 'x', 'odev_uyarisi')$$);
select test.olur('sonra veliye', $$insert into public.mesaj (yazisma_id, govde, sablon) values (test.n('kutu_sevgi'), 'x', 'odev_uyarisi')$$);
select test.olur('öbür veliye de', $$insert into public.mesaj (yazisma_id, govde, sablon) values (test.n('kutu_murat'), 'x', 'odev_uyarisi')$$);
select test.ret('ikinci uyarı yeni haber ister', $$insert into public.mesaj (yazisma_id, govde, sablon) values (test.n('kutu_sevgi'), 'x', 'odev_uyarisi')$$);

-- 3. Düzeltme ve geri çekme
select test.olur('koç düzeltir', $$update public.mesaj set govde = 'Düzeltildi' where id = test.n('m2')$$);
select test.olur('bir daha düzeltir', $$update public.mesaj set govde = 'Yine düzeltildi' where id = test.n('m2')$$);
select test.yetkisiz('koç öğrencinin mesajını geri çekemez', $$select public.mesaj_geri_cek(test.n('m1'))$$);
select test.ol('elif');
select test.deger('öbür taraf ilk hâlini görür', $$select public.mesaj_ilk_hali(test.n('m2'))$$, 'Yanlış kişiye yazdım');
select test.yetkisiz('öğrenci geri çekemez', $$select public.mesaj_geri_cek(test.n('m1'))$$);
select test.ol('sevgi');
select test.deger('veli öğrenci yazışmasının ilk hâlini göremez', $$select public.mesaj_ilk_hali(test.n('m2'))$$, null);
select test.ol('mine');
select test.yetkisiz('öbür koç geri çekemez', $$select public.mesaj_geri_cek(test.n('m2'))$$);
select test.ol('deniz');
select test.olur('koç dosya ekler', $$insert into public.mesaj_eki (mesaj_id, sira, tur, boyut) values (test.n('m2'), 1, 'pdf', 5000)$$);
select test.olur('koç geri çeker', $$select public.mesaj_geri_cek(test.n('m2'))$$);
select test.ret('geri çekilen düzeltilemez', $$update public.mesaj set govde = 'x' where id = test.n('m2')$$);
select test.yetkisiz('geri çekilene dosya eklenemez', $$insert into public.mesaj_eki (mesaj_id, sira, tur, boyut) values (test.n('m2'), 2, 'pdf', 5000)$$);
select test.ol('elif');
select test.deger('yerinde yalnız geri çekildiği yazar', $$select govde from public.mesaj where id = test.n('m2')$$, 'Bu mesaj geri çekildi.');
select test.deger('ilk hâli de kapanır', $$select public.mesaj_ilk_hali(test.n('m2'))$$, null);
select test.satir('eki de kapanır', $$select 1 from public.mesaj_eki where mesaj_id = test.n('m2')$$, 0);
select test.yetkisiz('koçun mesajına dosya ekleyemez', $$insert into public.mesaj_eki (mesaj_id, sira, tur, boyut) select id, 2, 'pdf', 10 from public.mesaj where gonderen_id = test.k('deniz') and geri_cekildi_at is null limit 1$$);
select test.olur('kendi mesajına ekler', $$insert into public.mesaj_eki (mesaj_id, sira, tur, boyut) values (test.n('m1'), 1, 'jpg', 5000)$$);
select test.sahne();
select test.satir('yazılan her hâl kayıtta', $$select 1 from gizli.mesaj_gecmisi where mesaj_id = test.n('m2')$$, 3);
update public.mesaj set gonderildi_at = now() - interval '16 minutes' where id = test.n('m1');
select test.ol('elif');
select test.ret('15 dakikadan sonra düzeltilemez', $$update public.mesaj set govde = 'x' where id = test.n('m1')$$);

-- 4. Konuşma isteği
select test.yetkisiz('öğrenci koç adına istek açamaz', $$insert into public.konusma_istegi (ogrenci_id, koctan) values (test.k('elif'), true)$$);
select test.ol('deniz');
select test.olur('koç "bugün görüşeceğim" der', $$insert into public.konusma_istegi (ogrenci_id, koctan) values (test.k('elif'), true)$$);
select test.yetkisiz('koç öğrenci adına istek açamaz', $$insert into public.konusma_istegi (ogrenci_id) values (test.k('elif'))$$);
select test.yetkisiz('başka koçun öğrencisine açamaz', $$insert into public.konusma_istegi (ogrenci_id, koctan) values (test.k('toprak'), true)$$);
select test.deger('sözü aynı gündür', $$select ((soz_at at time zone 'Europe/Istanbul')::date = gizli.bugun())::text from public.konusma_istegi where koctan$$, 'true');
select test.yetkisiz('söz sonradan değişmez', 'update public.konusma_istegi set soz_at = now()');

-- 5. Duyuru
select test.sahne();
update public.ogrenci set dershane = true where id = test.k('elif');
update public.ogrenci set dershane = false where id = test.k('kerem');
select test.ol('deniz');
select test.deger('önizleme sayısı', $$select public.duyuru_sayisi('veli') || ' ' || public.duyuru_sayisi('veli', 'dershaneli') || ' ' || public.duyuru_sayisi('ogrenci', 'dershanesiz')$$, '3 2 1');
select test.deger('gönderilen sayı aynı', $$select public.duyuru_gonder('veli', 'dershaneli', 'Yalnız dershaneliler')::text$$, '2');
select test.yetkisiz('duyuru elle eklenemez', $$insert into public.duyuru (kime, govde) values ('veli', 'x')$$);
select test.yetkisiz('alıcı elle eklenemez', $$insert into public.duyuru_alici select id, test.k('hakan'), test.k('toprak') from public.duyuru limit 1$$);
select test.ol('sevgi');
select test.satir('alan görür', $$select 1 from public.duyuru where govde = 'Yalnız dershaneliler'$$, 1);
select test.satir('öbür alıcıları görmez', $$select 1 from public.duyuru_alici where hesap_id <> test.k('sevgi')$$, 0);
select test.ol('nur');
select test.satir('almayan görmez', $$select 1 from public.duyuru where govde = 'Yalnız dershaneliler'$$, 0);
select test.ol('elif');
select test.satir('öğrenci veli duyurusunu görmez', $$select 1 from public.duyuru where kime = 'veli'$$, 0);
select test.ol('mine');
select test.satir('öbür koç görmez', $$select 1 from public.duyuru where koc_id <> test.k('mine')$$, 0);
select test.ret('alacak kimse yoksa gitmez', $$select public.duyuru_gonder('veli', 'dershaneli', 'x')$$);
select test.deger('izin vermemiş 18 yaş velisi sayılmaz', $$select public.duyuru_sayisi('veli')::text$$, '1');

-- 6. Kitaptaki testler
select test.sahne();
insert into public.kitap_test (kitap_id, sira, ad, soru_sayisi, konu_id)
select ok.kitap_id, n, 'Test ' || n, 12, (select konu_id from public.ana_kitap where ogrenci_id = test.k('elif'))
from public.ogrenci_kitap ok, generate_series(2, 8) n where ok.ogrenci_id = test.k('elif') and ok.kitap_id is not null;
insert into test.not_
select 't' || t.sira, t.id from public.kitap_test t join public.ogrenci_kitap ok on ok.kitap_id = t.kitap_id where ok.ogrenci_id = test.k('elif')
union all select 'kitap', id from public.ogrenci_kitap where ogrenci_id = test.k('elif') and kitap_id is not null
union all select 'yazilan', id from public.ogrenci_kitap where ogrenci_id = test.k('elif') and kitap_id is null
union all select 'konu', konu_id from public.ana_kitap where ogrenci_id = test.k('elif')
union all select 'yks_testi', t.id from public.kitap_test t join public.ogrenci_kitap ok on ok.kitap_id = t.kitap_id where ok.ogrenci_id = test.k('toprak')
union all (select 'g' || row_number() over (order by g.gun), g.id from public.gorev g join public.haftalik_program p on p.id = g.program_id
  where g.ogrenci_id = test.k('elif') and p.hafta_basi = date_trunc('week', gizli.bugun())::date)
union all (select 'taslak_gorev', g.id from public.gorev g join public.haftalik_program p on p.id = g.program_id
  where g.ogrenci_id = test.k('elif') and p.gonderildi_at is null limit 1);
update public.gorev set kitap_test_id = test.n('t2') where id = test.n('g1');
update public.gorev set kitap_test_id = test.n('t3') where id = test.n('g2');
update public.gorev set kitap_test_id = test.n('t4'), soru_sayisi = 5 where id = test.n('g3');
update public.gorev set kitap_test_id = test.n('t5') where id = test.n('taslak_gorev');

select test.ol('elif');
insert into public.gorev_isareti (gorev_id, ogrenci_id, durum, yanlis, bos) values (test.n('g1'), test.k('elif'), 'yapildi', 2, 1);
select test.deger('programdaki sonuç kitaba işlenir', $$select durum || dogru from public.ogrenci_testi where kitap_test_id = test.n('t2')$$, 'yapildi9');
update public.gorev_isareti set yanlis = 3 where gorev_id = test.n('g1');
select test.deger('düzeltilen de işlenir', $$select dogru::text from public.ogrenci_testi where kitap_test_id = test.n('t2')$$, '8');
insert into public.ogrenci_testi (ogrenci_id, kitap_test_id, durum, yanlis, bos) values (test.k('elif'), test.n('t3'), 'yapildi', 1, 1);
select test.deger('kitaba yazılan görevi tamamlar', $$select durum || dogru from public.gorev_isareti where gorev_id = test.n('g2')$$, 'yapildi10');
insert into public.gorev_isareti (gorev_id, ogrenci_id, durum, yanlis, bos) values (test.n('g3'), test.k('elif'), 'yapildi', 1, 0);
select test.deger('testin parçası, testin sonucu sayılmaz', $$select durum || coalesce(dogru::text, '-') from public.ogrenci_testi where kitap_test_id = test.n('t4')$$, 'yapildi-');
delete from public.gorev_isareti where gorev_id = test.n('g3');
select test.satir('işaret geri alınınca kitaptan da kalkar', $$select 1 from public.ogrenci_testi where kitap_test_id = test.n('t4')$$, 0);
insert into public.ogrenci_testi (ogrenci_id, kitap_test_id, durum, yanlis, bos) values (test.k('elif'), test.n('t5'), 'yapildi', 1, 1);
select test.ret('soruyu aşan sonuç', $$update public.ogrenci_testi set yanlis = 12 where kitap_test_id = test.n('t5')$$);
select test.ret('kitabında olmayan test', $$insert into public.ogrenci_testi (ogrenci_id, kitap_test_id, durum) values (test.k('elif'), test.n('yks_testi'), 'onceden')$$);
select test.yetkisiz('kontrol edilmiş ekleyemez', $$insert into public.ogrenci_testi (ogrenci_id, kitap_test_id, durum, kontrol_at) values (test.k('elif'), test.n('t6'), 'yapildi', now())$$);
select test.yetkisiz('başkasına yazamaz', $$insert into public.ogrenci_testi (ogrenci_id, kitap_test_id, durum) values (test.k('kerem'), test.n('t6'), 'yapildi')$$);
select test.olur('atladığını nedeniyle yazar', $$insert into public.ogrenci_testi (ogrenci_id, kitap_test_id, durum, atlama_nedeni) values (test.k('elif'), test.n('t7'), 'atlandi', 'takildim')$$);
select public.onceden_cozdum(test.n('kitap'), test.n('konu'), 5);
select test.deger('önceden çözülen, yazılmış sonuca dokunmaz', $$select string_agg(t.sira || o.durum, ' ' order by t.sira) from public.ogrenci_testi o join public.kitap_test t on t.id = o.kitap_test_id where o.kitap_test_id <> test.n('t1')$$, '2yapildi 3yapildi 4onceden 5yapildi 6onceden 7atlandi');
select public.onceden_cozdum(test.n('kitap'), test.n('konu'), 3);
select test.satir('sayı azaltılınca fazlası kalkar', $$select 1 from public.ogrenci_testi where kitap_test_id = test.n('t6')$$, 0);
select test.yetkisiz('öğrenci planı değiştiremez', $$insert into public.test_plani (ogrenci_id, kitap_test_id, plan_disi) values (test.k('elif'), test.n('t8'), true)$$);
select test.yetkisiz('öğrenci ana kitap seçemez', $$insert into public.ana_kitap select ogrenci_id, id, test.n('kitap') from public.ana_kitap, public.konu limit 1$$);
select public.kitapta_yerimi_hatirlamiyorum(test.n('kitap'));
select test.olur('onaysız kitabın testini düzeltir', $$update public.bekleyen_test set soru_sayisi = 12, yanlis = 3$$);

select test.sahne();
select test.satir('taslak programdaki görev işaretlenmez', $$select 1 from public.gorev_isareti where gorev_id = test.n('taslak_gorev')$$, 0);
select test.satir('hatırlamadığı koça yazılır', $$select 1 from public.ogrenci_kitap where id = test.n('kitap') and yeri_sorulacak$$, 1);
insert into test.not_ select 'bekleyen', id from public.bekleyen_test where ogrenci_id = test.k('elif');
select test.ol('deniz');
select test.olur('koç kontrol eder', $$update public.ogrenci_testi set kontrol_at = now() where kitap_test_id = test.n('t2')$$);
select test.ret('kitap onaylanmadan test işlenmez', $$select public.bekleyen_testi_isle(test.n('bekleyen'), test.n('t8'))$$);
insert into public.kitap (id, ders_id, ad, yayinevi, basim_yili, sinif, program) select test.n('m3'), ders_id, 'Dershane kitabı', 'Örnek', 2026, '8', '2018' from public.kitap limit 1;
insert into public.kitap_test (id, kitap_id, sira, ad, soru_sayisi) values (test.n('m4'), test.n('m3'), 1, 'Test 3', 12);
update public.ogrenci_kitap set kitap_id = test.n('m3'), durum = 'onayli' where id = test.n('yazilan');
select test.olur('onaydan sonra işlenir', $$select public.bekleyen_testi_isle(test.n('bekleyen'), test.n('m4'))$$);
select test.deger('... sonuç taşınır', $$select dogru::text from public.ogrenci_testi where kitap_test_id = test.n('m4')$$, '8');
select test.satir('... bekleyen kalkar', $$select 1 from public.bekleyen_test where id = test.n('bekleyen')$$, 0);
select test.ol('elif');
select test.ret('kontrol edilen değişmez', $$update public.ogrenci_testi set yanlis = 0 where kitap_test_id = test.n('t2')$$);
select test.ret('kontrol edilen silinmez', $$delete from public.ogrenci_testi where kitap_test_id = test.n('t2')$$);
update public.gorev_isareti set yanlis = 0 where gorev_id = test.n('g1');
select test.deger('programdan da değişmez', $$select yanlis::text from public.ogrenci_testi where kitap_test_id = test.n('t2')$$, '3');

-- 7. Programla kitap arasında sonuç kaybolmaz.
select test.sahne();
update public.ogrenci_testi set kontrol_at = null where ogrenci_id = test.k('elif');
delete from public.gorev_isareti where gorev_id in (test.n('g1'), test.n('g2'), test.n('g3'));
delete from public.ogrenci_testi where ogrenci_id = test.k('elif');
create function test.kitapta(p text) returns text language sql stable security definer as $$
  select durum || coalesce(' ' || dogru, '') from public.ogrenci_testi where kitap_test_id = test.n(p) and ogrenci_id = test.k('elif') $$;
create function test.programda(p text) returns text language sql stable security definer as $$
  select durum || coalesce(' ' || dogru, '') from public.gorev_isareti where gorev_id = test.n(p) $$;
grant execute on all functions in schema test to anon, authenticated;

select test.ol('elif');
insert into public.gorev_isareti (gorev_id, ogrenci_id, durum, yanlis, bos) values (test.n('g1'), test.k('elif'), 'yapildi', 9, 3);
select test.ol('deniz');
update public.gorev_isareti set kontrol_at = now() where gorev_id = test.n('g1');
select test.ol('elif');
select test.ret('programda kontrol edilen, kitaptan değişmez', $$update public.ogrenci_testi set yanlis = 0 where kitap_test_id = test.n('t2')$$);
select test.ret('... silinmez', $$delete from public.ogrenci_testi where kitap_test_id = test.n('t2')$$);

insert into public.ogrenci_testi (ogrenci_id, kitap_test_id, durum, yanlis, bos) values (test.k('elif'), test.n('t4'), 'yapildi', 2, 1);
insert into public.gorev_isareti (gorev_id, ogrenci_id, durum, yanlis, bos) values (test.n('g3'), test.k('elif'), 'yapildi', 1, 0);
select test.deger('testin parçası, bütün sonucu silmez', $$select test.kitapta('t4')$$, 'yapildi 9');
delete from public.gorev_isareti where gorev_id = test.n('g3');
select test.deger('işareti kalkınca da kalır', $$select test.kitapta('t4')$$, 'yapildi 9');

insert into public.ogrenci_testi (ogrenci_id, kitap_test_id, durum, yanlis, bos) values (test.k('elif'), test.n('t3'), 'yapildi', 1, 1);
update public.ogrenci_testi set durum = 'sonucsuz', yanlis = null, bos = null where kitap_test_id = test.n('t3');
select test.deger('hatırlamıyorum: görev yapıldı, sonuçsuz', $$select test.programda('g2')$$, 'yapildi');
update public.ogrenci_testi set durum = 'atlandi' where kitap_test_id = test.n('t3');
select test.deger('atlandı denince görevin işareti kalkar', $$select test.programda('g2')$$, null);
update public.ogrenci_testi set durum = 'yapildi', yanlis = 0, bos = 0 where kitap_test_id = test.n('t3');
select test.deger('yeniden yapılınca döner', $$select test.programda('g2')$$, 'yapildi 12');
delete from public.ogrenci_testi where kitap_test_id = test.n('t3');
select test.deger('silinince işaret de kalkar', $$select test.programda('g2')$$, null);

-- Aynı test iki görevde: düzeltme yalnız yapılmış olana gider.
select test.sahne();
update public.gorev set kitap_test_id = test.n('t3'), soru_sayisi = 12 where id = test.n('g3');
select test.ol('elif');
insert into public.gorev_isareti (gorev_id, ogrenci_id, durum, yanlis, bos) values (test.n('g2'), test.k('elif'), 'yapildi', 2, 2);
update public.ogrenci_testi set yanlis = 1 where kitap_test_id = test.n('t3');
select test.deger('düzeltme doğru göreve gider', $$select test.programda('g2') || ', ' || coalesce(test.programda('g3'), 'işaretsiz')$$, 'yapildi 9, işaretsiz');

-- Yarım kalan devredildi, yenisi bitti: eskisine dokunmak sonucu bozmaz.
select test.sahne();
update public.gorev_isareti set durum = 'yarim', yanlis = null, bos = null where gorev_id = test.n('g2');
update public.gorev set onceki_id = test.n('g2'), devir_sayisi = 1 where id = test.n('g3');
select test.ol('elif');
insert into public.gorev_isareti (gorev_id, ogrenci_id, durum, yanlis, bos) values (test.n('g3'), test.k('elif'), 'yapildi', 1, 1);
select test.ol('deniz');
update public.gorev_isareti set kontrol_at = now() where gorev_id = test.n('g2');
update public.gorev_isareti set durum = 'yapilmadi' where gorev_id = test.n('g2');
select test.deger('eski göreve dokunmak yeni sonucu bozmaz', $$select test.kitapta('t3')$$, 'yapildi 10');

-- Ortak kitaplık
select test.ol('deniz', 'aal1');
select test.satir('ikinci adımsız koç takvimi de görmez', 'select 1 from public.tatil', 0);
select test.ol('deniz');
create function pg_temp.dene(p text) returns text language plpgsql as $$
begin
  execute p; return 'oldu';
exception when foreign_key_violation or raise_exception then return 'engellendi'; end $$;
select test.deger('sonucu olan test silinmez', $$select pg_temp.dene('delete from public.kitap_test where id = test.n(''yks_testi'')')$$, 'engellendi');
select test.deger('kitabı da silinmez', $$select pg_temp.dene('delete from public.kitap where id = (select kitap_id from public.kitap_test where id = test.n(''yks_testi''))')$$, 'engellendi');
select test.deger('soru sayısı değişmez', $$select pg_temp.dene('update public.kitap_test set soru_sayisi = 1 where id = test.n(''yks_testi'')')$$, 'engellendi');
select test.deger('adı düzeltilir', $$select pg_temp.dene('update public.kitap_test set ad = ''Test 1a'' where id = test.n(''yks_testi'')')$$, 'oldu');
