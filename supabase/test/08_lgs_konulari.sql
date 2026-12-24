-- LGS konu listesi: onaysız girer, tekrar yüklenince panelde yapılanı bozmaz.

select test.sahne();
create table test.onceki as select id from public.konu;
\ir ../icerik/lgs_konulari.sql
create view test.yeni as select k.*, d.ad as ders, d.sinav from public.konu k join public.ders d on d.id = k.ders_id
  where k.id not in (select id from test.onceki);
grant select on test.yeni, test.onceki to authenticated;

select test.satir('6 dersin 2018 konuları var', $$select 1 from test.yeni where program = '2018' and ust_id is null group by ders$$, 6);
select test.satir('6 dersin Maarif 8 temaları var', $$select 1 from test.yeni where program = 'maarif' and sinif = '8' group by ders$$, 6);
select test.satir('inkılap tarihinde 39 konu var', $$select 1 from test.yeni where ders = 'İnkılap Tarihi' and program = '2018' and ust_id is not null$$, 39);
select test.satir('her 2018 konusunun alt konusu var', $$select 1 from test.yeni u where program = '2018' and ust_id is null and not exists (select 1 from test.yeni a where a.ust_id = u.id)$$, 0);
select test.satir('alt konu kendi dersinin ve programının altında', $$select 1 from test.yeni a join public.konu u on u.id = a.ust_id where (u.ders_id, u.program, u.sinif) <> (a.ders_id, a.program, a.sinif) or u.ust_id is not null$$, 0);
select test.satir('hepsi LGS dersi', $$select 1 from test.yeni where sinav <> 'LGS'$$, 0);
select test.satir('hiçbiri onaylı girmez', $$select 1 from test.yeni where onay_at is not null or onaylayan is not null$$, 0);
select test.satir('hepsinin kaynağı yazılı', $$select 1 from test.yeni where coalesce(kaynak, '') = ''$$, 0);

create table test.ornek_konu as select id, ust_id from test.yeni where ad = 'Eğim';
grant select on test.ornek_konu to authenticated;
select test.ol('elif');
select test.satir('öğrenci onaysız listeyi görmez', $$select 1 from public.konu where id not in (select id from test.onceki)$$, 0);
select test.ol('sevgi');
select test.satir('veli onaysız listeyi görmez', $$select 1 from public.konu where id not in (select id from test.onceki)$$, 0);

select test.ol('yonetici');
select test.olur('yönetici konuyu düzeltip onaylar', $$update public.konu set ad = 'Doğrunun eğimi', onaylayan = 'Örnek Öğretmen', onay_at = now() where id = (select id from test.ornek_konu)$$);
select test.ol('elif');
select test.satir('öğrenci yalnız onaylananı görür', $$select 1 from public.konu where id not in (select id from test.onceki)$$, 1);

select test.sahne();
create table test.sayi as select count(*) as n from public.konu;
\ir ../icerik/lgs_konulari.sql
select test.satir('ikinci yükleme konu eklemez', $$select 1 from public.konu having count(*) = (select n from test.sayi)$$, 1);
select test.deger('... düzeltmeyi ve onayı bozmaz', $$select ad || '/' || onaylayan from public.konu where id = (select id from test.ornek_konu)$$, 'Doğrunun eğimi/Örnek Öğretmen');
