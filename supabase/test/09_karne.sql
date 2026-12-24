-- Karne: okuma, çözme, toplu kayıt, geri alma, itirazda duran veli saati, izli düzeltme.

create table test.not_ (ad text primary key, id uuid);
grant select, insert on test.not_ to authenticated;
create function test.n(p text) returns uuid language sql stable security definer as $$ select id from test.not_ where ad = p $$;
insert into test.not_
select 'mat', id from public.ders where sinav = 'LGS' and ad = 'Matematik'
union all select 'tur', id from public.ders where sinav = 'LGS' and ad = 'Türkçe'
union all select 'sablon', id from public.sinav_sablonu where ad = 'LGS 2027'
union all select 'tyt', id from public.sinav_sablonu where ad = 'TYT 2027'
union all select 'eski', id from public.deneme where ogrenci_id = test.k('elif') and ad = 'Eski deneme'
union all select 'yeni', id from public.deneme where ogrenci_id = test.k('elif') and ad = 'Yeni deneme';
insert into public.konu (ders_id, program, sinif, ad, onaylayan, onay_at) values
  (test.n('mat'), '2018', '8', 'Üslü İfadeler', 'Örnek Öğretmen', now()), (test.n('mat'), '2018', '8', 'Veri Analizi', 'Örnek Öğretmen', now()),
  (test.n('tur'), '2018', '8', 'Fiilimsiler', 'Örnek Öğretmen', now());
-- Alt konunun adı da cümlede geçse üst konu seçilir.
insert into public.konu (ders_id, ust_id, program, sinif, ad, onaylayan, onay_at)
select ders_id, id, '2018', '8', 'Temel kurallar', 'Örnek Öğretmen', now() from public.konu where ad = 'Üslü İfadeler';
insert into test.not_ select ad, id from public.konu where ad in ('Üslü İfadeler', 'Veri Analizi', 'Fiilimsiler', 'Onaysız konu');

-- Sunucunun okuduğu karne. Matematik: yanlış/boş verilir, net 20 soru ve 3 yanlışa göre hesaplanır.
create function test.okunan(p_ad text, p_sinif text, p_y int, p_b int, p_net numeric, p_gun date default gizli.bugun(), p_ek jsonb default '{}') returns jsonb
language sql as $$
  select jsonb_build_object('karnedeki_ad', p_ad, 'karnedeki_sinif', p_sinif, 'sablon_id', test.n('sablon'), 'yayin', 'Örnek Dershane',
    'ad', 'Karneli deneme', 'tarih', p_gun, 'tc', '10000000146', 'siralama', 12,
    'dersler', jsonb_build_array(jsonb_build_object('ders_id', test.n('mat'), 'yanlis', p_y, 'bos', p_b, 'net', p_net, 'siralama', 5)),
    'kazanimlar', jsonb_build_array(
      jsonb_build_object('ders_id', test.n('mat'), 'cumle', 'ÜSLÜ İFADELERLE ilgili temel kuralları anlar.', 'yanlis', 1, 'bos', 1),
      jsonb_build_object('ders_id', test.n('mat'), 'cumle', 'Günlük hayat problemlerini yorumlar.', 'yanlis', 1, 'bos', 0),
      jsonb_build_object('ders_id', test.n('mat'), 'cumle', 'Öğrenci no 10000000146', 'yanlis', 1, 'bos', 0))) || p_ek $$;
create function test.ekle(p_not text, p_dosya text, p_karne jsonb) returns void language sql security definer as $$
  insert into test.not_ select p_not, sunucu.karne_ekle(test.n(p_dosya), p_karne) $$;
grant execute on all functions in schema test to anon, authenticated;

-- 1. Dosya açma
select test.ol('elif');
select test.yetkisiz('öğrenci başkası adına dosya açamaz', $$insert into public.karne_dosyasi (ogrenci_id) values (test.k('kerem'))$$);
select test.yetkisiz('öğrenci sınıf dosyası açamaz', $$insert into public.karne_dosyasi (ogrenci_id) values (null)$$);
select test.yetkisiz('fotoğraf kapalıyken yüklenemez', $$insert into public.karne_dosyasi (ogrenci_id, tur) values (test.k('elif'), 'foto')$$);
select test.yetkisiz('öğrenci karne satırını kendi yazamaz', $$insert into public.karne (yukleyen_id, ogrenci_id) values (test.k('elif'), test.k('elif'))$$);
select test.ol('sevgi');
select test.yetkisiz('veli dosya açamaz', $$insert into public.karne_dosyasi (ogrenci_id) values (null)$$);
select test.sahne();
update public.ayar set deger = 'false' where anahtar = 'karne_yukleme_acik';
select test.ol('deniz');
select test.yetkisiz('yükleme kapalıyken koç da açamaz', 'insert into public.karne_dosyasi (ogrenci_id) values (null)');
select test.sahne();
update public.ayar set deger = 'true' where anahtar = 'karne_yukleme_acik';
insert into test.not_ select x, gen_random_uuid() from unnest(array['f_elif', 'f_sinif', 'f_mine', 'f_ikinci']) x;
select test.ol('elif');
select test.olur('öğrenci kendi dosyasını açar', $$insert into public.karne_dosyasi (id, ogrenci_id) values (test.n('f_elif'), test.k('elif'))$$);
select test.ol('deniz');
select test.olur('koç sınıf dosyası açar', $$insert into public.karne_dosyasi (id) values (test.n('f_sinif'))$$);
select test.olur('koç ikinci dosya açar', $$insert into public.karne_dosyasi (id) values (test.n('f_ikinci'))$$);
select test.ol('mine');
select test.olur('öbür koç sınıf dosyası açar', $$insert into public.karne_dosyasi (id) values (test.n('f_mine'))$$);
select test.satir('koç öbür koçun dosyasını görmez', $$select 1 from public.karne_dosyasi where id = test.n('f_sinif')$$, 0);
select test.yetkisiz('koç okuma işlevini çağıramaz', $$select sunucu.karne_ekle(test.n('f_mine'), '{}')$$);

