-- Deneme ayarları: soru sayıları, yarım denemenin bölümleri, AYT alanları. Tekrar yüklenince değişmez.
update public.sinav_sablonu set ad = 'Eski ' || ad, yayinda = false;
\ir ../icerik/sinav_sablonlari.sql
\ir ../icerik/sinav_sablonlari.sql
select test.deger('soru sayıları', $$select string_agg(x, ' | ' order by x) from (select concat_ws(' ', s.ad, s.yanlis_goturen, s.durum, sum(d.soru_sayisi)) as x from public.sinav_sablonu s join public.sinav_sablonu_ders d on d.sablon_id = s.id where s.yayinda group by s.id) y$$,
  'AYT 2027 4 gecici 160 | LGS 2027 3 gecici 90 | TYT 2027 4 gecici 120');
select test.deger('AYT''de her alan 80 soru çözer', $$select string_agg(a || ' ' || n, ' ' order by a) from (select a, sum(d.soru_sayisi) n from public.sinav_sablonu s join public.sinav_sablonu_ders d on d.sablon_id = s.id, unnest(d.alanlar) a where s.ad = 'AYT 2027' group by a) y$$, 'esit_agirlik 80 sayisal 80 sozel 80');
select test.deger('LGS sözel 50, sayısal 40 soru', $$select string_agg(bolum || ' ' || n, ' ' order by bolum) from (select bolum, sum(soru_sayisi) n from public.sinav_sablonu s join public.sinav_sablonu_ders d on d.sablon_id = s.id where s.ad = 'LGS 2027' group by bolum) y$$, 'sayisal 40 sozel 50');
