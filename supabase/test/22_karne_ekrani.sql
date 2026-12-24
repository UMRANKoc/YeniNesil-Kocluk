-- Karne ekranları: yükleme, koçun kararları, öğrencinin kontrolü, itiraz, notlar, günlük silme.

create table test.not_ (ad text primary key, id uuid);
create function test.n(p text) returns uuid language sql stable security definer as $$ select id from test.not_ where ad = p $$;
insert into test.not_
select 'mat', id from public.ders where sinav = 'LGS' and ad = 'Matematik'
union all select 'sablon', id from public.sinav_sablonu where ad = 'LGS 2027';
insert into public.konu (ders_id, program, sinif, ad, onaylayan, onay_at) values
  (test.n('mat'), '2018', '8', 'Basınçlı Kaplar', 'Örnek', now()), (test.n('mat'), '2018', '8', 'Olasılık', 'Örnek', now()), (test.n('mat'), '2018', '8', 'Renk', 'Örnek', now());
insert into test.not_ select ad, id from public.konu where ad in ('Olasılık', 'Renk');
delete from public.karne_dosyasi; delete from public.karne;

create function test.kn(p_kisi text, p_y int, p_b int, p_net numeric, p_ek jsonb default '{}') returns jsonb language sql stable as $$
  select jsonb_build_object('sablon_id', test.n('sablon'), 'yayin', 'Örnek Dershane', 'ad', 'Örnek 4', 'tarih', gizli.bugun(), 'karnedeki_ad', upper(p_kisi), 'kisi', test.k(p_kisi),
    'dersler', jsonb_build_array(jsonb_build_object('ders_id', test.n('mat'), 'yanlis', p_y, 'bos', p_b, 'net', p_net)),
    'kazanimlar', jsonb_build_array(jsonb_build_object('ders_id', test.n('mat'), 'cumle', 'Rengi ayırt eder', 'yanlis', 1, 'bos', 0),
      jsonb_build_object('ders_id', test.n('mat'), 'cumle', 'Günlük problemleri çözer', 'yanlis', 1, 'bos', 0))) || p_ek $$;
create function test.yukle(variadic p jsonb[]) returns void language sql as $$ select public.karne_yukle('okundu', to_jsonb(p)) $$;
create function test.dosya() returns jsonb language sql stable as $$ select public.karneleri_oku() -> 'dosya' $$;
create function test.krn(p int) returns jsonb language sql stable as $$ select test.dosya() -> 'karneler' -> p $$;
create function test.yaz(p_tur text, p int default null, p_ek jsonb default '{}') returns void language sql as $$
  select public.karneleri_yaz(jsonb_build_object('tur', p_tur) || case when p is null then '{}' else jsonb_build_object('sayfa', test.krn(p) ->> 'id') end || p_ek) $$;
create function test.sayi(p_y int, p_b int, p_boyle boolean default null) returns jsonb language sql stable as $$
  select jsonb_build_object('boyle', p_boyle, 'dersler', jsonb_build_array(jsonb_build_object('ders_id', test.n('mat'), 'yanlis', p_y, 'bos', p_b))) $$;
create function test.isaretli(p text) returns text language sql stable security definer as $$
  select string_agg(k.ad, ',' order by k.ad) from public.deneme_eksigi e join public.konu k on k.id = e.konu_id join public.deneme d on d.id = e.deneme_id
  where d.ogrenci_id = test.k(p) and d.karne_yuklendi_at is not null and d.silindi_at is null and e.isaretli $$;
create function test.karneli(p text) returns uuid language sql stable security definer as $$
  select id from public.deneme where ogrenci_id = test.k(p) and karne_yuklendi_at is not null and silindi_at is null order by girildi_at desc limit 1 $$;
grant execute on all functions in schema test to anon, authenticated;