-- 2. Kişi eşleme ve sorun bulma
select test.sahne();
select test.ekle('k_elif', 'f_sinif', test.okunan('ELİF NAZ  NALBANT', '8/A', 3, 2, 14.00));
select test.ekle('k_kerem', 'f_sinif', test.okunan('Kerem Akın', '8/B', 4, 1, 13.67));
select test.ekle('k_toprak', 'f_sinif', test.okunan('Toprak Işık', '12', 4, 1, 13.67));
select test.deger('ad ve sınıf tutunca kişi bulunur', $$select ogrenci_id::text from public.karne where id = test.n('k_elif')$$, test.k('elif')::text);
select test.deger('sınıf tutmazsa kişi seçilmez', $$select sorun from public.karne where id = test.n('k_kerem')$$, 'kisi');
select test.deger('başka koçun öğrencisi bulunmaz', $$select sorun from public.karne where id = test.n('k_toprak')$$, 'kisi');
select test.deger('hazır karnede sorun yok', $$select sorun from public.karne where id = test.n('k_elif')$$, null);
select test.satir('TC ve sıralama hiçbir yerde kalmaz', $$select 1 from public.karne k where k::text ~ '10000000146|siralama'$$, 0);
select test.deger('kendi dosyasındaki başka ad kaydedilmez', $$select coalesce(sunucu.karne_ekle(test.n('f_elif'), test.okunan('Kerem Akın', '8', 1, 1, 17.67))::text, 'yok')$$, 'yok');
select test.deger('... ve nedeni yazar', $$select durum from public.karne_dosyasi where id = test.n('f_elif')$$, 'baskasinin');
create function test.sorun(p jsonb) returns text language sql as $$
  select gizli.karne_sorunu(jsonb_populate_record(null::public.karne, test.okunan('x', '8', 3, 2, 14.00) || jsonb_build_object('ogrenci_id', test.k('elif'), 'karnede_boyle', false) || p)) $$;
create function test.d(d int, y int, b int, n numeric) returns jsonb language sql as $$
  select jsonb_build_object('dersler', jsonb_build_array(jsonb_build_object('ders_id', test.n('mat'), 'dogru', d, 'yanlis', y, 'bos', b, 'net', n))) $$;
select test.deger('sorun: ' || ad, format('select test.sorun(%L)', p), sorun) from (values
  ('hepsi tutuyor', test.d(15, 3, 2, 14), null),
  ('0,01 fark sorulmaz', test.d(15, 3, 2, 14.01), null),
  ('0,02 fark sorulur', test.d(15, 3, 2, 14.02), 'sayi'),
  ('okunamayan yanlış', test.d(15, null, 2, 14), 'sayi'),
  ('net tutar ama doğru tutmaz', test.d(16, 3, 2, 14), 'sayi'),
  ('doğru da net de yok', test.d(null, 3, 2, null), 'sayi'),
  ('net yok, doğru tutuyor', test.d(15, 3, 2, null), null),
  ('soruyu aşan sayı "böyle" denince de geçmez', test.d(15, 19, 2, 14) || '{"karnede_boyle": true}', 'sayi'),
  ('"Karnede böyle" tutmayan neti geçirir', test.d(15, 3, 2, 18) || '{"karnede_boyle": true}', null),
  ('toplam net tutmuyor', test.d(15, 3, 2, 14) || '{"toplam_net": 14.06}', 'sayi'),
  ('toplam net 0,05 içinde', test.d(15, 3, 2, 14) || '{"toplam_net": 14.05}', null),
  ('aynı ders iki kez', jsonb_build_object('dersler', (test.d(15, 3, 2, 14) -> 'dersler') || (test.d(15, 3, 2, 14) -> 'dersler')), 'sayi'),
  ('ders yok', '{"dersler": []}', 'bilgi'), ('tarih yok', '{"tarih": null}', 'bilgi'), ('yayın yok', '{"yayin": null}', 'bilgi'),
  ('ileri tarih', jsonb_build_object('tarih', gizli.bugun() + 1), 'bilgi'),
  ('öbür sınavın şablonu', jsonb_build_object('sablon_id', test.n('tyt')), 'bilgi')) x (ad, p, sorun);
grant execute on all functions in schema test to anon, authenticated;

