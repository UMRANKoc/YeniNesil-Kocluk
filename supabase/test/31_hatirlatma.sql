-- Hatırlatmalar: kim açabilir, ne zaman gider, ne zaman gitmez.
create function test.cihaz(p text) returns void language sql as $$
  select public.hatirlatma_yaz(jsonb_build_object('tur', 'cihaz', 'adres', 'https://fcm.googleapis.com/fcm/send/' || p, 'p256dh', repeat('A', 87), 'auth', repeat('B', 22))) $$;
create function test.an(p_gun int, p_saat text) returns timestamptz language sql stable as $$
  select (gizli.bugun() + p_gun + p_saat::time) at time zone 'Europe/Istanbul' $$;
-- Gidenler: cihaz tür saat. geri: denemeden sonra gitmemiş sayılır.
create function test.giden(p timestamptz) returns text language sql security definer as $$
  select coalesce(string_agg(concat_ws(' ', split_part(adres, 'send/', 2), tur, saat), ', ' order by adres, tur), 'yok') from sunucu.hatirlatmalar(p) $$;
create function test.unut() returns void language sql security definer as $$ delete from gizli.giden_hatirlatma $$;
create function test.ayar(p jsonb) returns text language sql as $$
  select public.hatirlatma_yaz('{"tur": "ayar", "gorev": true, "saat": 17, "gorusme": true, "mesaj": true, "ozet": true}'::jsonb || p)::text $$;
grant execute on all functions in schema test to anon, authenticated;
-- Yalnız burada kurulan görev, randevu ve mesaj kalsın.
delete from public.randevu; delete from public.randevu_bekleyen; delete from public.mesaj; delete from public.uygun_saat;
insert into public.haftalik_program (ogrenci_id, hafta_basi, gonderildi_at) values (test.k('elif'), date_trunc('week', gizli.bugun())::date, now())
  on conflict (ogrenci_id, hafta_basi) do update set gonderildi_at = now();
delete from public.gorev where gun >= gizli.bugun();
insert into public.gorev (program_id, ogrenci_id, gun, tur, ders_id, baslik, soru_sayisi, sure_dk, neden)
select p.id, p.ogrenci_id, gizli.bugun(), 'test', (select id from public.ders where ad = 'Matematik' and sinav = 'LGS'), 'Bugünkü', 10, 20, 'Örnek'
from public.haftalik_program p where p.ogrenci_id = test.k('elif') and p.hafta_basi = date_trunc('week', gizli.bugun())::date;

select test.ol('anon');
select test.yetkisiz('girmeyen açamaz', 'select public.hatirlatmalarim()');
select test.ol('deniz');
select test.yetkisiz('koça gitmez', $$select test.cihaz('koc')$$);
select test.ol('elif');
select test.yetkisiz('gidecekleri kişi okuyamaz', 'select * from sunucu.hatirlatmalar()');
select test.yetkisiz('adresleri kişi okuyamaz', 'select 1 from gizli.bildirim_cihazi');
select test.ret('başka sunucuya istek attırılamaz', $$select public.hatirlatma_yaz(jsonb_build_object('tur', 'cihaz', 'adres', 'https://fcm.googleapis.com.kotu.example/x', 'p256dh', repeat('A', 87), 'auth', repeat('B', 22)))$$);
select test.ret('kullanıcı adlı adres geçmez', $$select public.hatirlatma_yaz(jsonb_build_object('tur', 'cihaz', 'adres', 'https://fcm.googleapis.com@kotu.example/x', 'p256dh', repeat('A', 87), 'auth', repeat('B', 22)))$$);
select test.deger('ilk ayar', $$select concat_ws(' ', x ->> 'gorev', x ->> 'saat', x ->> 'mesaj') from public.hatirlatmalarim() x$$, 'true 17 true');
select test.deger('telefonda açılmadan hiçbir şey gitmez', $$select test.giden(test.an(0, '17:05'))$$, 'yok');
select test.olur('öğrenci açar', $$select test.cihaz('elif')$$);

