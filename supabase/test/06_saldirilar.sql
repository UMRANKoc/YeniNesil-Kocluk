-- Güvenlik incelemesinde denenip bulunan yollar. Bir daha açılmasınlar.

create table test.not_ (ad text primary key, id uuid);
create function test.n(p text) returns uuid language sql stable security definer as $$ select id from test.not_ where ad = p $$;
create table test.j (jeton text);
grant select, insert on test.j to authenticated;
insert into test.not_
select 'bugun_hafta', id from public.haftalik_program where ogrenci_id = test.k('elif') and hafta_basi = date_trunc('week', gizli.bugun())::date
union all select 'gecen', min(gorev_id::text)::uuid from public.gorev_isareti where ogrenci_id = test.k('elif') and durum = 'yapilmadi'
union all select 'eski_deneme', id from public.deneme where ogrenci_id = test.k('elif') and ad = 'Eski deneme'
union all select 'yeni_deneme', id from public.deneme where ogrenci_id = test.k('elif') and ad = 'Yeni deneme'
union all select 'kerem_gorev', min(id::text)::uuid from public.gorev where ogrenci_id = test.k('kerem')
union all select 'saat', min(id::text)::uuid from public.uygun_saat where koc_id = test.k('deniz')
union all select 'kutu', id from public.yazisma where ogrenci_id = test.k('elif') and veli_id = test.k('sevgi')
union all select 'metin', id from public.metin where tur = 'hesap_acma' and surum = 1;
insert into test.not_ select 'suren_' || row_number() over (order by gun), id from public.gorev where program_id = test.n('bugun_hafta');
grant execute on all functions in schema test to anon, authenticated;

-- 1. Hafta içinde olan biten veliye yansımaz.
select test.ol('sevgi');
create temp table plan_once as select * from public.veli_haftalik_plan(test.k('elif'), date_trunc('week', gizli.bugun())::date);
select test.satir('veli planı görür', 'select 1 from plan_once', 3);
select test.sahne();
insert into public.gorev (program_id, ogrenci_id, gun, tur, ders_id, baslik, soru_sayisi, sure_dk, neden, onceki_id, devir_sayisi)
select program_id, ogrenci_id, gun, tur, ders_id, 'Kalan 5 soru', 5, 10, neden, id, 1 from public.gorev where id = test.n('suren_1');
update public.gorev set silindi_at = now() where id = test.n('suren_2');
select test.ol('sevgi');
select test.satir('devredilen ve silinen iş veli planını değiştirmez',
  $$(select * from public.veli_haftalik_plan(test.k('elif'), date_trunc('week', gizli.bugun())::date) except select * from plan_once)
    union all (select * from plan_once except select * from public.veli_haftalik_plan(test.k('elif'), date_trunc('week', gizli.bugun())::date))$$, 0);
select test.deger('özetteki sayı da değişmez', $$select planlanan::text from public.veli_haftalik_ozet(test.k('elif'), date_trunc('week', gizli.bugun())::date)$$, '3');
select test.deger('özet veliye pazartesi 18.00 açılır', $$select to_char(acilis at time zone 'Europe/Istanbul', 'ID HH24:MI') from public.veli_haftalik_ozet(test.k('elif'), date_trunc('week', gizli.bugun())::date)$$, '1 18:00');
select test.ol('elif');
select test.deger('öğrenciye 08.00 açılır', $$select to_char(acilis at time zone 'Europe/Istanbul', 'ID HH24:MI') from public.veli_haftalik_ozet(test.k('elif'), date_trunc('week', gizli.bugun())::date)$$, '1 08:00');
select test.sahne();
select test.deger('açıklama gündüz 3 saat sonra', $$select to_char(gizli.veliye_acilis('2026-12-21 10:00+03') at time zone 'Europe/Istanbul', 'DD HH24:MI')$$, '21 13:00');
select test.deger('akşam yazılan sabaha kalır', $$select to_char(gizli.veliye_acilis('2026-12-21 17:30+03') at time zone 'Europe/Istanbul', 'DD HH24:MI')$$, '22 08:00');
select test.deger('gece yazılan sabaha kalır', $$select to_char(gizli.veliye_acilis('2026-12-22 01:00+03') at time zone 'Europe/Istanbul', 'DD HH24:MI')$$, '22 08:00');
select test.ol('deniz');
insert into public.koc_aciklamasi (ogrenci_id, govde) values (test.k('elif'), 'Bugün yazıldı');
update public.koc_aciklamasi set govde = 'Eskisi düzeltildi' where govde = 'Eski açıklama' and ogrenci_id = test.k('elif');
update public.haftalik_program set aciklama = 'Yeni gerekçe' where id = test.n('bugun_hafta');
select test.ol('sevgi');
select test.satir('yeni ve düzeltilen açıklama veliye hemen gitmez', 'select 1 from public.koc_aciklamasi', 0);
select test.deger('düzeltilen hafta gerekçesi veliye hemen gitmez', $$select aciklama from public.veli_haftalik_ozet(test.k('elif'), date_trunc('week', gizli.bugun())::date)$$, null);
select test.ol('elif');
select test.satir('öğrenci veliden önce okur', 'select 1 from public.koc_aciklamasi', 3);

