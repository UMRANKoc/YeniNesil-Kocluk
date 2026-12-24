-- Mesajlar ekranının okuduğu kutu ve ekrandaki işler.

create function test.no(p int) returns uuid language sql immutable as $$ select ('00000000-0000-4000-9000-' || lpad(p::text, 12, '0'))::uuid $$;
-- Kişinin gördüğü kutu. p_veli boşsa öğrencinin kendi kutusu.
create function test.kutu(p_ogrenci text, p_veli text default null) returns jsonb language sql as $$
  select x from jsonb_array_elements(public.mesajlarim() -> 'yazismalar') x
  where x ->> 'ogrenci_id' = test.k(p_ogrenci)::text and (x ->> 'veli') is not distinct from p_veli $$;
create function test.msj(p_no int, p_alan text, p_ogrenci text default 'elif', p_veli text default null) returns text language sql as $$
  select m ->> p_alan from jsonb_array_elements(test.kutu(p_ogrenci, p_veli) -> 'mesajlar') m where m ->> 'id' = test.no(p_no)::text $$;
create function test.yap(p_tur text, p_no int, p_ek jsonb default '{}', p_ogrenci text default 'elif', p_veli text default null) returns void language sql as $$
  select public.mesaj_yap(jsonb_build_object('tur', p_tur, 'id', test.no(p_no), 'yazisma', test.kutu(p_ogrenci, p_veli) ->> 'id') || p_ek) $$;
create function test.kutu_no(p_ogrenci text) returns uuid language sql stable security definer as $$ select id from public.yazisma where ogrenci_id = test.k(p_ogrenci) and veli_id is null $$;
create function test.sevgi() returns text language sql stable security definer as $$ select concat_ws(' ', ad, nullif(soyad, '')) from public.hesap where id = test.k('sevgi') $$;
grant execute on all functions in schema test to anon, authenticated;
delete from public.mesaj;
delete from public.konusma_istegi;
delete from public.yazisma;

-- Kutular
select test.ol('elif');
select test.deger('öğrencinin tek kutusu açılır', $$select jsonb_array_length(public.mesajlarim() -> 'yazismalar')::text$$, '1');
select test.deger('telefon öğrenciye gitmez', $$select test.kutu('elif') ->> 'telefon'$$, null);
select test.ol('sevgi');
select test.deger('veliye yalnız kendi kutusu', $$select string_agg(x ->> 'veli', ',') from jsonb_array_elements(public.mesajlarim() -> 'yazismalar') x$$, (select test.sevgi()));
select test.ol('yonetici');
select test.deger('yöneticiye kutu gelmez', $$select jsonb_array_length(public.mesajlarim() -> 'yazismalar')::text$$, '0');
select test.ol('mine');
select test.deger('koça başka koçun öğrencisi gelmez', $$select test.kutu('elif')::text$$, null);
select test.ol('deniz');
select test.deger('koça öğrencinin ve velilerin kutusu, telefonuyla', $$select bool_and(x ->> 'telefon' is not null)::text || (count(*) >= 3) from jsonb_array_elements(public.mesajlarim() -> 'yazismalar') x where x ->> 'ogrenci_id' = test.k('elif')::text$$, 'truetrue');

-- Yazma, okundu, düzeltme
select test.ol('elif');
select test.olur('öğrenci yazar', $$select test.yap('gonder', 1, '{"yazi":"Bu soruyu anlamadım"}')$$);
select test.olur('aynı mesaj yeniden gelir', $$select test.yap('gonder', 1, '{"yazi":"Bu soruyu anlamadım"}')$$);
select test.deger('tek mesaj kalır', $$select jsonb_array_length(test.kutu('elif') -> 'mesajlar')::text$$, '1');
select test.ret('boş mesaj gitmez', $$select test.yap('gonder', 2, '{"yazi":"  "}')$$);
select test.olur('düzeltir', $$select test.yap('duzelt', 1, '{"yazi":"Üçüncü soruyu anlamadım"}')$$);
select test.deger('ilk hâli durur', $$select test.msj(1, 'ilk') || ' > ' || test.msj(1, 'yazi')$$, 'Bu soruyu anlamadım > Üçüncü soruyu anlamadım');
select test.olur('kendi mesajını okuyunca okundu olmaz', $$select test.yap('oku', 1)$$);
select test.deger('... okunmadı', $$select test.msj(1, 'okundu')$$, null);
select test.ol('sevgi');
select test.yetkisiz('veli öğrencinin kutusuna yazamaz', $$select public.mesaj_yap(jsonb_build_object('tur', 'gonder', 'id', test.no(3), 'yazisma', test.kutu_no('elif'), 'yazi', 'x'))$$);
select test.yetkisiz('... okuyamaz', $$select public.mesaj_yap(jsonb_build_object('tur', 'oku', 'yazisma', test.kutu_no('elif')))$$);
select test.ol('deniz');
select test.olur('koç okur', $$select test.yap('oku', 1)$$);
select test.yetkisiz('koç öğrencinin mesajını düzeltemez', $$select test.yap('duzelt', 1, '{"yazi":"x"}')$$);
select test.olur('koç yanıt gerekmiyor der', $$select test.yap('gerekmez', 0, jsonb_build_object('idler', jsonb_build_array(test.no(1))))$$);
select test.olur('koç yazar', $$select test.yap('gonder', 4, '{"yazi":"Yarın bakalım"}')$$);
select test.ol('elif');
select test.deger('öğrenci okunduğunu ve kapandığını görür', $$select (test.msj(1, 'okundu') is not null)::text || test.msj(1, 'kapandi')$$, 'truetrue');
select test.yetkisiz('öğrenci kapatamaz', $$select test.yap('gerekmez', 0, jsonb_build_object('idler', jsonb_build_array(test.no(4))))$$);
select test.olur('sorum yanıtlanmadı', $$select test.yap('gonder', 5, jsonb_build_object('yazi', 'Sorum yanıtlanmadı', 'sorum', test.no(4)))$$);
select test.ret('aynı yanıt için bir kez', $$select test.yap('gonder', 6, jsonb_build_object('yazi', 'Sorum yanıtlanmadı', 'sorum', test.no(4)))$$);
select test.deger('koçun mesajında söylendiği yazar', $$select test.msj(4, 'soruldu')$$, 'true');

