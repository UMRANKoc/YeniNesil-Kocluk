-- Günler tarihe bağlıdır, öğrenci ve koç aynı kaydı yazar, veli göremez.
-- Seçimler gelecek hafta için yapılır; test haftanın hangi günü çalışırsa çalışsın aynı sonucu verir.

create function test.h(p int) returns date language sql stable as $$ select date_trunc('week', gizli.bugun())::date + 7 * p $$;
-- Haftanın yedi günü tek satırda: C çalışırım, D dershane, A az, X çalışamam, - dinlenme, T tatil.
create function test.hafta_yaz(p text, h int) returns text language sql stable as $$
  select string_agg(case secim when 'calisir' then 'C' when 'dershane' then 'D' when 'az' then 'A' when 'calisamaz' then 'X' when 'dinlenme' then '-' else 'T' end, '' order by gun)
  from public.haftanin_gunleri(test.k(p), test.h(h)) $$;
create function test.sinirlar(p text, h int) returns text language sql stable as $$
  select string_agg(sinir::text, '' order by gun) || '=' || sum(sinir) from public.haftanin_gunleri(test.k(p), test.h(h)) $$;
create function test.g(h int, i int, s text) returns jsonb language sql stable as $$ select jsonb_build_object('gun', test.h(h) + i - 1, 'secim', s) $$;
grant execute on all functions in schema test to anon, authenticated;
delete from public.tatil;
delete from public.ogrenci_gunu;
delete from public.hafta_yaniti;
delete from public.dershane_dersi;
delete from public.baslangic_yaniti where ogrenci_id = test.k('kerem');
insert into public.dershane_dersi (ogrenci_id, gun, ders_id)
select test.k('elif'), g, (select id from public.ders where sinav = 'LGS' limit 1) from unnest(array[2, 4, 6]) g;

-- Hazır gelen günler ve sınırlar (tasarımdaki örnek veri)
select test.ol('elif');
select test.deger('koçun girdiği dershane günleri hazır gelir', $$select test.hafta_yaz('elif', 1)$$, 'CDCDCD-');
select test.deger('LGS sınırı', $$select test.sinirlar('elif', 1)$$, '3232320=15');
select test.ol('kerem');
select test.deger('dershanesiz öğrenci', $$select test.hafta_yaz('kerem', 1) || test.sinirlar('kerem', 1)$$, 'CCCCCC-3333330=18');
select test.sahne();
insert into public.tatil values (test.h(1) + 4, 'Uydurma tatil');
select test.ol('elif');
select test.deger('tatilde görev yok', $$select test.hafta_yaz('elif', 1) || test.sinirlar('elif', 1)$$, 'CDCDTD-3232020=12');
select test.ret('öğrenci tatili değiştiremez', $$select public.gunleri_yaz(test.k('elif'), jsonb_build_array(test.g(1, 5, 'calisir')))$$);
select test.ol('irmak');
select test.olur('mezun çarşamba az çalışır', $$select public.gunleri_yaz(test.k('irmak'), jsonb_build_array(test.g(1, 3, 'az')))$$);
select test.deger('az, günün sınırının yarısıdır', $$select test.sinirlar('irmak', 1)$$, '6636060=27');
select test.ol('toprak');
select test.deger('12. sınıf, dershanesiz hafta', $$select test.sinirlar('toprak', 1)$$, '4444050=21');
select test.olur('... bir ders günü', $$select public.gunleri_yaz(test.k('toprak'), jsonb_build_array(test.g(1, 6, 'dershane'), test.g(1, 1, 'az')))$$);
select test.deger('dershaneli haftada sınır düşer', $$select test.sinirlar('toprak', 1)$$, '1333020=12');
select test.sahne();
delete from public.tatil;