-- 2. İşaretler: ekleme, değiştirme ve silme ayrı ayrı.
select test.ol('elif');
select test.yetkisiz('mazeretli işaret eklenemez', $$insert into public.gorev_isareti (gorev_id, ogrenci_id, durum) values (test.n('suren_3'), test.k('elif'), 'mazeretli')$$);
select test.yetkisiz('kontrol edilmiş işaret eklenemez', $$insert into public.gorev_isareti (gorev_id, ogrenci_id, durum, kontrol_at) values (test.n('suren_3'), test.k('elif'), 'yapildi', now())$$);
select test.yetkisiz('başkasının görevi hakkında ipucu yok', $$insert into public.gorev_isareti (gorev_id, ogrenci_id, durum, yanlis, bos) values (test.n('kerem_gorev'), test.k('kerem'), 'yapildi', 99, 0)$$);
select test.ol('deniz');
update public.gorev_isareti set durum = 'mazeretli' where gorev_id = test.n('gecen');
select test.ol('elif');
select test.ret('mazeretli işaret silinemez', $$delete from public.gorev_isareti where gorev_id = test.n('gecen')$$);

-- 3. Deneme veliye boş ya da değişmiş görünmez, varlığı sezilmez.
select test.ret('öğrenci deneme dersini silemez', $$delete from public.deneme_ders where deneme_id = test.n('yeni_deneme')$$);
select test.yetkisiz('öğrenci derssiz deneme ekleyemez', $$insert into public.deneme (ogrenci_id, sablon_id, ad, tarih) select ogrenci_id, sablon_id, 'x', tarih from public.deneme limit 1$$);
select test.ret('açılmış denemenin dersi silinemez', $$delete from public.deneme_ders where deneme_id = test.n('eski_deneme')$$);
select test.olur('konu seçimi sonraya kalabilir', $$insert into public.deneme_eksigi (deneme_id, ogrenci_id, konu_id) select deneme_id, ogrenci_id, (select id from public.konu k where k.id <> konu_id limit 1) from public.deneme_eksigi where deneme_id = test.n('eski_deneme')$$);
select test.ret('ileri tarihli deneme girilemez', $$select public.deneme_kaydet(test.k('elif'), (select sablon_id from public.deneme limit 1), 'x', gizli.bugun() + 5, '[]')$$);
select test.ol('sevgi');
select test.yetkisiz('veli, var olan bekleyen denemede de genel hata alır', $$insert into public.deneme_ders values (test.n('yeni_deneme'), test.k('elif'), (select id from public.ders where sinav = 'LGS' limit 1), 99, 0, 0)$$);
select test.yetkisiz('... olmayan denemede aynı hatayı', $$insert into public.deneme_ders values (gen_random_uuid(), test.k('elif'), (select id from public.ders where sinav = 'LGS' limit 1), 99, 0, 0)$$);
select test.yetkisiz('veli çocuğunun şifre saatini göremez', 'select * from gizli.oturum');