-- 1. Yükleme
select test.sahne();
update public.ayar set deger = 'false' where anahtar = 'karne_yukleme_acik';
select test.ol('deniz');
select test.ret('ayar kapalıyken yüklenmez', $$select test.yukle(test.kn('elif', 3, 2, 14))$$);
select test.deger('... ekran bilir', $$select public.karneleri_oku() ->> 'acik'$$, 'false');
select test.sahne();
update public.ayar set deger = 'true' where anahtar = 'karne_yukleme_acik';
select test.ol('deniz');
select test.ret('karnesiz "okundu" olmaz', $$select public.karne_yukle('okundu', '[]')$$);
select test.ret('durum tanınmaz', $$select public.karne_yukle('x', '[]')$$);
select test.yetkisiz('başka koçun öğrencisine yazılmaz', $$select test.yukle(test.kn('toprak', 3, 2, 14))$$);
select test.olur('koç yükler', $$select test.yukle(
  test.kn('elif', 3, 2, 14), test.kn('kerem', 4, 1, 18), test.kn('kerem', 1, 1, 17.67, jsonb_build_object('kisi', null, 'karnedeki_ad', 'K. AKIN', 'neden', 'Aynı adda iki öğrenci var', 'adaylar', jsonb_build_array(test.k('kerem'), test.k('toprak')))))$$);
select test.deger('sıra korunur, sorunlar bulunur', $$select string_agg(coalesce(x ->> 'sorun', 'hazır'), ' ' order by n) from jsonb_array_elements(test.dosya() -> 'karneler') with ordinality y (x, n)$$, 'hazır sayi kisi');
select test.deger('aday yalnız kendi öğrencisidir', $$select test.krn(2) ->> 'adaylar'$$, jsonb_build_array(test.k('kerem'))::text);
select test.ol('mine');
select test.deger('öbür koç görmez', $$select coalesce(public.karneleri_oku() ->> 'dosya', 'yok')$$, 'yok');
select test.ol('elif');
select test.deger('kaydedilmeden öğrenci görmez', $$select coalesce(public.karne_haberi(), 'yok') || coalesce(public.karnem() ->> 'durum', 'yok')$$, 'yokyok');

-- 2. Kararlar
select test.ol('deniz');
select test.ret('dosyada karnesi olan öğrenciye ikincisi yazılmaz', $$select test.yaz('kisi', 2, jsonb_build_object('kisi', test.k('kerem')))$$);
select test.olur('sayıyı düzeltir', $$select test.yaz('sayi', 1, test.sayi(4, 1))$$);
select test.deger('karnedeki net tutmuyorsa hâlâ sorulur', $$select test.krn(1) ->> 'sorun'$$, 'sayi');
select test.olur('"böyle yazıyor" der', $$select test.yaz('sayi', 1, test.sayi(4, 1, true))$$);
select test.deger('... hazır', $$select coalesce(test.krn(1) ->> 'sorun', 'hazır') || ' ' || (test.krn(1) ->> 'cozuldu')$$, 'hazır true');
select test.olur('kararını geri alır', $$select test.yaz('ayir', 1)$$);
select test.deger('... soru yeniden açılır, kişi durur', $$select (test.krn(1) ->> 'sorun') || ' ' || (test.krn(1) ->> 'cozuldu') || ' ' || (test.krn(1) ->> 'kisi' = test.k('kerem')::text)$$, 'sayi false true');
select test.olur('hazır karneyi ayırır', $$select test.yaz('ayir', 0)$$);
select test.deger('... kişisi durur', $$select (test.krn(0) ->> 'durum') || ' ' || (test.krn(0) ->> 'kisi' = test.k('elif')::text)$$, 'bekletildi true');
select test.ret('ayrılan kaydedilmez', $$select test.yaz('kaydet')$$);
select test.deger('...', $$select jsonb_array_length(test.dosya() -> 'kayitlar')::text$$, '0');
select test.olur('geri koyar', $$select test.yaz('geriKoy', 0)$$);
select test.olur('öğrenciden ister', $$select test.yaz('iste', 1)$$);
select test.ol('kerem');
select test.deger('öğrenci isteği görür', 'select public.karne_haberi()', 'istendi');