-- Günün görevleri
select test.deger('saatinden önce gitmez', $$select test.giden(test.an(0, '16:55'))$$, 'yok');
select test.deger('saatinde gider', $$select test.giden(test.an(0, '17:05'))$$, 'elif gorev');
select test.deger('bir kez gider', $$select test.giden(test.an(0, '17:15'))$$, 'yok');
select test.unut();
select test.olur('saatini değiştirir', $$select test.ayar('{"saat": 20}')$$);
select test.deger('eski saatte gitmez', $$select test.giden(test.an(0, '17:05'))$$, 'yok');
select test.sahne();
select test.deger('kapalı telefonda 21.00’den sonrasına kalmaz', $$select max(omur)::text from sunucu.hatirlatmalar(test.an(0, '20:50'))$$, '600');
select test.unut();
select test.ol('elif');
select test.olur('kapatır', $$select test.ayar('{"gorev": false}')$$);
select test.deger('kapalıyken gitmez', $$select test.giden(test.an(0, '17:05'))$$, 'yok');
select test.olur('yeniden açar', $$select test.ayar('{}')$$);
select test.sahne();
insert into public.gorev_isareti (gorev_id, ogrenci_id, durum, isaretleyen_id) select id, ogrenci_id, 'yapilmadi', ogrenci_id from public.gorev where baslik = 'Bugünkü';
select test.deger('işaretleyene gitmez', $$select test.giden(test.an(0, '17:05'))$$, 'yok');

-- Mesaj
insert into public.mesaj (yazisma_id, gonderen_id, govde, gonderildi_at)
select y.id, y.koc_id, 'Özel yazı ' || n, test.an(0, '10:00') + n * interval '1 minute' from public.yazisma y, generate_series(1, 2) n where y.ogrenci_id = test.k('elif');
select test.deger('yeni mesaj hemen gitmez', $$select test.giden(test.an(0, '10:03'))$$, 'yok');
select test.deger('beş dakika sonra gider, bir kutuya bir kez', $$select test.giden(test.an(0, '10:10'))$$, 'elif mesaj');
insert into public.mesaj (yazisma_id, gonderen_id, govde, gonderildi_at) select y.id, y.koc_id, 'Üçüncü', test.an(0, '11:00') from public.yazisma y where y.ogrenci_id = test.k('elif') and y.veli_id is null;
select test.deger('okumadan yenisi gelirse bir daha gitmez', $$select test.giden(test.an(0, '11:10'))$$, 'yok');
update public.mesaj m set okundu_at = now() from public.yazisma y where y.id = m.yazisma_id and y.ogrenci_id = test.k('elif') and y.veli_id is null;
insert into public.mesaj (yazisma_id, gonderen_id, govde, gonderildi_at) select y.id, y.koc_id, 'Dördüncü', test.an(0, '12:00') from public.yazisma y where y.ogrenci_id = test.k('elif') and y.veli_id is null;
select test.deger('okuduktan sonra gelen yeniden haber verilir', $$select test.giden(test.an(0, '12:10'))$$, 'elif mesaj');
select test.unut();
select test.deger('gece gitmez', $$select test.giden(test.an(0, '21:05')) || ' ' || test.giden(test.an(1, '07:50'))$$, 'yok yok');
select test.deger('sabaha kalır', $$select test.giden(test.an(1, '08:00'))$$, 'elif mesaj');
select test.unut();
delete from public.mesaj where gonderen_id = test.k('deniz') and govde <> 'Özel yazı 1';

-- Velinin telefonu
select test.ol('sevgi');
select test.olur('veli açar', $$select test.cihaz('sevgi')$$);
select test.sahne();
select test.deger('veliye kendi kutusu', $$select test.giden(test.an(0, '10:10'))$$, 'sevgi mesaj');
select test.unut();
insert into gizli.kisitli (hesap_id) values (test.k('sevgi'));
select test.deger('kısıtlı veliye mesaj haberi gitmez', $$select test.giden(test.an(0, '10:10'))$$, 'yok');
delete from gizli.kisitli;
delete from public.mesaj;

-- Görüşme
insert into public.randevu (ogrenci_id, koc_id, veli_id, tur, katilan, baslangic, bitis) values
  (test.k('elif'), test.k('deniz'), null, 'koc', null, test.an(0, '13:20'), test.an(0, '13:35')),
  (test.k('elif'), test.k('deniz'), test.k('sevgi'), 'veli', 'veli', test.an(0, '15:20'), test.an(0, '15:35'));
