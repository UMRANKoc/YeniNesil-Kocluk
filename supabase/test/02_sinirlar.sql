-- Aynı öğrencinin içinde kalan sınırlar: velinin görmemesi gerekenler, taslaklar, süreler, roller.

create function test.hafta(p int) returns date language sql stable as $$ select date_trunc('week', (now() at time zone 'Europe/Istanbul')::date)::date + 7 * p $$;
create table test.not_ (ad text primary key, id uuid);
create function test.n(p text) returns uuid language sql stable security definer as $$ select id from test.not_ where ad = p $$;
insert into test.not_
select 'taslak', id from public.haftalik_program where ogrenci_id = test.k('elif') and hafta_basi = test.hafta(1)
union all select 'taslak_gorev', min(g.id::text)::uuid from public.gorev g join public.haftalik_program p on p.id = g.program_id where p.ogrenci_id = test.k('elif') and p.hafta_basi = test.hafta(1)
union all select 'yapildi', gorev_id from public.gorev_isareti where ogrenci_id = test.k('elif') and durum = 'yapildi'
union all select 'yapilmadi', gorev_id from public.gorev_isareti where ogrenci_id = test.k('elif') and durum = 'yapilmadi'
union all select 'gorev', min(g.id::text)::uuid from public.gorev g join public.haftalik_program p on p.id = g.program_id where p.ogrenci_id = test.k('elif') and p.hafta_basi = test.hafta(0)
union all select 'kerem_gorev', min(g.id::text)::uuid from public.gorev g join public.haftalik_program p on p.id = g.program_id where p.ogrenci_id = test.k('kerem') and p.hafta_basi = test.hafta(0)
union all select 'yeni_deneme', id from public.deneme where ogrenci_id = test.k('elif') and ad = 'Yeni deneme'
union all select 'eski_deneme', id from public.deneme where ogrenci_id = test.k('elif') and ad = 'Eski deneme'
union all select 'yoklama', id from public.yoklama where ogrenci_id = test.k('elif') and id not in (select yoklama_id from public.yoklama_karari)
union all select 'kutu_ogrenci', id from public.yazisma where ogrenci_id = test.k('elif') and veli_id is null
union all select 'kutu_murat', id from public.yazisma where ogrenci_id = test.k('elif') and veli_id = test.k('murat')
union all select 'saat', min(id::text)::uuid from public.uygun_saat where koc_id = test.k('deniz')
union all select 'saat_mine', min(id::text)::uuid from public.uygun_saat where koc_id = test.k('mine')
union all select 'metin', id from public.metin where tur = 'yoklama'
union all select 'ders', d.id from public.ders d where sinav = 'LGS' and ad = 'Matematik'
union all select 'sablon', id from public.sinav_sablonu where ad = 'LGS 2027';
insert into test.not_ select 'gecen_gorev', g.id from public.gorev g join public.haftalik_program p on p.id = g.program_id
  where p.ogrenci_id = test.k('elif') and p.hafta_basi = test.hafta(-1) and not exists (select 1 from public.gorev_isareti i where i.gorev_id = g.id);
grant execute on all functions in schema test to anon, authenticated;