-- Yanıt ve devralma
select test.ol('elif');
select test.olur('öğrenci haftasını yanıtlar', $$select public.haftayi_yanitla(test.h(1), 'boyle', jsonb_build_array(test.g(1, 2, 'calisir'), test.g(1, 3, 'calisamaz')))$$);
select test.deger('seçtiği günler', $$select test.hafta_yaz('elif', 1)$$, 'CCXDCD-');
select test.satir('onayladığı yedi gün sabitlenir', $$select 1 from public.ogrenci_gunu where ogrenci_id = test.k('elif') and gun >= test.h(1)$$, 7);
select test.deger('sonraki hafta bunu devralır', $$select test.hafta_yaz('elif', 2)$$, 'CCXDCD-');
select test.ret('başka haftanın günü bu yanıta giremez', $$select public.haftayi_yanitla(test.h(1), 'boyle', jsonb_build_array(test.g(2, 2, 'az')))$$);
select test.ret('üç hafta sonrası yanıtlanmaz', $$select public.haftayi_yanitla(test.h(3), 'ayni')$$);
select test.ret('pazartesi olmayan hafta yanıtlanmaz', $$select public.haftayi_yanitla(test.h(1) + 1, 'ayni')$$);
select test.ret('bugün değiştirilemez', $$select public.gunleri_yaz(test.k('elif'), jsonb_build_array(jsonb_build_object('gun', gizli.bugun(), 'secim', 'calisamaz')))$$);
select test.ret('çok uzak gün yazılamaz', $$select public.gunleri_yaz(test.k('elif'), jsonb_build_array(test.g(4, 1, 'az')))$$);
select test.ret('öğrenci kendine dinlenme günü veremez', $$select public.gunleri_yaz(test.k('elif'), jsonb_build_array(test.g(1, 3, 'dinlenme')))$$);
select test.ret('satıra doğrudan yazılamaz', $$insert into public.ogrenci_gunu (ogrenci_id, gun, secim, ogrenci_secimi, yazan) values (test.k('elif'), gizli.bugun(), 'calisamaz', 'calisamaz', 'ogrenci')$$);

-- Koç aynı kaydı yazar
select test.ol('deniz');
select test.deger('koç öğrencinin günlerini görür', $$select test.hafta_yaz('elif', 1)$$, 'CCXDCD-');
select test.olur('koç perşembeyi değiştirir', $$select public.gunleri_yaz(test.k('elif'), jsonb_build_array(test.g(1, 4, 'calisir')))$$);
select test.ol('elif');
select test.deger('öğrenci koçun değiştirdiğini görür', $$select secim || yazan || ogrenci_secimi from public.haftanin_gunleri(test.k('elif'), test.h(1)) where gun = test.h(1) + 3$$, 'calisirkocdershane');
select test.deger('koçun değişikliği sonraki haftaya geçmez', $$select test.hafta_yaz('elif', 2)$$, 'CCXDCD-');
select test.olur('öğrenci son yazan olur', $$select public.gunleri_yaz(test.k('elif'), jsonb_build_array(test.g(1, 4, 'az')))$$);
select test.deger('son yazan geçerlidir', $$select secim || yazan from public.haftanin_gunleri(test.k('elif'), test.h(1)) where gun = test.h(1) + 3$$, 'azogrenci');
select test.ol('deniz');
select test.olur('koç dinlenme verir', $$select public.gunleri_yaz(test.k('elif'), jsonb_build_array(test.g(1, 1, 'dinlenme')))$$);
select test.deger('... geçerli olur', $$select test.hafta_yaz('elif', 1)$$, '-CXACD-');
select test.olur('koç geri alır', $$select public.gunleri_yaz(test.k('elif'), jsonb_build_array(test.g(1, 1, null)))$$);
select test.deger('... öğrencinin yanıtı döner', $$select test.hafta_yaz('elif', 1)$$, 'CCXACD-');
select test.olur('koç yanıtlanmamış güne yazar', $$select public.gunleri_yaz(test.k('elif'), jsonb_build_array(test.g(2, 1, 'calisamaz')))$$);
select test.olur('... geri alır', $$select public.gunleri_yaz(test.k('elif'), jsonb_build_array(test.g(2, 1, null)))$$);
select test.satir('... satır kalmaz', $$select 1 from public.ogrenci_gunu where ogrenci_id = test.k('elif') and gun >= test.h(2)$$, 0);
select test.ret('koç geçmişi değiştiremez', $$select public.gunleri_yaz(test.k('elif'), jsonb_build_array(jsonb_build_object('gun', gizli.bugun() - 1, 'secim', 'az')))$$);
select test.ol('yonetici');
select test.satir('koçun değişikliği kayda geçer', $$select 1 from public.islem_kaydi where tablo = 'ogrenci_gunu' and yapan_id = test.k('deniz') and ogrenci_id = test.k('elif') limit 1$$, 1);
select test.ol('mine');
select test.satir('başka koç günleri göremez', $$select 1 from public.haftanin_gunleri(test.k('elif'), test.h(1))$$, 0);