-- 4. Koçun yazdıklarını yalnız yazan değiştirir.
select test.ol('deniz');
select test.ret('koç velinin mesajını düzeltemez', $$update public.mesaj set govde = 'x' where yazisma_id = test.n('kutu')$$);
select test.olur('koç kendi mesajını yazar', $$insert into public.mesaj (yazisma_id, govde) values (test.n('kutu'), 'Merhaba')$$);
select test.olur('koç kendi mesajını düzeltir', $$update public.mesaj set govde = 'Merhaba Sevgi Hanım' where govde = 'Merhaba'$$);
select test.satir('düzeltilen mesaj belli olur', 'select 1 from public.mesaj where duzenlendi_at is not null', 1);
select test.ol('mine');
select test.ret('koç başkasının kitap testini değiştiremez', $$update public.kitap_test set ad = 'x'$$);
select test.ret('koç başkasının kitabını silemez', $$delete from public.kitap$$);
select test.ret('koç başkasının kampını silemez', $$delete from public.kamp where ad = 'Deniz kampı'$$);
select test.ret('koç başkasının videosunu değiştiremez', $$update public.kamp_video set baslik = 'x' where kamp_id = (select id from public.kamp where ad = 'Deniz kampı')$$);
select test.ol('deniz');
select test.yetkisiz('koç devir sınırını elle aşamaz', $$insert into public.gorev (program_id, ogrenci_id, gun, tur, ders_id, baslik, sure_dk, neden, onceki_id) select program_id, ogrenci_id, gun, tur, ders_id, baslik, sure_dk, neden, id from public.gorev limit 1$$);

-- 5. İptal edilen randevu geri gelmez, saat boşalır.
select test.ol('elif');
select public.randevu_al(test.n('saat'), test.k('elif')) is null as x;
select test.olur('randevu iptal edilir', $$select public.randevu_iptal(id) from public.randevu where uygun_saat_id = test.n('saat')$$);
select test.ol('deniz');
select test.ret('iptal edilen randevu canlandırılamaz', $$update public.randevu set durum = 'planli' where durum = 'iptal'$$);
select test.ol('kerem');
select test.olur('boşalan saati başkası alır', $$select public.randevu_al(test.n('saat'), test.k('kerem'))$$);

-- 6. 18 yaş ve veli onayı.
select test.sahne();
insert into test.kisi (ad, rol) values ('mert', 'ogrenci');
insert into auth.users (id, email) select id, id || '@ornek.invalid' from test.kisi where ad = 'mert';
select test.yetkisiz('koç veli onayını kaldıramaz', $$select sunucu.hesap_ac(test.k('deniz'), test.k('mert'), 'ogrenci', 'Mert', 'Çağ', '{"sinav":"YKS","sinav_yili":2027,"sinif":"12","program":"2018","veli_onayi_gerekli":false}')$$);
select test.deger('küçük sınıfta onay hiç kaldırılamaz', $$select count(*)::text from pg_constraint where conrelid = 'public.ogrenci'::regclass and pg_get_constraintdef(oid) like '%veli_onayi_gerekli%mezun%'$$, '1');

-- 7. Bağlantı, üretenin yetkisi bitince geçersizdir.
select test.ol('deniz');
insert into test.j select jeton from public.davet_uret(test.k('elif'));
select test.ol('yonetici');
select public.koc_ata(test.k('elif'), test.k('mine'));
select test.satir('bağlantı üretmek kayda geçer', $$select 1 from public.islem_kaydi where tablo = 'davet' and yapan_id = test.k('deniz') and kayit_id = test.k('elif')::text$$, 1);
select test.sahne();
select test.deger('eski koçun bağlantısı öğrenci başkasına geçince ölür', $$select durum from sunucu.davet_oku((select jeton from test.j))$$, 'kapali');
select test.deger('... doğru kullanıcı adıyla da', $$select sonuc from sunucu.davet_dogrula((select jeton from test.j), 'elif.n27')$$, 'kapandi');
delete from test.j;
select test.ol('mine');
insert into test.j select jeton from public.davet_uret(test.k('hakan'));
select test.ol('yonetici');
select public.veli_bagla(test.k('hakan'), test.k('kerem'));
select test.ol('mine');
select test.yetkisiz('ortak velinin telefonunu tek koç yazamaz', $$insert into public.iletisim (hesap_id, telefon) values (test.k('hakan'), '+905000000000')$$);
select test.ret('... değiştiremez', $$update public.iletisim set telefon = '+905000000009' where hesap_id = test.k('hakan')$$);
select test.sahne();
select test.deger('veli başka koçun öğrencisine bağlanınca eski bağlantı ölür', $$select durum from sunucu.davet_oku((select jeton from test.j))$$, 'kapali');
delete from test.j;
select test.ol('deniz');
insert into test.j select jeton from public.davet_uret(test.k('kerem'));
select test.olur('koç hesabı kapatır', $$select public.hesap_kapat(test.k('kerem'))$$);
select test.olur('koç yeniden açar', $$select public.hesap_yeniden_ac(test.k('kerem'))$$);
select test.sahne();
select test.deger('kapatılan hesabın eski bağlantısı canlanmaz', $$select durum from sunucu.davet_oku((select jeton from test.j))$$, 'kapali');
delete from test.j;
select test.ol('deniz');
insert into test.j select jeton from public.davet_uret(test.k('kerem'));
select test.olur('koç "Öğrencim değil" der', $$select public.ogrenci_reddet(test.k('kerem'))$$);
select test.sahne();
select test.deger('... bağlantı kapanır', $$select durum from sunucu.davet_oku((select jeton from test.j))$$, 'kapali');
update public.hesap set durum = 'acik' where id = test.k('kerem');
select test.ol('kerem', null, now() - interval '1 minute');
select test.satir('... ve eski oturum, hesap açılsa da dönmez', 'select 1 from public.hesap', 0);