-- ---------------------------------------------------------------- veli
select test.ol('sevgi');
select test.deger('veli yalnız açılmış denemeyi görür', 'select string_agg(ad, '','') from public.deneme', 'Eski deneme');
select test.satir('veli bekleyen denemenin derslerini görmez', $$select 1 from public.deneme_ders where deneme_id = test.n('yeni_deneme')$$, 0);
select test.satir('veli bekleyen denemenin eksiklerini görmez', $$select 1 from public.deneme_eksigi where deneme_id = test.n('yeni_deneme')$$, 0);
select test.satir('veli bekleyen denemenin netini görmez', $$select 1 from public.deneme_neti where deneme_id = test.n('yeni_deneme')$$, 0);
select test.deger('açılmış denemenin neti doğru', $$select net::text from public.deneme_neti where deneme_id = test.n('eski_deneme')$$, '13.00');
select test.deger('veli 3 saati dolmamış açıklamayı görmez', 'select string_agg(govde, '','') from public.koc_aciklamasi', 'Eski açıklama');
select test.satir('veli öğrencinin koçla yazışmasını ve öbür velininkini görmez', 'select 1 from public.mesaj', 1);
select test.satir('veli yalnız kendi görüşmesini görür', 'select 1 from public.randevu', 1);
select test.satir('veli öğrencinin kullanıcı adını görmez', $$select 1 from public.giris_bilgisi where hesap_id <> test.k('sevgi')$$, 0);
select test.deger('veli geçen haftanın sayılarını görür', $$select concat_ws('/', planlanan, yapilan, sonucu_girilmedi, yarim, devredilen, cikarilan, mazeretli, islenmeyen, bekleyen) from public.veli_haftalik_ozet(test.k('elif'), test.hafta(-1)) where acildi$$,
  case when now() >= (test.hafta(0) + time '18:00') at time zone 'Europe/Istanbul' then '3/0/1/0/0/0/0/0/2' end);
select test.deger('süren haftanın sayıları veliye kapalı', $$select concat_ws('/', acildi, planlanan, yapilan, bekleyen) from public.veli_haftalik_ozet(test.k('elif'), test.hafta(0))$$, 'f/3');
select test.satir('veli gönderilmemiş haftayı görmez', $$select 1 from public.veli_haftalik_ozet(test.k('elif'), test.hafta(1))$$, 0);
select test.satir('veli süren haftanın planını görür', $$select 1 from public.veli_haftalik_plan(test.k('elif'), test.hafta(0))$$, 3);
select test.satir('veli taslak planı görmez', $$select 1 from public.veli_haftalik_plan(test.k('elif'), test.hafta(1))$$, 0);
select test.satir('veli başka çocuğun özetini açamaz', $$select 1 from public.veli_haftalik_ozet(test.k('kerem'), test.hafta(-1))$$, 0);
select test.satir('veli başka çocuğun planını açamaz', $$select 1 from public.veli_haftalik_plan(test.k('kerem'), test.hafta(0))$$, 0);
select test.ret('veli yoklama okuyamaz', $$select * from public.yoklama_oku(test.n('yoklama'))$$);
select test.ret('veli denemeyi erken açamaz', $$update public.deneme set veliye_acik_at = now()$$);
select test.ret('veli bekleyen denemeyi paylaşımla açamaz', $$select 1 / (select count(*) from public.deneme where id = test.n('yeni_deneme'))::int from (select public.deneme_paylas(test.n('yeni_deneme'))) x where exists (select 1 from public.deneme where id = test.n('yeni_deneme'))$$);
select test.ret('veli öğrencinin kutusuna yazamaz', $$insert into public.mesaj (yazisma_id, govde) values (test.n('kutu_ogrenci'), 'x')$$);
select test.ret('veli öbür velinin kutusuna yazamaz', $$insert into public.mesaj (yazisma_id, govde) values (test.n('kutu_murat'), 'x')$$);
select test.ret('veli başkası adına yazamaz', $$insert into public.mesaj (yazisma_id, gonderen_id, govde) select id, test.k('deniz'), 'x' from public.yazisma$$);
select test.olur('veli koça yazar', $$insert into public.mesaj (yazisma_id, govde) select id, 'Merhaba' from public.yazisma$$);
select test.ret('veli başka çocuk için kutu açamaz', $$select public.yazisma_ac(test.k('kerem'))$$);
select test.ret('veli başka çocuk için randevu alamaz', $$select public.randevu_al(test.n('saat'), test.k('kerem'))$$);
select test.ret('veli başka koçun saatini alamaz', $$select public.randevu_al(test.n('saat_mine'), test.k('elif'))$$);
select test.olur('veli randevu alır', $$select public.randevu_al(test.n('saat'), test.k('elif'))$$);
select test.ret('dolu saat ikinci kez alınamaz', $$select public.randevu_al(test.n('saat'), test.k('elif'))$$);
select test.ret('veli başkasının iznini geri alamaz', $$select public.riza_geri_al(test.k('kerem'), 'hesap_acma')$$);
select test.ol('sema');
select test.satir('18 yaşını doldurmuş öğrenci izin vermeden veli görmez', 'select 1 from public.ogrenci', 0);
select test.satir('... denemesini de görmez', 'select 1 from public.deneme', 0);
select test.ol('irmak');
select test.olur('öğrenci velisine izin verir', $$select public.veliye_izin(test.k('sema'), true)$$);
select test.ol('sema');
select test.satir('izinden sonra veli görür', 'select 1 from public.deneme', 1);