-- "Henüz bilmiyorum" ve yanıtlanmamış hafta
select test.ol('kerem');
select test.olur('"Henüz bilmiyorum"', $$select public.haftayi_yanitla(test.h(1), 'belirsiz')$$);
select test.satir('... gün sabitlemez', 'select 1 from public.ogrenci_gunu', 0);
select test.satir('... koç bunu bilir', $$select 1 from public.hafta_yaniti where yanit = 'belirsiz'$$, 1);
select test.deger('... ilk ekran bir daha çıkmaz', 'select baslangic_tamam::text from public.durumum()', 'true');

-- Dinlenme günü
select test.olur('pazar açılır', $$select public.gunleri_yaz(test.k('kerem'), jsonb_build_array(test.g(1, 7, 'calisir')))$$);
select test.deger('dinlenme cumartesiye geçer', $$select test.hafta_yaz('kerem', 1)$$, 'CCCCC-C');
select test.olur('cumartesi dershane olur', $$select public.gunleri_yaz(test.k('kerem'), jsonb_build_array(test.g(1, 6, 'dershane')))$$);
select test.deger('dinlenme ilk çalışılan güne geçer', $$select test.hafta_yaz('kerem', 1)$$, '-CCCCDC');
select test.olur('bir gün çalışamaz', $$select public.gunleri_yaz(test.k('kerem'), jsonb_build_array(test.g(1, 3, 'calisamaz')))$$);
select test.deger('dinlenme o gündür, ayrıca verilmez', $$select test.hafta_yaz('kerem', 1)$$, 'CCXCCDC');
select test.olur('pazar yine dinlenme olur', $$select public.gunleri_yaz(test.k('kerem'), jsonb_build_array(test.g(1, 7, 'dinlenme'), test.g(1, 3, 'calisir')))$$);
select test.deger('eski yerine döner', $$select test.hafta_yaz('kerem', 1)$$, 'CCCCCD-');
select test.olur('hepsi dershane', $$select public.gunleri_yaz(test.k('kerem'), (select jsonb_agg(test.g(1, i, 'dershane')) from generate_series(1, 7) i))$$);
select test.deger('uygun gün yoksa pazar boş kalır', $$select test.hafta_yaz('kerem', 1)$$, 'DDDDDD-');

-- Yanıtlanmış hafta, bu hafta değişince değişmez.
select test.sahne();
delete from public.ogrenci_gunu where ogrenci_id = test.k('kerem');
insert into public.ogrenci_gunu (ogrenci_id, gun, secim, ogrenci_secimi, yazan) values (test.k('kerem'), test.h(0), 'az', 'az', 'ogrenci');
select test.ol('kerem');
select public.haftayi_yanitla(test.h(1), 'ayni');
select test.sahne();
update public.ogrenci_gunu set secim = 'calisamaz', ogrenci_secimi = 'calisamaz' where ogrenci_id = test.k('kerem') and gun = test.h(0);
select test.ol('kerem');
select test.deger('"Aynı" denen hafta sabittir', $$select test.hafta_yaz('kerem', 1)$$, 'ACCCCC-');