-- 8. Veli ayrılınca yazışma kaydı kalır, veli hiçbir şey görmez, koç geri bağlayabilir.
select test.ol('mine');
select test.olur('koç veliyi ayırır', $$select public.veli_ayir(test.k('sevgi'), test.k('elif'))$$);
select test.sahne();
select test.olur('yazışma silinmedi', $$select 1 from public.mesaj where yazisma_id = test.n('kutu')$$);
select test.ol('sevgi');
select test.satir('ayrılan veli denemeyi görmez', 'select 1 from public.deneme', 0);
select test.satir('ayrılan veli yazışmayı görmez', 'select 1 from public.mesaj', 0);
select test.satir('ayrılan veli bağı görmez', 'select 1 from public.veli_ogrenci', 0);
select test.ol('mine');
select test.olur('koç yeniden bağlar', $$select public.veli_bagla(test.k('sevgi'), test.k('elif'))$$);
select test.ol('sevgi');
select test.olur('veli yeniden görür', 'select 1 from public.deneme');

-- 9. İzni geri alan veli öbür haklarını kaybetmez.
select test.olur('veli hesap iznini geri alır', $$select public.riza_geri_al(test.k('elif'), 'hesap_acma')$$);
select test.olur('... yoklama iznini de geri alabilir', $$select public.riza_geri_al(test.k('elif'), 'yoklama')$$);
select test.olur('... silme isteyebilir', $$insert into public.veri_talebi (ogrenci_id, tur) values (test.k('elif'), 'silme')$$);
select test.satir('... ama veriyi görmez', 'select 1 from public.deneme', 0);

-- 10. Sayı girilmiş görevin soru sayısı değişmez; hesap her durumda silinebilir.
select test.sahne();
insert into public.gorev_isareti (gorev_id, ogrenci_id, durum, yanlis, bos, isaretleyen_id)
values (test.n('suren_3'), test.k('elif'), 'yapilmadi', 6, 6, test.k('elif'));
select test.ol('mine');
select test.ret('sayı girilmiş görevin soru sayısı değiştirilemez', $$update public.gorev set soru_sayisi = 5 where id = test.n('suren_3')$$);
select test.olur('koç mazeretli yapabilir', $$update public.gorev_isareti set durum = 'mazeretli' where gorev_id = test.n('suren_3')$$);
select test.sahne();
-- Eskiden kalmış, sayısı tutmayan bir işaret bile silmeyi durdurmamalı.
alter table public.gorev disable trigger gorev_kurali;
update public.gorev set soru_sayisi = 5 where id = test.n('suren_3');
alter table public.gorev enable trigger gorev_kurali;
select test.olur('hesap silinir', $$delete from auth.users where id = test.k('elif')$$);
select test.satir('görevleri de gitti', $$select 1 from public.gorev where ogrenci_id = test.k('elif')$$, 0);