select test.deger('erken gitmez', $$select test.giden(test.an(0, '12:10'))$$, 'yok');
select test.deger('öğrencinin görüşmesi yalnız ona', $$select test.giden(test.an(0, '12:20'))$$, 'elif gorusme 13.20');
select test.deger('velinin görüşmesi yalnız ona', $$select test.giden(test.an(0, '14:30'))$$, 'sevgi gorusme 15.20');
update public.randevu set baslangic = test.an(0, '13:40'), bitis = test.an(0, '13:55'), bildirim_at = test.an(0, '12:50') where veli_id is null;
select test.deger('koçun değişikliği bildirilmeden gitmez', $$select test.giden(test.an(0, '12:49'))$$, 'yok');
select test.deger('yeni saat yeniden hatırlatılır', $$select test.giden(test.an(0, '12:50'))$$, 'elif gorusme 13.40');
select test.unut();
update public.randevu set durum = 'iptal';
select test.deger('iptal edilen gitmez', $$select test.giden(test.an(0, '13:00'))$$, 'yok');

-- Yer açılınca
insert into public.randevu_bekleyen (hesap_id) values (test.k('elif'));
select test.deger('yer yokken gitmez', $$select test.giden(test.an(0, '09:00'))$$, 'yok');
insert into public.uygun_saat (koc_id, kime, baslangic, bitis) values (test.k('deniz'), 'veli', test.an(0, '20:00'), test.an(0, '20:15'));
select test.deger('velinin yeri öğrenciye söylenmez', $$select test.giden(test.an(0, '09:00'))$$, 'yok');
update public.uygun_saat set kime = 'ogrenci';
select test.deger('yer açılınca gider', $$select test.giden(test.an(0, '09:00'))$$, 'elif yer');
delete from public.randevu_bekleyen;

-- Haftalık özet
delete from public.haftalik_program where hafta_basi > gizli.bugun();
create function test.pzt(p text) returns timestamptz language sql stable as $$ select (date_trunc('week', gizli.bugun())::date + 7 + p::time) at time zone 'Europe/Istanbul' $$;
select test.deger('özet açılmadan gitmez', $$select test.giden(test.pzt('17:55'))$$, 'yok');
select test.deger('pazartesi 18.00’de veliye gider', $$select test.giden(test.pzt('18:00'))$$, 'sevgi ozet');
select test.unut();
update public.hesap set durum = 'pasif' where id = test.k('elif');
select test.deger('hesap kapanınca kimseye gitmez', $$select test.giden(test.pzt('18:00'))$$, 'yok');
update public.hesap set durum = 'acik' where id = test.k('elif');

-- Cihazlar
delete from public.gorev_isareti where gorev_id in (select id from public.gorev where baslik = 'Bugünkü');
select test.ol('kerem');
select test.olur('telefon başka hesaba geçer', $$select test.cihaz('elif')$$);
select test.ol('elif');
select test.deger('eski hesabın görevi o telefona gitmez', $$select test.giden(test.an(0, '17:05'))$$, 'yok');
select test.olur('geri alır', $$select test.cihaz('elif')$$);
select test.sahne();
select test.unut();
insert into gizli.oturum (hesap_id, gecerli_at) values (test.k('elif'), now() + interval '1 second') on conflict (hesap_id) do update set gecerli_at = excluded.gecerli_at;
select test.deger('şifre değişince eski telefon susar', $$select test.giden(test.an(0, '17:05'))$$, 'yok');
delete from gizli.oturum where hesap_id = test.k('elif');
select test.ol('elif');
select test.olur('kapatır', $$select public.hatirlatma_yaz('{"tur": "cihazSil", "adres": "https://fcm.googleapis.com/fcm/send/elif"}')$$);
select test.deger('kapanınca gitmez', $$select test.giden(test.an(0, '17:05'))$$, 'yok');
select test.olur('altı telefonda açar', $$select test.cihaz('c' || n) from generate_series(1, 6) n$$);
select test.sahne();
select test.satir('beşi kalır', $$select 1 from gizli.bildirim_cihazi where hesap_id = test.k('elif')$$, 5);