-- 3. Bekleyeni çözme
select test.ol('elif');
select test.satir('öğrenci koçun bekleyen karnesini görmez', $$select 1 from public.karne where id = test.n('k_elif')$$, 0);
select test.yetkisiz('... çözemez', $$select public.karne_coz(test.n('k_elif'), p_karnede_boyle => true)$$);
select test.yetkisiz('... kaydedemez', $$select * from public.karne_kaydet(array[test.n('k_elif')])$$);
select test.ol('mine');
select test.yetkisiz('öbür koç çözemez', $$select public.karne_coz(test.n('k_kerem'), test.k('toprak'))$$);
select test.yetkisiz('öbür koç kaydedemez', $$select * from public.karne_kaydet(array[test.n('k_elif')])$$);
select test.ol('deniz');
select test.yetkisiz('koç başka koçun öğrencisine yazamaz', $$select public.karne_coz(test.n('k_kerem'), test.k('toprak'))$$);
select test.yetkisiz('listede tek yabancı karne varsa hiçbiri kaydedilmez', $$select * from public.karne_kaydet(array[test.n('k_elif'), null])$$);
select test.deger('koç kişiyi seçer', $$select coalesce(public.karne_coz(test.n('k_kerem'), test.k('kerem')), 'hazır')$$, 'hazır');
select public.karne_beklet(test.n('k_toprak'), 'bekletildi');
select test.deger('hazır olanlar kaydedilir, bekleyen kalır', $$select count(*)::text from public.karne_kaydet(array[test.n('k_elif'), test.n('k_kerem'), test.n('k_toprak')])$$, '2');
select test.deger('bekleyen hâlâ bekliyor', $$select durum from public.karne where id = test.n('k_toprak')$$, 'bekletildi');
select test.ret('kaydedilen yeniden çözülemez', $$select public.karne_coz(test.n('k_elif'), p_karnede_boyle => true)$$);
insert into test.not_ select 'd_elif', deneme_id from public.karne where id = test.n('k_elif');
insert into test.not_ select 'd_kerem', deneme_id from public.karne where id = test.n('k_kerem');
select test.deger('net doğru', $$select net::text from public.deneme_neti where deneme_id = test.n('d_elif')$$, '14.00');
select test.deger('iki kazanım yazıldı', $$select count(*)::text from public.deneme_kazanimi where deneme_id = test.n('d_elif')$$, '2');
select test.deger('cümledeki konu adı kendiliğinden bağlanır', $$select k.ad from public.kazanim z join public.konu k on k.id = z.konu_id where cumle like 'ÜSLÜ%'$$, 'Üslü İfadeler');
insert into test.not_ select 'kaz_belirsiz', id from public.kazanim where cumle like 'Günlük%';
insert into test.not_ select 'kaz_bagli', id from public.kazanim where cumle like 'ÜSLÜ%';
select test.satir('aynı cümle iki öğrencide tek kazanımdır', $$select 1 from public.deneme_kazanimi where kazanim_id = test.n('kaz_belirsiz')$$, 2);
select test.satir('karne veliye 24 saat sonra açılır', $$select 1 from public.deneme where id = test.n('d_elif') and veliye_acik_at between now() + interval '23 hours 55 minutes' and now() + interval '24 hours'$$, 1);

-- 4. Kazanım bağı
select test.yetkisiz('... yok sayılan kazanım', 'select public.kazanim_bagla(gen_random_uuid())');
select test.ret('onaysız konuya bağlanmaz', $$select public.kazanim_bagla(test.n('kaz_belirsiz'), test.n('Onaysız konu'))$$);
select test.ret('öbür dersin konusuna bağlanmaz', $$select public.kazanim_bagla(test.n('kaz_belirsiz'), test.n('Fiilimsiler'))$$);
select test.olur('koç bağlar', $$select public.kazanim_bagla(test.n('kaz_belirsiz'), test.n('Veri Analizi'))$$);
select test.ol('mine');
select test.satir('öbür koç, öğrencisinde geçmeyen kazanımı görmez', $$select 1 from public.kazanim where id in (test.n('kaz_belirsiz'), test.n('kaz_bagli'))$$, 0);
select test.yetkisiz('... bağlayamaz', $$select public.kazanim_bagla(test.n('kaz_bagli'))$$);
select test.sahne();
insert into public.deneme_kazanimi select id, ogrenci_id, z, 1, 0 from public.deneme, unnest(array[test.n('kaz_belirsiz'), test.n('kaz_bagli')]) z where ogrenci_id = test.k('toprak') and ad = 'Eski deneme';
select test.ol('mine');
select test.yetkisiz('öğrencisinde geçse de başka koçun bağını değiştiremez', $$select public.kazanim_bagla(test.n('kaz_belirsiz'))$$);
select test.olur('sitenin bağladığını düzeltebilir', $$select public.kazanim_bagla(test.n('kaz_bagli'), test.n('Üslü İfadeler'))$$);
select test.ol('yonetici');
select test.olur('yönetici değiştirir: konuya bağlanmasın', $$select public.kazanim_bagla(test.n('kaz_belirsiz'))$$);
select test.deger('bir daha sorulmaz', $$select baglanmasin::text from public.kazanim where id = test.n('kaz_belirsiz')$$, 'true');
select test.ol('elif');
select test.yetkisiz('öğrenci bağlayamaz', $$select public.kazanim_bagla(test.n('kaz_bagli'))$$);
select test.satir('öğrenci yalnız kendi cümlelerini görür', 'select 1 from public.kazanim', 3);

