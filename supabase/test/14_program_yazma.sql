-- Koçun taslağı ve gönderdiği program, öğrencinin günü değişince taşınan görevler.
-- Gelecek hafta kullanılır; test haftanın hangi günü çalışırsa çalışsın aynı sonucu verir.

create function test.h(p int) returns date language sql stable as $$ select date_trunc('week', gizli.bugun())::date + 7 * p $$;
create function test.g(i int, s text) returns jsonb language sql stable as $$ select jsonb_build_object('gun', test.h(1) + i, 'secim', s) $$;
-- a: anahtar, i: gün, ek alanlar
create function test.gorev(a text, i int, p jsonb default '{}') returns jsonb language sql stable as $$
  select jsonb_build_object('anahtar', a, 'gun', i, 'is', 'test', 'ders', 'Matematik', 'konu', 'Onaylı konu', 'baslik', 'Örnek ' || a,
    'soru', 12, 'sure', 25, 'neden', 'Son denemede eksik çıktı') || p $$;
create function test.yaz(p_gonder boolean, variadic p jsonb[]) returns void language sql as $$
  select public.program_yaz(test.k('elif'), test.h(1), '{"gerekce": ""}', '[]', to_jsonb(p), p_gonder) $$;
-- Programın görünen görevleri: anahtar ve gün
create function test.liste() returns text language sql stable as $$
  select string_agg(g.anahtar || case when g.sigmadi then '-' else (g.gun - test.h(1))::text end, ' ' order by g.anahtar) from public.gorev g
  join public.haftalik_program p on p.id = g.program_id where p.ogrenci_id = test.k('elif') and p.hafta_basi = test.h(1) and g.silindi_at is null $$;
grant execute on all functions in schema test to anon, authenticated;
delete from public.tatil;

-- Taslak
select test.ol('deniz');
select test.olur('koç taslağı saklar', $$select test.yaz(false, test.gorev('a', 0))$$);
select test.satir('taslakta görevler yazılmaz', $$select 1 from public.gorev where anahtar = 'a'$$, 0);
select test.ret('uzak haftaya program yazılmaz', $$select public.program_yaz(test.k('elif'), test.h(6), '{}')$$);
select test.ret('taslak satırına doğrudan yazılamaz', $$update public.program_taslagi set taslak = '{}'$$);
select test.ol('elif');
select test.satir('öğrenci taslağı göremez', $$select 1 from public.program_taslagi$$, 0);

-- Gönderme
select test.ol('deniz');
select test.ret('boş program gitmez', $$select public.program_yaz(test.k('elif'), test.h(1), '{}', '[]', '[]', true)$$);
select test.ret('sınırdan çok görev gitmez', $$select test.yaz(true, test.gorev('a', 1), test.gorev('b', 1), test.gorev('c', 1))$$);
select test.ret('çalışılmayan güne görev gitmez', $$select test.yaz(true, test.gorev('a', 6))$$);
select test.ret('olmayan ders gitmez', $$select test.yaz(true, test.gorev('a', 0, '{"ders": "Uydurma"}'))$$);
select test.olur('koç programı gönderir', $$select test.yaz(true, test.gorev('a', 0), test.gorev('b', 1), test.gorev('c', 1),
  test.gorev('d', 2, '{"is": "not", "ders": "Dershane", "konu": "Bugün işlediğin ders", "soru": null, "ek": {"genel": true}}'))$$);
select test.deger('görevler yazıldı, eski taslak görevleri çıktı', $$select test.liste()$$, 'a0 b1 c1 d2');
select test.deger('dersi bilinmeyen not veli planında', $$select ders from public.veli_haftalik_plan(test.k('elif'), test.h(1)) where konu is null$$, 'Dershane');
select test.ol('elif');
select test.deger('öğrenci programı görür', $$select test.liste()$$, 'a0 b1 c1 d2');

-- Öğrenci gününü değiştirir
select test.ret('sınırı aşan gün görevler taşınmadan kapanmaz', $$select public.haftam_yaz(test.h(1), jsonb_build_array(test.g(1, 'calisamaz')))$$);
select test.olur('salı kapanır, biri taşınır biri sığmaz', $$select public.haftam_yaz(test.h(1), jsonb_build_array(test.g(1, 'calisamaz')),
  jsonb_build_array(jsonb_build_object('anahtar', 'b', 'gun', test.h(1) + 3), jsonb_build_object('anahtar', 'c', 'gun', null)))$$);
select test.deger('yeni yerler', $$select test.liste()$$, 'a0 b3 c- d2');
select test.ret('görev başka haftaya taşınamaz', $$select public.haftam_yaz(test.h(1), '[]', jsonb_build_array(jsonb_build_object('anahtar', 'b', 'gun', test.h(2))))$$);
select test.ret('dolu güne taşınamaz', $$select public.haftam_yaz(test.h(1), '[]', jsonb_build_array(jsonb_build_object('anahtar', 'b', 'gun', test.h(1) + 1)))$$);
select test.ret('olmayan görev taşınamaz', $$select public.haftam_yaz(test.h(1), '[]', jsonb_build_array(jsonb_build_object('anahtar', 'z', 'gun', test.h(1) + 1)))$$);
select test.ret('görevin içeriğini değiştiremez', $$update public.gorev set soru_sayisi = 1 where anahtar = 'a'$$);
select test.olur('işaretler, takıldığını söyler', $$insert into public.gorev_isareti (gorev_id, ogrenci_id, durum, takildi) select id, ogrenci_id, 'yapildi', true from public.gorev where anahtar = 'a'$$);
select test.ret('başladığı görev taşınamaz', $$select public.haftam_yaz(test.h(1), '[]', jsonb_build_array(jsonb_build_object('anahtar', 'a', 'gun', test.h(1) + 4)))$$);

