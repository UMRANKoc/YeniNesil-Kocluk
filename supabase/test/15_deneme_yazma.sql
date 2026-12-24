-- Öğrencinin elle girdiği deneme, konu seçimi, işlenen konular ve özette devredilen yarım iş.

create function test.d(p text) returns uuid language sql stable security definer as $$ select id from public.ders where ad = p and sinav = 'LGS' $$;
create function test.kn(p text) returns uuid language sql stable security definer as $$ select id from public.konu where ad = p and ders_id = test.d('Matematik') $$;
create function test.sb(p text) returns uuid language sql stable security definer as $$ select id from public.sinav_sablonu where ad = p $$;
create function test.nm() returns uuid language sql immutable as $$ select '00000000-0000-4000-8000-000000000001'::uuid $$;
create function test.ds(m int, mb int, t int default null) returns jsonb language sql stable as $$
  select jsonb_build_array(jsonb_build_object('ders_id', test.d('Matematik'), 'yanlis', m, 'bos', mb))
    || case when t is null then '[]' else jsonb_build_array(jsonb_build_object('ders_id', test.d('Türkçe'), 'yanlis', t, 'bos', 0)) end $$;
create function test.dy(p jsonb, p_ad text default 'Elle 1', p_tarih date default gizli.bugun(), p_kapsam text default 'tam') returns void language sql as $$
  select public.deneme_yaz(test.nm(), test.sb('LGS 2027'), 'Örnek Yayın', p_ad, p_tarih, p_kapsam, p) $$;
create function test.netler() returns text language sql stable as $$
  select string_agg(n.net::text, ' ' order by d.sira) from public.deneme_neti n join public.ders d on d.id = n.ders_id where n.deneme_id = test.nm() $$;
create function test.eksik() returns text language sql stable as $$
  select string_agg(k.ad || case when e.programa then '+' else '' end || case when e.isaretli then '' else '?' end, ' ' order by k.ad)
  from public.deneme_eksigi e join public.konu k on k.id = e.konu_id where e.deneme_id = test.nm() $$;
insert into public.konu (ders_id, program, sinif, ad, onaylayan, onay_at)
select test.d('Matematik'), '2018', '8', x, 'Örnek Öğretmen', now() from unnest(array['Aa', 'Bb', 'Cc']) x;
grant execute on all functions in schema test to anon, authenticated;

-- Girme
select test.ol('elif');
select test.ret('ileri tarihli deneme girilmez', $$select test.dy(test.ds(1, 1), 'Elle 1', gizli.bugun() + 1)$$);
select test.ret('adsız deneme girilmez', $$select test.dy(test.ds(1, 1), '')$$);
select test.ret('boş deneme girilmez', $$select test.dy('[]')$$);
select test.ret('soru sayısını aşan girilmez', $$select test.dy(test.ds(15, 6))$$);
select test.ret('eksi sayı girilmez', $$select test.dy(test.ds(-1, 0))$$);
select test.ret('tanınmayan tür girilmez', $$select test.dy(test.ds(1, 0), 'x', gizli.bugun(), 'uydurma')$$);
select test.ret('yayında olmayan sınava girilmez', $$select public.deneme_yaz(test.nm(), test.sb('LGS 2028'), 'x', 'x', gizli.bugun(), 'tam', test.ds(1, 1))$$);
select test.ret('başka sınavın şablonuyla girilmez', $$select public.deneme_yaz(test.nm(), test.sb('TYT 2027'), 'x', 'x', gizli.bugun(), 'tam', test.ds(1, 1))$$);
select test.olur('öğrenci girer, doğruyu site bulur', $$select test.dy(test.ds(3, 2, 6))$$);
select test.deger('netler', 'select test.netler()', '14.00 12.00');
select test.olur('aynı iş ikinci kez gelir', $$select test.dy(test.ds(3, 2, 6))$$);
select test.satir('tek kayıt kalır', $$select 1 from public.deneme where ad = 'Elle 1'$$, 1);
select test.olur('veli görmeden düzeltir', $$select test.dy(test.ds(6, 2, 6))$$);
select test.satir('iz kalmaz', $$select 1 from public.deneme_duzeltmesi where deneme_id = test.nm()$$, 0);

