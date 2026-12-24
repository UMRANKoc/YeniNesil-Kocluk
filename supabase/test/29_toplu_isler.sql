-- Toplu işler: eksikleri görme, sorma, koçun yazması, açıklama.
create function test.eksik(p text) returns text language sql stable as $$
  select coalesce(string_agg(x ->> 'eksik', ',' order by x ->> 'eksik'), 'yok') from jsonb_array_elements(public.toplu_islerim() -> 'eksikler') x where x ->> 'konu' = p $$;
create function test.g(p text) returns uuid language sql stable security definer as $$ select id from public.gorev where baslik = p $$;
grant execute on all functions in schema test to anon, authenticated;
-- Dün, gönderilmiş programda: işaretsiz bir iş, sonucu yazılmamış bir test, tamam bir test.
insert into public.haftalik_program (ogrenci_id, hafta_basi, gonderildi_at) values (test.k('elif'), date_trunc('week', gizli.bugun() - 1)::date, now())
  on conflict (ogrenci_id, hafta_basi) do update set gonderildi_at = coalesce(public.haftalik_program.gonderildi_at, now());
insert into public.gorev (program_id, ogrenci_id, gun, tur, ders_id, baslik, soru_sayisi, sure_dk, neden)
select p.id, p.ogrenci_id, gizli.bugun() - 1, 'test', (select id from public.ders where ad = 'Matematik' and sinav = 'LGS'), b, 10, 20, 'Örnek'
from public.haftalik_program p, unnest(array['Örnek A', 'Örnek B', 'Örnek C']) b where p.ogrenci_id = test.k('elif') and p.hafta_basi = date_trunc('week', gizli.bugun() - 1)::date;
insert into public.gorev_isareti (gorev_id, ogrenci_id, durum, yanlis, bos, isaretleyen_id) values
  (test.g('Örnek B'), test.k('elif'), 'yapildi', null, null, test.k('elif')), (test.g('Örnek C'), test.k('elif'), 'yapildi', 1, 0, test.k('elif'));
update public.gorev_isareti set isaretleyen_id = test.k('elif') where gorev_id = test.g('Örnek B');

select test.ol('elif');
select test.yetkisiz('öğrenci göremez', 'select public.toplu_islerim()');
select test.ol('mine');
select test.deger('başka koç görmez', $$select test.eksik('Örnek A')$$, 'yok');
select test.yetkisiz('başka koç yazamaz', $$select public.toplu_yap(jsonb_build_object('tur', 'isaret', 'id', test.g('Örnek A'), 'durum', 'yapildi'))$$);
select test.yetkisiz('başka koç soramaz', $$select public.toplu_yap(jsonb_build_object('tur', 'sor', 'mesajlar', jsonb_build_array(jsonb_build_object('id', gen_random_uuid(), 'ogrenci', test.k('elif'), 'yazi', 'Bakar mısın?'))))$$);
select test.ol('deniz');
select test.deger('eksikler ayrılır', $$select concat_ws(' ', test.eksik('Örnek A'), test.eksik('Örnek B'), test.eksik('Örnek C'))$$, 'isaret sonuc yok');
select test.deger('Bugün ekranının sayısı aynı', $$select ((public.koc_listem() #>> '{toplu,isaretsiz}')::int + (public.koc_listem() #>> '{toplu,sonucsuz}')::int = jsonb_array_length(public.toplu_islerim() -> 'eksikler'))::text$$, 'true');
select test.ret('soru sayısını aşan sonuç geçmez', $$select public.toplu_yap(jsonb_build_object('tur', 'isaret', 'id', test.g('Örnek B'), 'durum', 'yapildi', 'yanlis', 9, 'bos', 2))$$);
select test.olur('sonucu koç yazar', $$select public.toplu_yap(jsonb_build_object('tur', 'isaret', 'id', test.g('Örnek B'), 'durum', 'yapildi', 'yanlis', 2, 'bos', 1))$$);
select test.deger('işaret öğrencinin kalır', $$select concat_ws(' ', dogru, isaretleyen_id = test.k('elif')) from public.gorev_isareti where gorev_id = test.g('Örnek B')$$, '7 t');
select test.ret('ikinci kez yazılmaz', $$select public.toplu_yap(jsonb_build_object('tur', 'isaret', 'id', test.g('Örnek B'), 'durum', 'yapilmadi'))$$);
select test.olur('geri alınır', $$select public.toplu_yap(jsonb_build_object('tur', 'geriAl', 'id', test.g('Örnek B'), 'eksik', 'sonuc'))$$);
select test.deger('yeniden eksik görünür', $$select test.eksik('Örnek B')$$, 'sonuc');
select test.olur('yapmadı yazar', $$select public.toplu_yap(jsonb_build_object('tur', 'isaret', 'id', test.g('Örnek A'), 'durum', 'yapilmadi'))$$);
select test.olur('onu da geri alır', $$select public.toplu_yap(jsonb_build_object('tur', 'geriAl', 'id', test.g('Örnek A'), 'eksik', 'isaret'))$$);
select test.deger('işaretsiz görünür', $$select test.eksik('Örnek A')$$, 'isaret');
select test.olur('öğrencinin işareti silinmez', $$select public.toplu_yap(jsonb_build_object('tur', 'geriAl', 'id', test.g('Örnek C'), 'eksik', 'isaret'))$$);
select test.satir('yerinde durur', $$select 1 from public.gorev_isareti where gorev_id = test.g('Örnek C')$$, 1);
select test.ret('boş seçim gitmez', $$select public.toplu_yap('{"tur": "sor", "mesajlar": []}')$$);
select test.olur('sorar', $$select public.toplu_yap(jsonb_build_object('tur', 'sor', 'mesajlar', jsonb_build_array(jsonb_build_object('id', '00000000-0000-4000-9000-000000000077', 'ogrenci', test.k('elif'), 'yazi', 'Bakar mısın?'))))$$);
select test.deger('sorulduğu görünür', $$select (public.toplu_islerim() -> 'sorulan' ? test.k('elif')::text)::text$$, 'true');
select test.ol('elif');
select test.satir('mesaj öğrenciye gelir', $$select 1 from public.mesaj where id = '00000000-0000-4000-9000-000000000077'$$, 1);

-- Açıklama
select test.sahne();
delete from public.koc_aciklamasi;
insert into public.koc_aciklamasi (ogrenci_id, koc_id, govde, yazildi_at) values
  (test.k('elif'), test.k('deniz'), 'Eski', now() - interval '22 days'), (test.k('kerem'), test.k('deniz'), 'Yeni', now() - interval '5 days');
select test.ol('deniz');
select test.deger('son haftasına giren düşer', $$select string_agg((x ->> 'ogrenci_id' = test.k('elif')::text) || ' ' || ((x ->> 'en_gec')::date - gizli.bugun()), ',') from jsonb_array_elements(public.toplu_islerim() -> 'aciklamalar') x$$, 'true 6');
select test.olur('koç yazar', $$insert into public.koc_aciklamasi (ogrenci_id, govde) values (test.k('elif'), 'Fen tekrarı iyi gidiyor.')$$);
select test.satir('iş kalkar', $$select jsonb_array_elements(public.toplu_islerim() -> 'aciklamalar')$$, 0);