-- 3. Kaydetme
select test.ol('deniz');
select test.olur('hazır olan kaydedilir', $$select test.yaz('kaydet')$$);
select test.deger('kayıt yazar', $$select jsonb_array_length(test.dosya() -> 'kayitlar' -> 0 -> 'karneler') || ' ' || (test.krn(0) ->> 'durum')$$, '1 kaydedildi');
select test.deger('yumuşayan konu adı da bağlanır, işaret kazanımdan gelir', $$select test.isaretli('elif')$$, 'Renk');
select test.ret('kaydedilen karneye karar verilmez', $$select test.yaz('sayi', 0, test.sayi(1, 1))$$);
select test.ol('elif');
select test.deger('öğrenciye haber düşer', 'select public.karne_haberi()', 'geldi');
select test.ol('deniz');
select test.olur('kazanımı bağlar', $$select public.karneleri_yaz(jsonb_build_object('tur', 'kazanim', 'yayin', 'Örnek Dershane', 'ders_id', test.n('mat'), 'cumle', 'Günlük problemleri çözer', 'konu_id', test.n('Olasılık')))$$);
select test.deger('işaretler yenilenir', $$select test.isaretli('elif')$$, 'Olasılık,Renk');
select test.deger('bağ ekrana döner', $$select jsonb_array_length(public.karneleri_oku() -> 'baglar')::text$$, '1');
select test.yetkisiz('karnede geçmeyen cümle bağlanmaz', $$select public.karneleri_yaz(jsonb_build_object('tur', 'kazanim', 'yayin', 'Başka', 'ders_id', test.n('mat'), 'cumle', 'x', 'konu_id', null))$$);
select test.olur('son kaydı geri alır', $$select test.yaz('sonKaydiGeri')$$);
select test.deger('... karne listede hazır durur', $$select (test.krn(0) ->> 'durum') || ' ' || jsonb_array_length(test.dosya() -> 'kayitlar') || ' ' || coalesce(test.karneli('elif')::text, 'yok')$$, 'bekliyor 0 yok');
select test.olur('yeniden kaydeder', $$select test.yaz('kaydet')$$);

-- 4. İtiraz
select test.ol('elif');
select public.itiraz_et(test.karneli('elif'), 'sayi_yanlis', test.n('mat'));
select test.ol('deniz');
select test.deger('itiraz koça düşer', $$select string_agg(x ->> 'tur', ',') from jsonb_array_elements(public.karneleri_oku() -> 'notlar') x where x ->> 'deneme' = test.karneli('elif')::text$$, 'itiraz');
select test.ret('soruyu aşan sayı yazılmaz', $$select public.karneleri_yaz(jsonb_build_object('tur', 'itiraz', 'deneme', test.karneli('elif'), 'karar', 'duzelt') || test.sayi(19, 5))$$);
select test.ol('mine');
select test.yetkisiz('öbür koç karar veremez', $$select public.karneleri_yaz(jsonb_build_object('tur', 'itiraz', 'deneme', test.karneli('elif'), 'karar', 'dogru'))$$);
select test.ol('deniz');
select test.olur('koç düzeltir', $$select public.karneleri_yaz(jsonb_build_object('tur', 'itiraz', 'deneme', test.karneli('elif'), 'karar', 'duzelt') || test.sayi(2, 2))$$);
select test.deger('sayı ve itiraz', $$select dd.dogru || ' ' || (d.itiraz_at is null) from public.deneme d join public.deneme_ders dd on dd.deneme_id = d.id where d.id = test.karneli('elif')$$, '16 true');
select test.ol('elif');
select public.karneye_bak(test.karneli('elif'));
select test.deger('bakınca haber kalkar', $$select coalesce(public.karne_haberi(), 'yok')$$, 'yok');