-- Konular
select test.ret('denemede olmayan ders bilinmez denmez', $$select public.deneme_konulari(test.nm(), '{}', array[(select id from public.ders where sinav = 'YKS' limit 1)])$$);
select test.olur('konu işaretler', $$select public.deneme_konulari(test.nm(), array[test.kn('Aa'), test.kn('Bb')], array[test.d('Türkçe')])$$);
select test.deger('daha seçilmedi', 'select test.eksik()', 'Aa Bb');
select test.satir('seçim bekliyor', $$select 1 from public.deneme_secimi where deneme_id = test.nm() and secildi_at is null and cardinality(bilinmeyen) = 1$$, 1);
select test.ret('bir dersten üç konu seçilmez', $$select public.deneme_konulari(test.nm(), '{}', '{}', '{}', array[test.kn('Aa'), test.kn('Bb'), test.kn('Cc')])$$);
select test.olur('seçer', $$select public.deneme_konulari(test.nm(), array[test.kn('Aa'), test.kn('Bb')], '{}', array[test.kn('Aa')], array[test.kn('Aa'), test.kn('Cc')])$$);
select test.deger('eklenen konu yanlış çıktı sayılmaz', 'select test.eksik()', 'Aa+ Bb Cc+?');
select test.olur('seçimi değiştirir', $$select public.deneme_konulari(test.nm(), array[test.kn('Bb')], '{}', array[test.kn('Bb')], array[test.kn('Bb')])$$);
select test.deger('eskisi kalmaz', 'select test.eksik()', 'Bb+');
select test.ol('sevgi');
select test.satir('veli açılmadan görmez', $$select 1 from public.deneme where id = test.nm()$$, 0);

-- Veliye açıldıktan sonra
select test.ol('elif');
select public.deneme_konulari(test.nm(), array[test.kn('Aa'), test.kn('Bb')], '{}', array[test.kn('Bb')], array[test.kn('Bb')]);
select public.deneme_paylas(test.nm());
select test.olur('açılan denemeyi düzeltir', $$select test.dy(test.ds(6, 5))$$);
select test.deger('çözülmeyen ders çıktı', 'select test.netler()', '7.00');
select test.ol('sevgi');
select test.satir('veli iki izi de görür', $$select 1 from public.deneme_duzeltmesi where deneme_id = test.nm()$$, 2);
select test.satir('veli yalnız programa giren konuyu görür', $$select 1 from public.deneme_eksigi where deneme_id = test.nm()$$, 1);
select test.satir('veli bilinmeyen dersleri görmez', 'select 1 from public.deneme_secimi', 0);
select test.ol('elif');
select test.olur('hepsi doğruysa seçecek konu kalmaz', $$select test.dy(test.ds(0, 0))$$);
select test.satir('seçim kapanır', $$select 1 from public.deneme_eksigi where deneme_id = test.nm() and programa$$, 0);
select public.deneme_sil(test.nm());
select test.yetkisiz('silinen deneme düzeltilemez', $$select test.dy(test.ds(1, 1))$$);

-- İşlenen konular
select test.olur('öğrenci işledik der', $$insert into public.islenen_konu (ogrenci_id, konu_id) values (test.k('elif'), test.kn('Aa'))$$);
select test.ret('başkası adına demez', $$insert into public.islenen_konu (ogrenci_id, konu_id) values (test.k('kerem'), test.kn('Aa'))$$);
select test.ret('öğrenci silemez', $$delete from public.islenen_konu$$);

-- Özet: geçen haftanın yarım işi bu haftaya geçti.
select test.sahne();
update public.gorev_isareti i set durum = 'yarim', neden = null from public.gorev g
where g.id = i.gorev_id and g.ogrenci_id = test.k('elif') and i.durum = 'yapilmadi';
insert into public.gorev (program_id, ogrenci_id, gun, tur, ders_id, konu_id, baslik, soru_sayisi, sure_dk, neden, onceki_id, devir_sayisi)
select p.id, g.ogrenci_id, p.hafta_basi + 6, g.tur, g.ders_id, g.konu_id, 'Kalan', 5, 10, 'Kalan', g.id, 1
from public.gorev g join public.gorev_isareti i on i.gorev_id = g.id and i.durum = 'yarim'
join public.haftalik_program p on p.ogrenci_id = g.ogrenci_id and p.hafta_basi = date_trunc('week', gizli.bugun())::date
where g.ogrenci_id = test.k('elif');
select test.ol('deniz');
select test.deger('yarım kalıp devredilen iki sütunda da sayılır', $$select concat_ws('/', planlanan, yarim, yarim_devredilen, devredilen) from public.veli_haftalik_ozet(test.k('elif'), date_trunc('week', gizli.bugun())::date - 7)$$, '3/1/1/0');