-- ---------------------------------------------------------------- öğrenci
select test.ol('elif');
select test.satir('öğrenci taslak programı görmez', $$select 1 from public.haftalik_program where id = test.n('taslak')$$, 0);
select test.satir('öğrenci taslak görevi görmez', $$select 1 from public.gorev where program_id = test.n('taslak')$$, 0);
select test.satir('öğrenci taslağın günlerini görmez', $$select 1 from public.program_gunu where program_id = test.n('taslak')$$, 0);
select test.satir('öğrenci veli yazışmasını görmez', 'select 1 from public.yazisma', 1);
select test.satir('öğrenci veli görüşmesini görmez', 'select 1 from public.randevu', 1);
select test.satir('öğrenci onaysız konuyu görmez', $$select 1 from public.konu where onay_at is null$$, 0);
select test.satir('öğrenci başkasının kampını görmez', 'select 1 from public.kamp', 1);
select test.olur('öğrenci kendi görevini işaretler', $$insert into public.gorev_isareti (gorev_id, ogrenci_id, durum, yanlis, bos) values (test.n('gorev'), test.k('elif'), 'yapildi', 2, 1)$$);
select test.deger('doğru sayısını site hesaplar', $$select dogru::text from public.gorev_isareti where gorev_id = test.n('gorev')$$, '9');
select test.ret('fazla yanlış girilemez', $$update public.gorev_isareti set yanlis = 13 where gorev_id = test.n('gorev')$$);
select test.ret('öğrenci başkasının görevini kendi adına işaretleyemez', $$insert into public.gorev_isareti (gorev_id, ogrenci_id, durum) values (test.n('kerem_gorev'), test.k('elif'), 'yapildi')$$);
select test.ret('öğrenci işareti başka göreve taşıyamaz', $$update public.gorev_isareti set gorev_id = test.n('kerem_gorev') where gorev_id = test.n('gorev')$$);
select test.ret('öğrenci taslak görevi işaretleyemez', $$insert into public.gorev_isareti (gorev_id, ogrenci_id, durum) values (test.n('taslak_gorev'), test.k('elif'), 'yapildi')$$);
select test.ret('öğrenci mazeret yazamaz', $$update public.gorev_isareti set durum = 'mazeretli'$$);
select test.ret('öğrenci kontrol edildi yazamaz', $$update public.gorev_isareti set kontrol_at = now()$$);
select test.ret('öğrenci görevini silemez', $$delete from public.gorev$$);
select test.ret('öğrenci görevini değiştiremez', $$update public.gorev set soru_sayisi = 1$$);
select test.ret('öğrenci görev devredemez', $$select public.gorev_devret(test.n('gecen_gorev'), test.hafta(0) + 6)$$);
select test.ret('öğrenci rolünü değiştiremez', $$update public.hesap set rol = 'yonetici'$$);
select test.ret('öğrenci koçunu değiştiremez', $$update public.ogrenci set koc_id = test.k('mine')$$);
select test.ret('öğrenci koç onayını yazamaz', $$update public.ogrenci set koc_onayi_at = now()$$);
select test.ret('öğrenci hesap kapatamaz', $$select public.hesap_kapat(test.k('kerem'))$$);
select test.ret('öğrenci bağlantı üretemez', $$select * from public.davet_uret(test.k('kerem'))$$);
select test.ret('öğrenci deneme saatini erteleyemez', $$update public.deneme set veliye_acik_at = now() + interval '1 year'$$);
select test.ret('öğrenci denemeyi saklı ekleyemez', $$insert into public.deneme (ogrenci_id, sablon_id, ad, tarih, veliye_acik_at) values (test.k('elif'), test.n('sablon'), 'x', gizli.bugun(), now() + interval '1 year')$$);
select test.ret('öğrenci denemeyi silemez', $$update public.deneme set silindi_at = now()$$);
select test.olur('öğrenci veliye açılmış neti düzeltir', $$update public.deneme_ders set dogru = 15, bos = 2 where deneme_id = test.n('eski_deneme')$$);
select test.satir('... izi kalır', $$select 1 from public.deneme_duzeltmesi where deneme_id = test.n('eski_deneme') and eski = '13.00' and yeni = '14.00' and veli_gorur$$, 1);
select test.olur('öğrenci yeni denemesini düzeltir', $$update public.deneme_ders set dogru = 15, bos = 2 where deneme_id = test.n('yeni_deneme')$$);
select test.olur('öğrenci deneme girer', $$select public.deneme_kaydet(test.k('elif'), test.n('sablon'), 'Üçüncü deneme', gizli.bugun(), jsonb_build_array(jsonb_build_object('ders_id', test.n('ders'), 'dogru', 10, 'yanlis', 5, 'bos', 5)))$$);
select test.ret('öğrenci başkasına deneme giremez', $$select public.deneme_kaydet(test.k('kerem'), test.n('sablon'), 'x', gizli.bugun(), jsonb_build_array(jsonb_build_object('ders_id', test.n('ders'), 'dogru', 10, 'yanlis', 5, 'bos', 5)))$$);
select test.ret('soru sayısı tutmayan deneme girilemez', $$select public.deneme_kaydet(test.k('elif'), test.n('sablon'), 'x', gizli.bugun(), jsonb_build_array(jsonb_build_object('ders_id', test.n('ders'), 'dogru', 10, 'yanlis', 5, 'bos', 6)))$$);
select test.ret('öğrenci koçun baktığını yazamaz', $$update public.baslangic_yaniti set koc_bakti_at = now()$$);
select test.olur('izin varken yoklama gider', $$insert into public.yoklama (ogrenci_id, hafta_basi, uyku, stres, odak, motivasyon) values (test.k('elif'), test.hafta(0), 1, 2, 3, 4)$$);
select test.olur('öğrenci yeni denemesini veliyle paylaşır', $$select public.deneme_paylas(test.n('yeni_deneme'))$$);
select test.olur('öğrenci velinin ekranını önizler', $$select 1 from public.veli_haftalik_plan(test.k('elif'), test.hafta(0))$$);
select test.ol('sevgi');
select test.satir('paylaşılan deneme veliye açılır', $$select 1 from public.deneme where ad = 'Yeni deneme'$$, 1);
select test.satir('24 saati dolmayan üçüncü deneme görünmez', $$select 1 from public.deneme where ad = 'Üçüncü deneme'$$, 0);
select test.olur('veli yoklama iznini geri alır', $$select public.riza_geri_al(test.k('elif'), 'yoklama')$$);
select test.ol('elif');
select test.ret('izin yokken yoklama gitmez', $$insert into public.yoklama (ogrenci_id, hafta_basi, uyku, stres, odak, motivasyon) values (test.k('elif'), test.hafta(1), 1, 2, 3, 4)$$);