-- 5. Öğrencinin kendi karnesi
select test.ol('kerem');
select test.ret('öğrenci tek karne yükler', $$select test.yukle(test.kn('kerem', 3, 2, 14), test.kn('kerem', 3, 2, 14))$$);
select test.olur('okunamayan yükleme', $$select public.karne_yukle('taninmadi')$$);
select test.deger('... nedeni durur', $$select public.karnem() ->> 'durum'$$, 'taninmadi');
select test.olur('öğrenci yükler', $$select test.yukle(test.kn('elif', 3, 2, 14, '{"yayin": null}'))$$);
select test.sahne();
select test.satir('başkasını gösteremez, ad yazılmaz', $$select 1 from public.karne where yukleyen_id = test.k('kerem') and ogrenci_id = test.k('kerem') and karnedeki_ad is null$$, 1);
select test.ol('kerem');
select test.deger('kontrol bekler', $$select public.karne_haberi() || ' ' || (public.karnem() ->> 'durum')$$, 'okundu okundu');
select test.ret('yayın yazılmadan kaydedilmez', $$select public.karnemi_kaydet(gen_random_uuid(), '', 'x', gizli.bugun(), test.sayi(3, 2) -> 'dersler')$$);
select test.ret('tutmayan sayı sorulur', $$select public.karnemi_kaydet(gen_random_uuid(), 'Örnek', 'Örnek 4', gizli.bugun(), test.sayi(5, 2) -> 'dersler')$$);
select test.sahne();
insert into test.not_ values ('yeni', gen_random_uuid());
select test.ol('kerem');
select test.olur('kaydeder', $$select public.karnemi_kaydet(test.n('yeni'), 'Örnek', 'Örnek 4', gizli.bugun(), test.sayi(5, 2) -> 'dersler', true)$$);
select test.olur('ikinci kez gelen iş bir şey değiştirmez', $$select public.karnemi_kaydet(test.n('yeni'), 'Örnek', 'Örnek 4', gizli.bugun(), test.sayi(9, 2) -> 'dersler', true)$$);
select test.deger('numarayı telefon verir', $$select string_agg(yanlis::text, ',') from public.deneme_ders where deneme_id = test.n('yeni')$$, '5');
select test.deger('okuma silinir', $$select coalesce(public.karnem() ->> 'durum', 'yok') || coalesce(public.karne_haberi(), 'yok')$$, 'yokyok');
select test.ol('deniz');
select test.deger('koç "böyle" notunu görür, istediği karne listesinden kalkar', $$select (select count(*) from jsonb_array_elements(public.karneleri_oku() -> 'notlar') x where x ->> 'tur' = 'boyle') || ' ' || jsonb_array_length(test.dosya() -> 'karneler')$$, '1 2');
select public.karneleri_yaz(jsonb_build_object('tur', 'not', 'id', (select x ->> 'id' from jsonb_array_elements(public.karneleri_oku() -> 'notlar') x where x ->> 'tur' = 'boyle')));
select test.deger('baktığı not kalkar', $$select count(*)::text from jsonb_array_elements(public.karneleri_oku() -> 'notlar') x where x ->> 'tur' = 'boyle'$$, '0');

-- 6. Aynı denemenin ikinci karnesi
select test.olur('yeni dosya eskisinin yerine geçer', $$select test.yukle(test.kn('kerem', 3, 2, 14, '{"yayin": null, "ad": null}'))$$);
select test.deger('kaydedilen durur', $$select (test.karneli('elif') is not null)::text$$, 'true');
select test.deger('yazmayan bilgi sorulur', $$select test.krn(0) ->> 'sorun'$$, 'bilgi');
select test.ret('ileri tarih olmaz', $$select test.yaz('bilgi', null, jsonb_build_object('yayin', 'Örnek', 'ad', 'Örnek 4', 'tarih', gizli.bugun() + 1))$$);
select test.olur('hepsine yazılır', $$select test.yaz('bilgi', null, jsonb_build_object('yayin', 'Örnek', 'ad', 'Örnek 4', 'tarih', gizli.bugun()))$$);
select test.yaz('kaydet');
select test.deger('farklı karne sorulur', $$select test.krn(0) ->> 'sorun'$$, 'iki_karne');
select test.olur('koç yenisini geçirir', $$select test.yaz('yerine', 0)$$);
select test.yaz('kaydet');
select test.deger('sayılar yenilenir', $$select string_agg(yanlis::text, ',') from public.deneme_ders where deneme_id = test.n('yeni')$$, '3');

-- 7. Silme
select test.sahne();
select sunucu.yonetim_gunluk();
select test.ol('deniz');
select test.deger('biten yükleme 24 saat durur, geri alınabilir', $$select (test.dosya() is not null)::text$$, 'true');
select test.sahne();
update public.karne set kaydedildi_at = now() - interval '25 hours' where dosya_id is not null and durum = 'kaydedildi';
select sunucu.yonetim_gunluk();
select test.satir('sonra okunanlar silinir', 'select 1 from public.karne_dosyasi', 0);
select test.satir('denemeler kalır', $$select 1 from public.deneme where id = test.n('yeni')$$, 1);