-- Süren hafta: boş kalacak gün geçmişte kaldıysa ileride bir gün boşaltılır. Pazar günü denenecek gün yoktur.
select test.sahne();
delete from public.ogrenci_gunu where ogrenci_id = test.k('kerem');
insert into public.ogrenci_gunu (ogrenci_id, gun, secim, ogrenci_secimi, yazan)
select test.k('kerem'), test.h(0) + i, case i when 5 then 'dershane' else 'calisir' end, case i when 5 then 'dershane' else 'calisir' end, 'ogrenci' from generate_series(0, 5) i;
select test.ol('kerem');
select case when gizli.bugun() < test.h(0) + 6 then test.olur('süren haftada pazar açılır', $$select public.gunleri_yaz(test.k('kerem'), jsonb_build_array(test.g(0, 7, 'calisir')))$$) end;
select case when gizli.bugun() < test.h(0) + 6 then test.satir('kalan günlerden biri boş kalır', $$select 1 from public.ogrenci_gunu where secim = 'dinlenme' and yazan = 'site' and gun > gizli.bugun()$$, 1) end;
select case when gizli.bugun() < test.h(0) + 6 then test.olur('öğrenci pazarı geri kapatır', $$select public.gunleri_yaz(test.k('kerem'), jsonb_build_array(test.g(0, 7, 'dinlenme')))$$) end;
select case when gizli.bugun() < test.h(0) + 6 then test.satir('sitenin koyduğu dinlenme kalkar', $$select 1 from public.ogrenci_gunu where yazan = 'site'$$, 0) end;

-- Veli
select test.ol('sevgi');
select test.satir('veli günleri göremez', 'select 1 from public.ogrenci_gunu', 0);
select test.satir('veli haftanın yanıtını göremez', 'select 1 from public.hafta_yaniti', 0);
select test.satir('veli işlemle de okuyamaz', $$select 1 from public.haftanin_gunleri(test.k('elif'), test.h(1))$$, 0);
select test.satir('veli planda gün görmez', $$select 1 from public.veli_haftalik_plan(test.k('elif'), test.h(0)) where gun is not null$$, 0);
select test.satir('... görevleri görür', $$select 1 from public.veli_haftalik_plan(test.k('elif'), test.h(0))$$, 3);
select test.deger('veli geçen haftanın sayısını görür', $$select planlanan::text from public.veli_haftalik_ozet(test.k('elif'), test.h(-1))$$, '3');
select test.ol('elif');
select test.satir('öğrencinin önizlemesi velininkiyle aynıdır', $$select 1 from public.veli_haftalik_plan(test.k('elif'), test.h(0)) where gun is not null$$, 0);
select test.ol('deniz');
select test.satir('koç günleri görür', $$select 1 from public.veli_haftalik_plan(test.k('elif'), test.h(0)) where gun is not null$$, 3);

-- Hesap açarken okul durumu
select test.sahne();
insert into test.kisi (ad, rol) values ('mert', 'ogrenci');
insert into auth.users (id, email) select id, id || '@ornek.invalid' from test.kisi where ad = 'mert';
select sunucu.hesap_ac(test.k('deniz'), test.k('mert'), 'ogrenci', 'Mert', 'Çağ', '{"sinav":"YKS","sinav_yili":2027,"sinif":"12","program":"2018","okul_durumu":"acik_lise"}');
select test.deger('okul durumunu koç girer', $$select okul_durumu from public.ogrenci where id = test.k('mert')$$, 'acik_lise');

-- Koçun tek başına yazdığı satır devralmayı kesmez; tatili yalnız koç açar.
delete from public.ogrenci_gunu where ogrenci_id = test.k('kerem');
insert into public.ogrenci_gunu (ogrenci_id, gun, secim, ogrenci_secimi, yazan) values (test.k('kerem'), test.h(0), 'az', 'az', 'ogrenci');
insert into public.tatil values (test.h(1) + 1, 'Uydurma tatil');
select test.ol('deniz');
select public.gunleri_yaz(test.k('kerem'), jsonb_build_array(test.g(1, 1, 'calisamaz'), test.g(1, 2, 'az')));
select test.deger('koç tatil gününü açar', $$select test.hafta_yaz('kerem', 1)$$, 'XACCCC-');
select test.deger('sonraki hafta öğrencinin eski yanıtını devralır', $$select test.hafta_yaz('kerem', 2)$$, 'ACCCCC-');