-- 5. Öğrenci: önce bak, sonra paylaş
select test.satir('koçun yüklediği karnenin kaydı öğrenciye kapalı', $$select 1 from public.karne where id = test.n('k_elif')$$, 0);
select test.deger('ama koçtan geldiğini bilir', $$select koctan || ' ' || bakildi from public.karne_bilgisi(test.n('d_elif'))$$, 'true false');
select public.deneme_paylas(test.n('d_elif'));
select test.satir('bakmadan paylaşamaz', $$select 1 from public.deneme where id = test.n('d_elif') and veliye_acik_at > now()$$, 1);
select test.ol('kerem');
select public.karneye_bak(test.n('d_elif'));
select test.satir('başkası bakmış sayamaz', $$select 1 from public.karne_bilgisi(test.n('d_elif'))$$, 0);
select test.sahne();
select test.satir('... sayılmadı', $$select 1 from public.karne where id = test.n('k_elif') and ogrenci_bakti_at is null$$, 1);

-- 6. İtiraz: veli saati durur
select test.ol('elif');
select test.ret('elle girilene itiraz olmaz', $$select public.itiraz_et(test.n('yeni'), 'sayi_yanlis')$$);
select test.ret('denemede olmayan ders', $$select public.itiraz_et(test.n('d_elif'), 'sayi_yanlis', test.n('tur'))$$);
select test.olur('öğrenci itiraz eder', $$select public.itiraz_et(test.n('d_elif'), 'sayi_yanlis', test.n('mat'))$$);
select test.yetkisiz('ikinci itiraz açılmaz', $$select public.itiraz_et(test.n('d_elif'), 'benim_degil')$$);
select test.deger('itirazda net sayılmaz', $$select sayilir::text from public.deneme_neti where deneme_id = test.n('d_elif')$$, 'false');
select test.ret('itirazda sayı düzeltilemez', $$update public.deneme_ders set dogru = 20, yanlis = 0, bos = 0 where deneme_id = test.n('d_elif')$$);
select test.yetkisiz('itirazda ders eklenemez', $$insert into public.deneme_ders values (test.n('d_elif'), test.k('elif'), test.n('tur'), 20, 0, 0)$$);
select test.sahne();
insert into public.deneme_yanlis_nedeni values (test.n('d_elif'), test.k('elif'), test.n('Veri Analizi'), 'dikkat');
select test.ol('elif');
select test.ret('itirazda yanlış nedeni değişmez', $$update public.deneme_yanlis_nedeni set neden = 'sure' where deneme_id = test.n('d_elif')$$);
select test.yetkisiz('itirazda silinemez', $$select public.deneme_sil(test.n('d_elif'))$$);
select test.yetkisiz('itirazda adı değişmez', $$select public.deneme_duzelt(test.n('d_elif'), 'x')$$);
select test.yetkisiz('itirazda konu seçilmez', $$select public.deneme_konu_sec(test.n('d_elif'), array[test.n('Üslü İfadeler')])$$);
select test.yetkisiz('itirazda konu işaretlenmez', $$insert into public.deneme_eksigi (deneme_id, ogrenci_id, konu_id) values (test.n('d_elif'), test.k('elif'), test.n('Üslü İfadeler'))$$);
select public.karneye_bak(test.n('d_elif')), public.deneme_paylas(test.n('d_elif'));
select test.satir('itirazda paylaşılamaz', $$select 1 from public.deneme where id = test.n('d_elif') and veliye_acik_at > now()$$, 1);
-- İtiraz 30 saat önce, saatin dolmasına 5 saat kala açılmış olsun.
select test.sahne();
update public.deneme set itiraz_at = now() - interval '30 hours', veliye_acik_at = now() - interval '25 hours' where id = test.n('d_elif');
select test.ol('sevgi');
select test.satir('24 saat dolsa da veli itirazlı karneyi görmez', $$select 1 from public.deneme where id = test.n('d_elif')$$, 0);
select test.satir('... izini de görmez', $$select 1 from public.deneme_duzeltmesi where deneme_id = test.n('d_elif')$$, 0);
select test.yetkisiz('veli itirazı sonuçlandıramaz', $$select public.itiraz_sonuclandir(test.n('d_elif'), 'dogru')$$);
select test.ol('elif');
select test.yetkisiz('öğrenci kendi itirazını sonuçlandıramaz', $$select public.itiraz_sonuclandir(test.n('d_elif'), 'dogru')$$);
select test.ol('deniz');
select test.ret('sonuç tanınmalı', $$select public.itiraz_sonuclandir(test.n('d_elif'), 'geri_cekildi')$$);
select test.olur('koç sayıyı düzeltir', $$update public.deneme_ders set dogru = 16, yanlis = 2 where deneme_id = test.n('d_elif')$$);
select test.olur('koç sonuçlandırır', $$select public.itiraz_sonuclandir(test.n('d_elif'), 'duzeltildi')$$);
select test.satir('kalan 5 saat işlemeye devam eder', $$select 1 from public.deneme where id = test.n('d_elif') and itiraz_at is null and veliye_acik_at between now() + interval '4 hours 55 minutes' and now() + interval '5 hours'$$, 1);
select test.ret('açık itiraz yokken sonuç yazılmaz', $$select public.itiraz_sonuclandir(test.n('d_elif'), 'dogru')$$);
select test.ol('elif');
select test.ret('koç karar verdikten sonra saat bir daha durdurulamaz', $$select public.itiraz_et(test.n('d_elif'), 'benim_degil')$$);
select test.sahne();
delete from public.deneme_itirazi where deneme_id = test.n('d_elif');
select test.ol('elif');
select test.olur('yeniden itiraz edip geri çeker', $$select public.itiraz_et(test.n('d_elif'), 'benim_degil')$$);
select test.olur('... geri çeker', $$select public.itirazi_geri_cek(test.n('d_elif'))$$);
select test.yetkisiz('kapalı itiraz geri çekilmez', $$select public.itirazi_geri_cek(test.n('d_elif'))$$);
select public.deneme_paylas(test.n('d_elif'));
select test.ol('sevgi');
select test.satir('bakıp paylaşınca veli görür', $$select 1 from public.deneme_neti where deneme_id = test.n('d_elif')$$, 1);
select test.satir('veli görmeden önceki düzeltme ona yazmaz', $$select 1 from public.deneme_duzeltmesi where deneme_id = test.n('d_elif')$$, 0);
select test.ol('elif');
select test.satir('öğrenci o düzeltmeyi görür', $$select 1 from public.deneme_duzeltmesi where deneme_id = test.n('d_elif')$$, 1);
select test.olur('veli gördükten sonra itiraz', $$select public.itiraz_et(test.n('d_elif'), 'benim_degil')$$);
select test.ol('sevgi');
select test.satir('velide "kontrol ediliyor" kalır', $$select 1 from public.deneme where id = test.n('d_elif') and itiraz_at is not null$$, 1);
select test.satir('... sayılar gizlenir', $$select 1 from public.deneme_neti where deneme_id = test.n('d_elif')$$, 0);
select test.satir('... konular gizlenir', $$select 1 from public.deneme_eksigi where deneme_id = test.n('d_elif')$$, 0);
select test.satir('veli itirazın ne olduğunu görmez', 'select 1 from public.deneme_itirazi', 0);

