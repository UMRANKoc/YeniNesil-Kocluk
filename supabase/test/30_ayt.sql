-- AYT: alan seçimi ve öbür sınavın karnesi.
create function test.alani(p text) returns text language sql stable security definer as $$ select coalesce(alan, 'yok') from public.ogrenci where id = test.k(p) $$;
grant execute on all functions in schema test to anon, authenticated;
insert into public.sinav_sablonu (id, ad, sinav, yil, yanlis_goturen, yayinda) values ('00000000-0000-4000-9000-0000000000a1', 'AYT 2027', 'YKS', 2027, 4, true);
insert into public.sinav_sablonu_ders (sablon_id, ders_id, soru_sayisi, bolum, alanlar) select '00000000-0000-4000-9000-0000000000a1', id, 40, 'sayisal', '{sayisal,esit_agirlik}' from public.ders where sinav = 'YKS';
update public.ogrenci set alan = null where id = test.k('irmak');

select test.ol('elif');
select test.yetkisiz('LGS öğrencisi seçemez', $$select public.alanimi_sec('sayisal')$$);
select test.ol('deniz');
select test.yetkisiz('koç öğrenci adına seçemez', $$select public.alanimi_sec('sayisal')$$);
select test.ol('irmak');
select test.ret('dil seçilmez', $$select public.alanimi_sec('dil')$$);
select test.olur('seçer', $$select public.alanimi_sec('sozel')$$);
select test.olur('denemesi yokken değiştirir', $$select public.alanimi_sec('sayisal')$$);
select test.deger('yazıldı', $$select test.alani('irmak')$$, 'sayisal');
select test.olur('AYT girer', $$select public.deneme_yaz('00000000-0000-4000-9000-0000000000a2', '00000000-0000-4000-9000-0000000000a1', 'Yayın', 'AYT 1', gizli.bugun(), 'tam', (select jsonb_agg(jsonb_build_object('ders_id', ders_id, 'yanlis', 4, 'bos', 2)) from public.sinav_sablonu_ders where sablon_id = '00000000-0000-4000-9000-0000000000a1'))$$);
select test.deger('neti AYT kuralıyla', $$select net::text from public.deneme_neti where deneme_id = '00000000-0000-4000-9000-0000000000a2'$$, '33.00');
select test.ret('sonra değişmez', $$select public.alanimi_sec('sozel')$$);
select test.olur('aynısı yine seçilir', $$select public.alanimi_sec('sayisal')$$);