select test.ol('deniz');
select test.yetkisiz('izin geri alınınca koç eski yanıtı da okuyamaz', $$select * from public.yoklama_oku(test.n('yoklama'))$$);
select test.satir('... listede de görmez', $$select 1 from public.yoklama_bekleyen() where ogrenci_id = test.k('elif')$$, 0);
select test.ol('sevgi');
select test.olur('veli izni yeniden verir', $$select public.riza_ver(test.k('elif'), test.n('metin'))$$);

-- ---------------------------------------------------------------- koç
select test.ol('deniz', 'aal1');
select test.satir('ikinci adımı geçmeyen koç hiçbir öğrenciyi görmez', 'select 1 from public.ogrenci', 0);
select test.ret('... bağlantı da üretemez', $$select * from public.davet_uret(test.k('elif'))$$);
select test.ol('yonetici', 'aal1');
select test.satir('ikinci adımı geçmeyen yönetici hiçbir hesabı görmez', 'select 1 from public.hesap', 0);
select test.ol('deniz');
select test.ret('koç yoklamayı kayıtsız okuyamaz', $$select * from public.yoklama$$);
select test.olur('koç yoklamayı kayda geçerek okur', $$select * from public.yoklama_oku(test.n('yoklama'))$$);
select test.ol('mine');
select test.ret('başka koç yoklamayı okuyamaz', $$select * from public.yoklama_oku(test.n('yoklama'))$$);
select test.ret('başka koç hesap kapatamaz', $$select public.hesap_kapat(test.k('elif'))$$);
select test.ret('başka koç veli hesabını kapatamaz', $$select public.hesap_kapat(test.k('sevgi'))$$);
select test.ret('başka koç veliyi kendi öğrencisine bağlayamaz', $$select public.veli_bagla(test.k('sevgi'), test.k('toprak'))$$);
select test.ret('başka koç bağlantı üretemez', $$select * from public.davet_uret(test.k('elif'))$$);
select test.ret('koç yönetici için bağlantı üretemez', $$select * from public.davet_uret(test.k('yonetici'))$$);
select test.ret('koç öğrenciyi kendine alamaz', $$select public.koc_ata(test.k('elif'), test.k('mine'))$$);
select test.ret('koç başka koçun kitabını değiştiremez', $$update public.kitap set ad = 'x'$$);
select test.ret('koç konu onaylayamaz', $$update public.konu set onay_at = now(), onaylayan = 'x'$$);
select test.ret('koç fiyat değiştiremez', $$insert into public.paket_fiyati (paket_id, tutar_kurus) select id, 1 from public.paket$$);
select test.ol('deniz');
select test.ret('koç programı RPC dışında gönderemez', $$update public.haftalik_program set gonderildi_at = now()$$);
select test.olur('koç programı gönderir', $$select public.program_gonder(test.n('taslak'))$$);
select test.olur('koç açılmamış programı geri alır', $$select public.program_geri_al(test.n('taslak'))$$);
select test.ret('başlanan görev değiştirilemez', $$update public.gorev set soru_sayisi = 5 where id = test.n('yapildi')$$);
select test.ret('günü geçmiş görev taşınamaz', $$update public.gorev set gun = gun + 1 where id = test.n('gecen_gorev')$$);
select test.ret('devir sayısı elle yazılamaz', $$update public.gorev set devir_sayisi = 0$$);
select test.olur('koç geçen haftanın işini devreder', $$select public.gorev_devret(test.n('gecen_gorev'), test.hafta(0) + 6)$$);
select test.ret('aynı iş ikinci kez devredilemez', $$select public.gorev_devret(test.n('gecen_gorev'), test.hafta(0) + 6)$$);
select test.deger('devredilen iş özette ayrı sayılır', $$select concat_ws('/', planlanan, devredilen, bekleyen) from public.veli_haftalik_ozet(test.k('elif'), test.hafta(-1))$$, '3/1/1');
select test.olur('koç mazeret yazar', $$update public.gorev_isareti set durum = 'mazeretli' where gorev_id = test.n('yapilmadi')$$);
select test.olur('koç kontrol eder', $$update public.gorev_isareti set kontrol_at = now() where gorev_id = test.n('gorev')$$);
select test.olur('koç başlangıç yanıtına bakar', $$select public.baslangic_bakildi(test.k('elif'))$$);
select test.ol('elif');
select test.ret('öğrenci mazereti değiştiremez', $$update public.gorev_isareti set durum = 'yapildi' where gorev_id = test.n('yapilmadi')$$);
select test.ret('öğrenci kontrol edileni silemez', $$delete from public.gorev_isareti where gorev_id = test.n('gorev')$$);
select test.olur('öğrenci günlerini değiştirir', $$update public.baslangic_yaniti set gunler = '{1,1,1,1,1,1,0}'$$);
select test.ol('deniz');
select test.satir('değişen yanıta koç yeniden bakar', $$select 1 from public.baslangic_yaniti where ogrenci_id = test.k('elif') and koc_bakti_at is null$$, 1);
select test.sahne();
insert into public.haftalik_program (ogrenci_id, hafta_basi, gonderildi_at) values (test.k('kerem'), test.hafta(-3), now());
insert into public.gorev (program_id, ogrenci_id, gun, tur, ders_id, baslik, sure_dk, neden, devir_sayisi)
select id, ogrenci_id, hafta_basi, 'not', test.n('ders'), 'İki kez devredilmiş', 10, 'x', 2 from public.haftalik_program where hafta_basi = test.hafta(-3);
insert into test.not_ select 'iki_devir', id from public.gorev where baslik = 'İki kez devredilmiş';
select test.ol('deniz');
select test.ret('üçüncü kez devredilemez', $$select public.gorev_devret(test.n('iki_devir'), test.hafta(0) + 6)$$);