-- 7. Tek karneyi geri alma ve ayırma
select test.ol('mine');
select test.yetkisiz('öbür koç geri alamaz', $$select public.karne_geri_al(test.n('k_elif'))$$);
select test.ol('elif');
select test.yetkisiz('öğrenci geri alamaz', $$select public.karne_geri_al(test.n('k_elif'))$$);
select test.ol('deniz');
select test.olur('koç karneyi ayırır', $$select public.karne_geri_al(test.n('k_elif'), true)$$);
select test.deger('bekleyenlere döner', $$select durum || ' ' || sorun from public.karne where id = test.n('k_elif')$$, 'bekliyor kisi');
select test.ol('sevgi');
select test.satir('veli gördüğü denemede "silindi" görür', $$select 1 from public.deneme where id = test.n('d_elif') and silindi_at is not null$$, 1);
select test.satir('... sayılar yok', $$select 1 from public.deneme_ders where deneme_id = test.n('d_elif')$$, 0);
select test.sahne();
select test.deger('başka çocuğun sayısı hiçbir yerde kalmaz', $$select ((select count(*) from public.deneme_ders where deneme_id = test.n('d_elif'))
  + (select count(*) from public.deneme_kazanimi where deneme_id = test.n('d_elif')) + (select count(*) from public.deneme_duzeltmesi where deneme_id = test.n('d_elif')))::text$$, '0');
select test.ol('elif');
select test.ret('öğrenci geri alınan karneyi geri getiremez', $$select public.deneme_geri_getir(test.n('d_elif'))$$);

-- 8. Son toplu kaydı geri alma
select test.ol('mine');
select test.ret('öbür koçun geri alacak kaydı yok', 'select public.karne_kaydini_geri_al()');
select test.sahne();
update public.karne_kaydi set kaydedildi_at = now() - interval '25 hours' where geri_alindi_at is null;
select test.ol('deniz');
select test.ret('24 saat sonra toplu geri alınmaz', 'select public.karne_kaydini_geri_al()');
select test.sahne();
update public.karne_kaydi set kaydedildi_at = now() where geri_alindi_at is null;
select test.ol('deniz');
select test.deger('son kayıt geri alınır (ayrılan sayılmaz)', 'select public.karne_kaydini_geri_al()::text', '1');
select test.ret('ikinci kez basınca önceki kayıt gitmez', 'select public.karne_kaydini_geri_al()');
select test.sahne();
select test.satir('veli görmediyse deneme hiç kalmaz', $$select 1 from public.deneme where id = test.n('d_kerem')$$, 0);

-- 9. Elle girilmiş denemenin karnesi: tek kayıt, ilk saat, geri alınca eski hâli
select test.ol('elif');
insert into test.not_ select 'elle', public.deneme_kaydet(test.k('elif'), test.n('sablon'), 'karneli  DENEME', gizli.bugun() - 3,
  jsonb_build_array(jsonb_build_object('ders_id', test.n('mat'), 'dogru', 15, 'yanlis', 2, 'bos', 3), jsonb_build_object('ders_id', test.n('tur'), 'dogru', 20, 'yanlis', 0, 'bos', 0)));
