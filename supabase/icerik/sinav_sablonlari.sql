-- Deneme ayarları: LGS 2027, TYT 2027, AYT 2027. Hepsi "geçici" girer: 2027 kılavuzları çıkmadı, son yılın kuralı yazıldı.
--   psql "$VERITABANI" -v ON_ERROR_STOP=1 -1 -f supabase/icerik/sinav_sablonlari.sql
-- Tekrar çalıştırılabilir: var olan şablona dokunmaz. Kılavuz çıkınca panelden kesinleştirilir.
-- 2028 bilerek yok: kuralı bilinmiyor, 7. ve 11. sınıf denemeleri o zamana dek kapalı kalır.

insert into public.ders (sinav, ad, sira) values
  ('LGS', 'Türkçe', 1), ('LGS', 'Matematik', 2), ('LGS', 'Fen Bilimleri', 3),
  ('LGS', 'İnkılap Tarihi', 4), ('LGS', 'Din Kültürü', 5), ('LGS', 'İngilizce', 6),
  ('YKS', 'Türkçe', 1), ('YKS', 'Sosyal', 2), ('YKS', 'Edebiyat', 3), ('YKS', 'Tarih-1', 4), ('YKS', 'Coğrafya-1', 5),
  ('YKS', 'Tarih-2', 6), ('YKS', 'Coğrafya-2', 7), ('YKS', 'Felsefe', 8), ('YKS', 'Din', 9), ('YKS', 'Matematik', 10),
  ('YKS', 'Fen', 11), ('YKS', 'Fizik', 12), ('YKS', 'Kimya', 13), ('YKS', 'Biyoloji', 14)
on conflict (sinav, ad) do nothing;

with sablon (ad, sinav, oran, kaynak, sureler) as (values
  ('LGS 2027', 'LGS', 3, 'Son yılın kuralı. 2027 kılavuzu çıkınca kontrol edilecek.', '[{"ad":"Sözel oturum","dakika":75},{"ad":"Sayısal oturum","dakika":80}]'::jsonb),
  ('TYT 2027', 'YKS', 4, 'Son yılın kuralı. 2027 kılavuzu çıkınca kontrol edilecek.', '[{"ad":"TYT","dakika":165}]'),
  ('AYT 2027', 'YKS', 4, 'Son yılın kuralı. 2027 kılavuzu çıkınca kontrol edilecek.', '[{"ad":"AYT","dakika":180}]')
), yeni as (
  insert into public.sinav_sablonu (id, ad, sinav, yil, yanlis_goturen, yayinda, durum, kaynak, sureler)
  select md5('sablon|' || ad)::uuid, ad, sinav, 2027, oran, true, 'gecici', kaynak, sureler from sablon s
  where not exists (select 1 from public.sinav_sablonu x where x.ad = s.ad)
  returning id, ad, sinav
), satir (sablon, ders, soru, katsayi, bolum, alanlar) as (values
  ('LGS 2027', 'Türkçe', 20, 4, 'sozel', null::text[]), ('LGS 2027', 'İnkılap Tarihi', 10, 1, 'sozel', null),
  ('LGS 2027', 'Din Kültürü', 10, 1, 'sozel', null), ('LGS 2027', 'İngilizce', 10, 1, 'sozel', null),
  ('LGS 2027', 'Matematik', 20, 4, 'sayisal', null), ('LGS 2027', 'Fen Bilimleri', 20, 4, 'sayisal', null),
  ('TYT 2027', 'Türkçe', 40, 1, 'sozel', null), ('TYT 2027', 'Sosyal', 20, 1, 'sozel', null),
  ('TYT 2027', 'Matematik', 40, 1, 'sayisal', null), ('TYT 2027', 'Fen', 20, 1, 'sayisal', null),
  ('AYT 2027', 'Edebiyat', 24, 1, 'sozel', '{esit_agirlik,sozel}'), ('AYT 2027', 'Tarih-1', 10, 1, 'sozel', '{esit_agirlik,sozel}'),
  ('AYT 2027', 'Coğrafya-1', 6, 1, 'sozel', '{esit_agirlik,sozel}'), ('AYT 2027', 'Tarih-2', 11, 1, 'sozel', '{sozel}'),
  ('AYT 2027', 'Coğrafya-2', 11, 1, 'sozel', '{sozel}'), ('AYT 2027', 'Felsefe', 12, 1, 'sozel', '{sozel}'), ('AYT 2027', 'Din', 6, 1, 'sozel', '{sozel}'),
  ('AYT 2027', 'Matematik', 40, 1, 'sayisal', '{sayisal,esit_agirlik}'), ('AYT 2027', 'Fizik', 14, 1, 'sayisal', '{sayisal}'),
  ('AYT 2027', 'Kimya', 13, 1, 'sayisal', '{sayisal}'), ('AYT 2027', 'Biyoloji', 13, 1, 'sayisal', '{sayisal}')
)
insert into public.sinav_sablonu_ders (sablon_id, ders_id, soru_sayisi, katsayi, bolum, alanlar)
select y.id, d.id, s.soru, s.katsayi, s.bolum, s.alanlar
from satir s join yeni y on y.ad = s.sablon join public.ders d on d.sinav = y.sinav and d.ad = s.ders;