-- ---------------------------------------------------------------- yönetici
select test.ol('yonetici');
select test.satir('yönetici yoklamaya bakışı görür', $$select 1 from public.yoklama_goruntuleme where yoklama_id = test.n('yoklama')$$, 1);
select test.ret('yönetici yoklama yanıtını okuyamaz', $$select * from public.yoklama_oku(test.n('yoklama'))$$);
select test.satir('koçun yaptıkları kayda geçti', $$select 1 from public.islem_kaydi where yapan_id = test.k('deniz') and tablo = 'gorev_isareti' and 'kontrol_at' = any (alanlar)$$, 1);
select test.ret('işlem kaydı silinemez', $$delete from public.islem_kaydi$$);
select test.ret('işlem kaydı değiştirilemez', $$update public.islem_kaydi set yapan_id = null$$);
select test.ret('yayımlanmış metin değişmez', $$update public.metin set govde = 'x' where yayin_at is not null$$);
select test.olur('yönetici koç değiştirir', $$select public.koc_ata(test.k('elif'), test.k('mine'))$$);
select test.ol('deniz');
select test.satir('eski koç artık göremez', $$select 1 from public.gorev where ogrenci_id = test.k('elif')$$, 0);
select test.satir('eski koç yazışmayı da göremez', $$select 1 from public.yazisma where ogrenci_id = test.k('elif')$$, 0);
select test.ol('mine');
select test.satir('yeni koç eski koçun notunu göremez', $$select 1 from public.koc_notu where ogrenci_id = test.k('elif')$$, 0);
select test.satir('yeni koç öğrencinin eski koça yazdığını göremez', $$select 1 from public.yazisma where ogrenci_id = test.k('elif')$$, 0);
select test.olur('yeni koç öğrencinin görevlerini görür', $$select 1 from public.gorev where ogrenci_id = test.k('elif')$$);
select test.ol('elif');
select test.ret('öğrenci eski koça yazamaz', $$insert into public.mesaj (yazisma_id, govde) values (test.n('kutu_ogrenci'), 'x')$$);
select test.olur('yeni koç için kutu açar', $$select public.yazisma_ac(test.k('elif'))$$);

-- ---------------------------------------------------------------- ziyaretçi
select test.ol('anon');
select test.satir('liste kapalıyken ziyaretçi fiyat görmez', 'select 1 from public.acik_paketler()', 0);
select test.ret('ziyaretçi özet açamaz', $$select * from public.veli_haftalik_ozet(test.k('elif'), test.hafta(-1))$$);
select test.ol('yonetici');
select test.olur('yönetici listeyi açar', $$update public.ayar set deger = 'true' where anahtar = 'fiyat_listesi_acik'$$);
select test.ol('anon');
select test.deger('ziyaretçi yalnız açık paketi görür', $$select string_agg(ad, ',') from public.acik_paketler()$$, 'Açık');
select test.satir('kodsuz bağlantılı paket açılmaz', $$select 1 from public.baglantili_paket(gen_random_uuid())$$, 0);