select test.sahne();
update public.deneme set veliye_acik_at = now() + interval '2 hours' where id = test.n('elle');
select test.ekle('k_elle', 'f_ikinci', test.okunan('Elif Naz Nalbant', '8/A', 3, 2, 14.00, gizli.bugun() - 3));
select test.ol('deniz');
select test.deger('aynı deneme tek kayıt kalır', $$select deneme::text from public.karne_kaydet(array[test.n('k_elle')])$$, test.n('elle')::text);
select test.satir('ilk veli saati değişmez', $$select 1 from public.deneme where id = test.n('elle') and veliye_acik_at < now() + interval '2 hours'$$, 1);
select test.deger('karnedeki sayı geçer', $$select yanlis::text from public.deneme_ders where deneme_id = test.n('elle') and ders_id = test.n('mat')$$, '3');
select test.satir('karnede olmayan ders durur', $$select 1 from public.deneme_ders where deneme_id = test.n('elle')$$, 2);
select test.ol('elif');
select test.deger('öğrenci eski sayısını görür', $$select x ->> 'yanlis' from public.karne_bilgisi(test.n('elle')), jsonb_array_elements(onceki_dersler) x where x ->> 'ders_id' = test.n('mat')::text$$, '2');
select test.sahne();
select test.ekle('k_farkli', 'f_ikinci', test.okunan('Elif Naz Nalbant', '8/A', 5, 2, 11.33, gizli.bugun() - 3));
select test.ol('deniz');
select test.satir('farklı ikinci karne kendiliğinden geçmez', $$select * from public.karne_kaydet(array[test.n('k_farkli')])$$, 0);
select test.deger('... koça sorulur', $$select sorun from public.karne where id = test.n('k_farkli')$$, 'iki_karne');
select test.deger('koç bunun geçmesini seçer', $$select coalesce(public.karne_coz(test.n('k_farkli'), p_yerine_gecsin => true), 'hazır')$$, 'hazır');
select test.satir('... geçer', $$select * from public.karne_kaydet(array[test.n('k_farkli')])$$, 1);
select test.ol('elif');
select public.deneme_konu_sec(test.n('elle'), array[test.n('Fiilimsiler')]);
select test.ol('deniz');
select test.ret('önce sonraki karne geri alınır', $$select public.karne_geri_al(test.n('k_elle'))$$);
select test.olur('sonraki geri alınır', $$select public.karne_geri_al(test.n('k_farkli'))$$);
select test.deger('önceki karne döner', $$select yanlis::text || ' ' || (select count(*) from public.deneme_kazanimi where deneme_id = test.n('elle')) from public.deneme_ders where deneme_id = test.n('elle') and ders_id = test.n('mat')$$, '3 2');
select test.sahne();
update public.deneme set veliye_acik_at = now() - interval '1 minute' where id = test.n('elle');
select test.ol('deniz');
select test.olur('ilki de geri alınır', $$select public.karne_geri_al(test.n('k_elle'))$$);
select test.satir('yanlış karnenin neti izlerde de kalmaz', $$select 1 from public.deneme_duzeltmesi where deneme_id = test.n('elle')$$, 0);
select test.satir('o karneyle seçilen konu da kalkar', $$select 1 from public.deneme_eksigi where deneme_id = test.n('elle')$$, 0);
select test.deger('elle girilen hâli döner', $$select yanlis::text || coalesce(d.yayin, '-') || coalesce(d.karne_yuklendi_at::text, '-') from public.deneme_ders dd join public.deneme d on d.id = dd.deneme_id where dd.deneme_id = test.n('elle') and dd.ders_id = test.n('mat')$$, '2--');