select test.olur('boş gün kalmayınca ekranın önerdiği gün boşalır', $$select public.haftam_yaz(test.h(1), jsonb_build_array(test.g(1, 'calisir'), test.g(6, 'calisir')), '[]', test.h(1) + 4)$$);
select test.deger('dinlenme önerilen günde', $$select string_agg((gun - test.h(1))::text, ',') from public.haftanin_gunleri(test.k('elif'), test.h(1)) where secim = 'dinlenme'$$, '4');
select test.olur('geri alır', $$select public.haftam_yaz(test.h(1), jsonb_build_array(test.g(1, 'calisamaz'), test.g(6, 'dinlenme')))$$);

-- Koç gönderdiği programı düzeltir
select test.ol('deniz');
select test.olur('başlanan görev listede değişse de kalır', $$select test.yaz(false, test.gorev('a', 4, '{"soru": 5}'), test.gorev('b', 3), test.gorev('e', 5))$$);
select test.deger('sığmayan ve silinen çıktı, yeni geldi', $$select test.liste()$$, 'a0 b3 e5');
select test.deger('başlanan görevin sorusu aynı', $$select soru_sayisi::text from public.gorev where anahtar = 'a'$$, '12');
select test.sahne();
select test.satir('silinen görev kayıtta durur', $$select 1 from public.gorev where anahtar in ('c', 'd') and silindi_at is not null$$, 2);

-- Yarım kalan iş
select test.sahne();
update public.gorev_isareti set durum = 'yarim', yapilan_soru = 7 where ogrenci_id = test.k('elif') and durum = 'yapilmadi';
create table test.yarim as select 'kalan-' || gorev_id as a from public.gorev_isareti where ogrenci_id = test.k('elif') and durum = 'yarim';
create table test.baskasi as select 'kalan-' || gorev_id as a from public.gorev_isareti where ogrenci_id = test.k('toprak') and durum = 'yapilmadi';
grant select on test.yarim, test.baskasi to authenticated;
select test.ol('deniz');
select test.ret('başka öğrencinin işi devredilemez', $$select test.yaz(false, test.gorev('b', 3), test.gorev((select a from test.baskasi), 4))$$);
select test.olur('yarım iş devredilir', $$select test.yaz(false, test.gorev('b', 3), test.gorev((select a from test.yarim), 4, '{"soru": 5}'))$$);
select test.deger('devir sayısı yazılır', $$select devir_sayisi::text from public.gorev where anahtar like 'kalan-%'$$, '1');
select test.olur('yeniden kaydedince ikinci kez devredilmez', $$select test.yaz(false, test.gorev('b', 3), test.gorev((select a from test.yarim), 5, '{"soru": 5}'))$$);
select test.satir('tek devir var', $$select 1 from public.gorev where anahtar like 'kalan-%' and silindi_at is null$$, 1);

-- Kitaptaki konular
select test.sahne();
update public.kitap_test t set konu_id = k.id from public.kitap b join public.konu k on k.ders_id = b.ders_id and k.ad = 'Onaylı konu' where b.id = t.kitap_id;
insert into public.kitap_test (kitap_id, konu_id, sira, ad, soru_sayisi) select kitap_id, konu_id, 2, 'Test 2', 10 from public.kitap_test where sira = 1;
select test.ol('deniz');
select test.satir('koç öğrencisinin kitabındaki konuyu görür', $$select 1 from public.kitap_konulari(test.k('elif')) where konu = 'Onaylı konu' and son = 2$$, 1);
select test.ol('mine');
select test.satir('başka koç göremez', $$select 1 from public.kitap_konulari(test.k('elif'))$$, 0);
select test.ol('sevgi');
select test.satir('veli göremez', $$select 1 from public.kitap_konulari(test.k('elif'))$$, 0);

-- İlk giriş
select test.ol('elif');
select test.olur('sınıfım yanlış', 'select public.sinifim_yanlis()');
select test.ol('deniz');
select test.olur('koç yanıtlara baktı', $$select public.baslangic_bakildi(test.k('elif'))$$);
select test.ol('elif');
select test.olur('kitabım yok', $$select public.kitabim_yok('Türkçe')$$);
select test.ret('uydurma ders yazılamaz', $$select public.kitabim_yok('Uydurma')$$);
select test.deger('kitap yanıtı koçun baktığını silmez', $$select (koc_bakti_at is not null)::text || kitap_yok::text from public.baslangic_yaniti$$, 'true{Türkçe}');
select test.sahne();
delete from public.haftalik_program where ogrenci_id = test.k('elif');
select test.ol('elif');
select test.olur('ilk programdan önce bugünü seçebilir', $$select public.gunleri_yaz(test.k('elif'), jsonb_build_array(jsonb_build_object('gun', gizli.bugun(), 'secim', 'calisamaz')))$$);