-- Konuşma isteği
select test.olur('konuşmak ister', $$select test.yap('konus', 0)$$);
select test.olur('iki kez basar', $$select test.yap('konus', 0)$$);
select test.ol('sevgi');
select test.deger('veli isteği görmez', $$select jsonb_path_query_array(public.mesajlarim(), '$.yazismalar[*].konus')::text$$, '[null]');
select test.yetkisiz('veli öğrenci adına istemez', $$select public.mesaj_yap(jsonb_build_object('tur', 'konus', 'yazisma', test.kutu('elif', test.sevgi()) ->> 'id'))$$);
select test.ol('deniz');
select test.olur('koç ulaşamaz', $$select test.yap('ulasilamadi', 7)$$);
select test.deger('istek açık kalır', $$select ((test.kutu('elif') ->> 'konus') is not null and (test.kutu('elif') ->> 'ulasilamadi') is not null)::text || test.msj(7, 'aradi')$$, 'truetrue');
select test.olur('koç bugün görüşeceğim der', $$select test.yap('gonder', 8, '{"yazi":"Bugün konuşalım","gorusme":true}')$$);
select test.ol('elif');
select test.olur('öğrenci görüşmeye yanıt verir', $$select test.yap('gonder', 9, '{"yazi":"17.00.","gorusme":true}')$$);
select test.satir('... bu yanıt söz istemez', $$select 1 from public.mesaj where id = test.no(9) and yanit_son_at is null$$, 1);
select test.ol('deniz');
select test.deger('koç yanıtı görür', $$select test.kutu('elif') ->> 'gorus_yanit'$$, 'true');
select test.olur('görüştüm', $$select test.yap('gorustu', 0)$$);
select test.deger('ikisi de kapanır', $$select coalesce(test.kutu('elif') ->> 'konus', test.kutu('elif') ->> 'gorus')$$, null);

-- Geri çekme ve duyuru
select test.olur('koç yanlış kişiye gideni çeker', $$select test.yap('geriCek', 4)$$);
select test.ol('elif');
select test.deger('metni gitmez', $$select test.msj(4, 'yazi') || test.msj(4, 'geri')$$, 'true');
select test.yetkisiz('öğrenci geri çekemez', $$select test.yap('geriCek', 1)$$);
select test.ol('deniz');
select test.olur('koç duyuru gönderir', $$select public.mesaj_yap(jsonb_build_object('tur', 'duyuru', 'id', test.no(20), 'kime', 'veli', 'grup', 'hepsi', 'yazi', '1 Ocak tatil'))$$);
select test.olur('yeniden gelen gitmez', $$select public.mesaj_yap(jsonb_build_object('tur', 'duyuru', 'id', test.no(20), 'kime', 'veli', 'grup', 'hepsi', 'yazi', '1 Ocak tatil'))$$);
select test.satir('tek duyuru', $$select 1 from public.duyuru where govde = '1 Ocak tatil'$$, 1);
select test.ol('sevgi');
select test.deger('veli son duyuruyu görür', $$select public.mesajlarim() ->> 'duyuru'$$, '1 Ocak tatil');
select test.deger('kaç kişiye gittiğini görmez', $$select public.mesajlarim() ->> 'alicilar'$$, null);