-- 10. Öğrencinin kendi karnesi
select test.sahne();
select test.ekle('k_kendi', 'f_elif', test.okunan('Elif Naz Nalbant', '8/A', null, 2, 14.00, gizli.bugun() - 5));
select test.ekle('k_kendi2', 'f_elif', test.okunan('Elif Naz Nalbant', '8/A', 4, 2, 12.67, gizli.bugun() - 5));
select test.ol('kerem');
select test.yetkisiz('başka öğrenci çözemez', $$select public.karne_coz(test.n('k_kendi'), p_karnede_boyle => true)$$);
select test.ol('elif');
select test.satir('eksik sayı varken kaydedilmez', $$select * from public.karne_kaydet(array[test.n('k_kendi')])$$, 0);
select test.yetkisiz('öğrenci kişi seçemez', $$select public.karne_coz(test.n('k_kendi'), test.k('elif'))$$);
select test.yetkisiz('öğrenci iki karneden seçemez', $$select public.karne_coz(test.n('k_kendi'), p_yerine_gecsin => true)$$);
select test.yetkisiz('öğrenci "istendi" diyemez', $$select public.karne_beklet(test.n('k_kendi'), 'istendi')$$);
select test.deger('eksik sayıyı yazar', $$select coalesce(public.karne_coz(test.n('k_kendi'), p_dersler => test.d(15, 3, 2, 14) -> 'dersler'), 'hazır')$$, 'hazır');
select test.satir('kaydeder', $$select * from public.karne_kaydet(array[test.n('k_kendi')])$$, 1);
select test.satir('kendi farklı ikinci karnesi koça sorulur', $$select * from public.karne_kaydet(array[test.n('k_kendi2')])$$, 0);
insert into test.not_ select 'd_kendi', deneme_id from public.karne where id = test.n('k_kendi');
select test.ret('kendi yüklediğine itiraz etmez, düzeltir', $$select public.itiraz_et(test.n('d_kendi'), 'sayi_yanlis')$$);
select test.olur('vazgeçer', $$select public.karne_beklet(test.n('k_kendi2'), 'vazgecildi')$$);
select test.sahne();
select test.ekle('k_oyun', 'f_elif', test.okunan('Elif Naz Nalbant', '8/A', 6, 2, 10.00, gizli.bugun() - 5));
select test.ol('elif');
select test.satir('üçüncü karne de sorulur', $$select * from public.karne_kaydet(array[test.n('k_oyun')])$$, 0);
select test.ol('deniz');
select public.karne_coz(test.n('k_oyun'), p_yerine_gecsin => true);
select test.ol('elif');
select public.karne_coz(test.n('k_oyun'), p_dersler => test.d(20, 0, 0, 20) -> 'dersler');
select test.satir('koç onayladıktan sonra sayı değişirse onay düşer', $$select * from public.karne_kaydet(array[test.n('k_oyun')])$$, 0);
select test.sahne();
update public.karne set yerine_gecsin = true where id = test.n('k_oyun');
update public.deneme set itiraz_at = now() where id = test.n('d_kendi');
select test.ol('elif');
select test.satir('öğrenci itirazlı denemenin üstüne yazamaz', $$select * from public.karne_kaydet(array[test.n('k_oyun')])$$, 0);
select test.sahne();
update public.deneme set itiraz_at = null where id = test.n('d_kendi');
select test.ol('elif');
select test.ret('kişisel bilgi yayın adına yazılamaz', $t$do $x$ begin perform public.karne_coz(test.n('k_oyun'), p_yayin => 'Ad 10000000146'); exception when check_violation then raise exception 'engellendi'; end $x$ $t$);
select test.ol('deniz');
select test.ret('öğrencinin yüklediği karne ayrılamaz', $$select public.karne_geri_al(test.n('k_kendi'), true)$$);
select test.sahne();
select test.ekle('k_kendi3', 'f_elif', test.okunan('Elif Naz Nalbant', '8/A', 1, 1, 17.67, gizli.bugun() - 9));
select test.ol('deniz');
select test.yetkisiz('koç öğrencinin karnesini başkasına yazamaz', $$select public.karne_coz(test.n('k_kendi3'), test.k('kerem'))$$);

-- 11. İzli düzeltme ve silme
select test.ol('elif');
select test.olur('açılmış deneme düzeltilir', $$update public.deneme_ders set dogru = 15, yanlis = 3, bos = 2 where deneme_id = test.n('eski')$$);
select test.olur('yayını yazılır', $$select public.deneme_duzelt(test.n('eski'), p_yayin => 'Örnek Dershane')$$);
select test.olur('açılmamış denemenin adı', $$select public.deneme_duzelt(test.n('yeni'), 'Yeni deneme 2')$$);
select test.ret('tarih ileri alınamaz', $$select public.deneme_duzelt(test.n('eski'), p_tarih => gizli.bugun() + 1)$$);
select test.yetkisiz('iz silinemez', 'delete from public.deneme_duzeltmesi');
select test.yetkisiz('iz değiştirilemez', $$update public.deneme_duzeltmesi set eski = 'x'$$);
select test.ol('sevgi');
select test.deger('veli eski ve yeni neti görür', $$select eski || ' ' || yeni from public.deneme_duzeltmesi where deneme_id = test.n('eski') and alan = 'net' order by id desc limit 1$$, '13.00 14.00');
select test.satir('veli yayın değişikliğini görür', $$select 1 from public.deneme_duzeltmesi where deneme_id = test.n('eski') and alan = 'yayin'$$, 1);
select test.satir('veli açılmamışınkini görmez', $$select 1 from public.deneme_duzeltmesi where deneme_id = test.n('yeni')$$, 0);
select test.ol('elif');
select test.satir('açılmamış deneme iz bırakmaz', $$select 1 from public.deneme_duzeltmesi where deneme_id = test.n('yeni')$$, 0);
select test.olur('açılmışı siler', $$select public.deneme_sil(test.n('eski'))$$);
select test.olur('açılmamışı siler', $$select public.deneme_sil(test.n('yeni'))$$);
select test.sahne();
update public.deneme set veliye_acik_at = now() where id = test.n('yeni');
select pg_sleep(0.01);
update public.deneme set silindi_at = veliye_acik_at - interval '1 minute' where id = test.n('yeni');
select test.ol('sevgi');
select test.satir('açılmadan silinen veliye hiç yazmaz', $$select 1 from public.deneme where id = test.n('yeni')$$, 0);
select test.satir('açılmış silinen yazar', $$select 1 from public.deneme where id = test.n('eski') and silindi_at is not null$$, 1);
select test.satir('... sayısız ve izsiz', $$select 1 from public.deneme_ders where deneme_id = test.n('eski') union all select 1 from public.deneme_duzeltmesi where deneme_id = test.n('eski')$$, 0);
select test.yetkisiz('veli geri getiremez', $$select public.deneme_geri_getir(test.n('eski'))$$);
select test.ol('elif');
select test.olur('öğrenci geri getirir', $$select public.deneme_geri_getir(test.n('eski'))$$);
select test.olur('silineni yeniden siler', $$select public.deneme_sil(test.n('eski'))$$);
select test.sahne();
update public.deneme set veliye_acik_at = now() - interval '50 days', silindi_at = now() - interval '31 days' where id = test.n('eski');
select test.ol('elif');
select test.ret('30 gün sonra geri gelmez', $$select public.deneme_geri_getir(test.n('eski'))$$);
select test.satir('... görünmez', $$select 1 from public.deneme where id = test.n('eski')$$, 0);
select test.ol('sevgi');
select test.satir('... velide de', $$select 1 from public.deneme where id = test.n('eski')$$, 0);
select test.sahne();
select test.deger('zamanı gelen kalıcı silinir', 'select sunucu.silinen_denemeleri_temizle()::text', '1');

-- 12. Üç konu
select test.ol('elif');
select test.ret('dörtten fazla konu', $$select public.deneme_konu_sec(test.n('elle'), array(select id from public.konu where onay_at is not null limit 4))$$);
select test.ret('denemede olmayan dersin konusu', $$select public.deneme_konu_sec(test.n('d_kendi'), array[test.n('Fiilimsiler')])$$);
select test.ret('onaysız konu', $$select public.deneme_konu_sec(test.n('elle'), array[test.n('Onaysız konu')])$$);
insert into public.deneme_eksigi (deneme_id, ogrenci_id, konu_id) select test.n('elle'), test.k('elif'), x
  from unnest(array[test.n('Üslü İfadeler'), test.n('Veri Analizi')]) x on conflict do nothing;
select test.olur('konularını seçer', $$select public.deneme_konu_sec(test.n('elle'), array[test.n('Üslü İfadeler'), test.n('Veri Analizi'), test.n('Fiilimsiler')])$$);
select test.olur('değiştirir', $$select public.deneme_konu_sec(test.n('elle'), array[test.n('Fiilimsiler')])$$);
select test.deger('öbür işaretler durur', $$select count(*) || ' ' || count(*) filter (where programa) from public.deneme_eksigi where deneme_id = test.n('elle')$$, '3 1');
select test.yetkisiz('programa girişi doğrudan yazamaz', $$insert into public.deneme_eksigi (deneme_id, ogrenci_id, konu_id, programa) values (test.n('elle'), test.k('elif'), test.n('Üslü İfadeler'), true)$$);

-- 13. Dosya ömrü
select test.sahne();
select test.satir('bekleyeni olan dosya durur', $$select 1 from sunucu.silinecek_karne_dosyalari() f where f in (test.n('f_sinif'), test.n('f_elif'))$$, 0);
update public.karne_dosyasi set yuklendi_at = now() - interval '25 hours' where id in (test.n('f_sinif'), test.n('f_elif'));
select test.deger('öğrencininki 24 saatte silinir, koçunki durur', $$select string_agg(f::text, ',') from sunucu.silinecek_karne_dosyalari() f where f in (test.n('f_sinif'), test.n('f_elif'))$$, test.n('f_elif')::text);
update public.karne_dosyasi set yuklendi_at = now() - interval '8 days' where id = test.n('f_sinif');
select test.satir('koçunki 7 günde silinir', $$select 1 from sunucu.silinecek_karne_dosyalari() f where f = test.n('f_sinif')$$, 1);
select sunucu.karne_dosyasi_silindi(test.n('f_elif'));
select test.satir('kaydedilmeyen okuma da gider', $$select 1 from public.karne where id = test.n('k_kendi3')$$, 0);
select test.satir('kaydedilenden ad ve okunan silinir', $$select 1 from public.karne where id = test.n('k_kendi') and karnedeki_ad is null and dersler = '[]' and kazanimlar = '[]'$$, 1);
select test.ol('deniz');
select test.olur('dosya silindikten sonra da geri alınır', $$select public.karne_geri_al(test.n('k_kendi'))$$);

-- 14. Koç değişince
select test.sahne();
select test.ekle('k_son', 'f_ikinci', test.okunan('Elif Naz Nalbant', '8/A', 1, 1, 17.67, gizli.bugun() - 11));
select test.ekle('k_devir', 'f_ikinci', test.okunan('Elif Naz Nalbant', '8/A', 1, 1, 17.67, gizli.bugun() - 12));
select test.ol('deniz');
select test.satir('koç devirden önce kaydeder', $$select * from public.karne_kaydet(array[test.n('k_devir')])$$, 1);
select test.sahne();
update public.ogrenci set koc_id = test.k('mine') where id = test.k('elif');
select test.ol('mine');
select test.ret('yeni koç ayırınca karne eski koça dönmesin', $$select public.karne_geri_al(test.n('k_devir'), true)$$);
select test.olur('yeni koç geri alır', $$select public.karne_geri_al(test.n('k_devir'))$$);
select test.ol('deniz');
select test.satir('eski koç, yüklediği karneyi de göremez', $$select 1 from public.karne where id = test.n('k_son')$$, 0);
select test.yetkisiz('... kaydedemez', $$select * from public.karne_kaydet(array[test.n('k_son')])$$);
select test.satir('... dosyasındaki öbür karneler durur', $$select 1 from public.karne where id = test.n('k_toprak')$$, 1);
