-- Koçun listesi: kaynaklar ve kararların etkisi.

create table test.not_ (ad text primary key, id uuid);
create function test.n(p text) returns uuid language sql stable security definer as $$ select id from test.not_ where ad = p $$;
create function test.gorev_ac(p_ad text, p_ogrenci text, p_gun int, p_soru int, p_durum text default null, p_yapilan int default null, p_devir int default 0) returns void
language plpgsql security definer as $$
declare v uuid;
begin
  insert into public.gorev (program_id, ogrenci_id, gun, tur, ders_id, baslik, soru_sayisi, sure_dk, neden, devir_sayisi, ek)
  select p.id, p.ogrenci_id, gizli.bugun() + p_gun, 'test', d.id, p_ad, p_soru, 30, 'Örnek', p_devir, '{"konu": "Fiilimsiler", "aralik": "1-12. sorular"}'
  from public.haftalik_program p join public.ogrenci o on o.id = p.ogrenci_id join public.ders d on d.sinav = o.sinav and d.sira = 1
  where p.ogrenci_id = test.k(p_ogrenci) and gizli.bugun() + p_gun between p.hafta_basi and p.hafta_basi + 6 returning id into v;
  insert into test.not_ values (p_ad, v);
  if p_durum is not null then insert into public.gorev_isareti (gorev_id, ogrenci_id, durum, yapilan_soru, neden) values (v, test.k(p_ogrenci), p_durum, p_yapilan, case when p_durum <> 'yapildi' then 'zaman_yetmedi' end); end if;
end $$;
create function test.liste(p_ad text) returns jsonb language sql as $$ select public.koc_listem() -> p_ad $$;
create function test.ogr(p text) returns jsonb language sql as $$ select x from jsonb_array_elements(public.koc_listem() -> 'ogrenciler') x where x ->> 'id' = test.k(p)::text $$;
create function test.is_(p text) returns jsonb language sql as $$ select x from jsonb_array_elements(public.koc_listem() -> 'isler') x where x ->> 'id' = test.n(p)::text $$;
create function test.karar(p_satir text, p_isaret jsonb, p_ogrenci text default 'elif', p_veri jsonb default '{}') returns void language sql as $$
  select public.koc_isareti_yaz(gizli.bugun(), p_satir, jsonb_build_object('id', p_satir, 'ogrenciId', test.k(p_ogrenci), 'is', '{"tur": "plan", "telefon": "+90500"}'::jsonb) || p_veri, p_isaret) $$;
create function test.say(p_ad text) returns bigint language sql security definer as $$ select count(*) from public.gorev where silindi_at is null and baslik = p_ad $$;
create function test.yeni(p_ad text) returns text language sql security definer as $$
  select string_agg((gun - gizli.bugun()) || ':' || soru_sayisi || ':' || devir_sayisi || ':' || split_part(anahtar, '-', 1) || ':' || (ek ->> 'soru') || ':' || (ek ? 'aralik'), ' ' order by gun, anahtar) from public.gorev where silindi_at is null and baslik = p_ad and anahtar is not null $$;
create function test.kontrol(p_ad text) returns text language sql security definer as $$ select coalesce((select (kontrol_at is not null)::text from public.gorev_isareti where gorev_id = test.n(p_ad)), 'yok') $$;
-- Haftanın sonunda da çalışsın diye gelecek hafta da gönderilmiş ve boş.
create function test.hafta_ac() returns void language sql security definer as $$
  update public.haftalik_program set gonderildi_at = now() where gonderildi_at is null;
  update public.gorev set silindi_at = now() where gun > gizli.bugun();
  delete from public.ogrenci_gunu;
  insert into public.ogrenci_gunu (ogrenci_id, gun, secim, ogrenci_secimi, yazan) select o.id, gizli.bugun() + n, 'calisir', 'calisir', 'ogrenci' from public.ogrenci o, generate_series(1, 7) n;
  delete from public.gorev_isareti; delete from public.randevu; delete from public.konusma_istegi; delete from public.takip $$;
create function test.yaz_no() returns text language sql security definer as $$ select id::text from public.yazisma where ogrenci_id = test.k('elif') and veli_id is null and koc_id = test.k('deniz') $$;
create function test.bekleyen() returns text language sql security definer as $$ select count(*)::text from public.konusma_istegi where kapandi_at is null $$;
create function test.yeri() returns text language sql security definer as $$ select id::text from public.uygun_saat where koc_id = test.k('deniz') and kime = 'koc' and not dolu and baslangic > now() order by baslangic limit 1 $$;
create function test.davet() returns text language sql security definer as $$ select count(*)::text from public.randevu where durum = 'davet' $$;
create table test.yer (gun1 text, gun2 text);
grant select, insert on test.yer to authenticated;
grant execute on all functions in schema test to anon, authenticated;
select test.hafta_ac();
select test.gorev_ac('yarim', 'elif', -1, 12, 'yarim', 7);
select test.gorev_ac('ikikez', 'elif', -1, 20, null, null, 2);
select test.gorev_ac('tek', 'elif', -1, 1, null, null, 2);
select test.gorev_ac('y1', 'kerem', -1, 10, 'yapilmadi');
select test.gorev_ac('y2', 'kerem', -1, 10, 'yapilmadi');
select test.gorev_ac('takildi', 'elif', -1, 5, 'yapildi');
select test.gorev_ac('mine', 'toprak', -1, 12, 'yarim', 3);
update public.gorev_isareti set takildi = true where gorev_id = test.n('takildi');

-- Okuma
select test.ol('mine');
select test.deger('koç başka koçun öğrencisini görmez', $$select test.ogr('elif')::text$$, null);
select test.deger('... işini de', $$select test.is_('yarim')::text$$, null);
select test.deger('... kendi öğrencisininkini görür', $$select test.is_('mine') ->> 'yapilan'$$, '3');
select test.ol('deniz');
select test.deger('yarım iş gelir', $$select concat_ws(',', test.is_('yarim') ->> 'soru', test.is_('yarim') ->> 'yapilan', test.is_('yarim') ->> 'neden', test.is_('yarim') ->> 'konu')$$, '12,7,zaman_yetmedi,Fiilimsiler');
select test.deger('iki kez devredilen işaretsiz iş gelir', $$select test.is_('ikikez') ->> 'devir'$$, '2');
select test.deger('takıldığı video gelir', $$select count(*)::text from jsonb_array_elements(test.liste('takilanlar'))$$, '1');
select test.deger('boş günler yarından başlar', $$select (test.ogr('elif') #>> '{bos_yerler,0,gun}' >= (gizli.bugun() + 1)::text)::text$$, 'true');
insert into test.yer select (public.koc_listem() -> 'ogrenciler' -> 0 #>> '{bos_yerler,0,gun}'), (public.koc_listem() -> 'ogrenciler' -> 0 #>> '{bos_yerler,1,gun}');
select test.deger('telefon yalnız koça', $$select (test.ogr('elif') ->> 'telefon' is not null)::text$$, 'true');

-- Yarım iş
select test.yetkisiz('başka koçun öğrencisine karar verilmez', format($q$select test.karar('is-' || test.n('mine'), '{"is":"secim","secim":"Sil","sonuc":"","kod":"sil"}', 'toprak')$q$));
select test.ret('başkasının görevi kendi öğrencisi gibi gösterilemez', $$select test.karar('is-' || test.n('mine'), '{"is":"secim","secim":"Sil","sonuc":"","kod":"sil"}')$$);
select test.ret('geçen güne konmaz', $$select test.karar('is-' || test.n('yarim'), jsonb_build_object('is', 'secim', 'kod', 'koy ' || (gizli.bugun() - 1)))$$);
select test.ret('bugüne konmaz', $$select test.karar('is-' || test.n('yarim'), jsonb_build_object('is', 'secim', 'kod', 'koy ' || gizli.bugun()))$$);
select test.ret('anlaşılmayan karar', $$select test.karar('is-' || test.n('yarim'), '{"is":"secim","kod":"uydurma"}')$$);
select test.olur('ilk boş güne konur', $$select test.karar('is-' || test.n('yarim'), jsonb_build_object('is', 'secim', 'secim', 'Yarına koy', 'sonuc', 'Kondu', 'kod', 'koy ' || (select gun1 from test.yer)))$$);
select test.deger('... kalan 5 soru, bir devir, program ekranının adıyla', $$select test.yeni('yarim')$$, (select (gun1::date - gizli.bugun()) || ':5:1:kalan:5:false' from test.yer));
select test.olur('aynı karar yeniden gelir', $$select test.karar('is-' || test.n('yarim'), jsonb_build_object('is', 'secim', 'secim', 'Yarına koy', 'sonuc', 'Kondu', 'kod', 'koy ' || (select gun1 from test.yer)))$$);
select test.deger('... ikinci görev açılmaz', $$select test.say('yarim')::text$$, '2');
select test.deger('karar verilen iş listeden kalkar', $$select test.is_('yarim')::text$$, null);
select test.deger('... kaydı durur, telefon yazmaz', $$select concat_ws(',', isaret ->> 'sonuc', veri #>> '{is,telefon}') from public.takip$$, 'Kondu');
select test.olur('geri alınır', $$select test.karar('is-' || test.n('yarim'), null)$$);
select test.deger('... iş yeniden bekler', $$select test.say('yarim') || (test.is_('yarim') ->> 'soru')$$, '112');
select test.olur('ikiye bölünür', $$select test.karar('is-' || test.n('yarim'), jsonb_build_object('is', 'secim', 'kod', 'bol ' || (select gun1 || ' ' || gun2 from test.yer)))$$);
select test.deger('... 3 ve 2 soru', $$select test.yeni('yarim')$$, (select (gun1::date - gizli.bugun()) || ':3:1:kalan:3:false ' || (gun2::date - gizli.bugun()) || ':2:1:parca:2:false' from test.yer));
insert into public.gorev_isareti (gorev_id, ogrenci_id, durum) select id, ogrenci_id, 'yapildi' from public.gorev where anahtar = 'kalan-' || test.n('yarim') and silindi_at is null;
select test.ret('öğrenci başladıysa geri alınmaz', $$select test.karar('is-' || test.n('yarim'), null)$$);

-- İki kez devredilen
select test.ret('üçüncü kez devredilmez', $$select test.karar('is-' || test.n('ikikez'), jsonb_build_object('is', 'secim', 'kod', 'koy ' || (select gun1 from test.yer)))$$);
select test.ret('tek soru bölünmez', $$select test.karar('is-' || test.n('tek'), jsonb_build_object('is', 'secim', 'kod', 'bol ' || (select gun1 || ' ' || gun2 from test.yer)))$$);
select test.olur('bölünür, sayaç baştan başlar', $$select test.karar('is-' || test.n('ikikez'), jsonb_build_object('is', 'secim', 'kod', 'bol ' || (select gun1 || ' ' || gun2 from test.yer)))$$);
select test.deger('... iki yarım', $$select test.yeni('ikikez')$$, (select (gun1::date - gizli.bugun()) || ':10:0:parca:10:false ' || (gun2::date - gizli.bugun()) || ':10:0:parca:10:false' from test.yer));
select test.deger('... eskisi kapanır', $$select test.kontrol('ikikez')$$, 'true');
select test.olur('geri alınır', $$select test.karar('is-' || test.n('ikikez'), null)$$);
select test.deger('... koçun açtığı işaret de silinir', $$select test.kontrol('ikikez') || test.say('ikikez')$$, 'yok1');
select test.olur('silinir', $$select test.karar('is-' || test.n('tek'), '{"is":"secim","kod":"sil"}')$$);
select test.deger('... listeden kalkar', $$select test.is_('tek')::text$$, null);
select test.olur('gelecek programa bırakılır', $$select test.karar('is-' || test.n('ikikez'), '{"is":"secim","kod":"birak"}')$$);

-- Birden çok ödev
select test.olur('iki ödev birlikte silinir', $$select test.karar('uc-' || test.n('y1'), '{"is":"secim","kod":"sil"}', 'kerem', jsonb_build_object('kayitlar', jsonb_build_array(test.n('y1'), test.n('y2'))))$$);
select test.deger('... ikisi de kapanır, neden kalır', $$select string_agg(test.kontrol(a), ',') from unnest(array['y1', 'y2']) a$$, 'true,true');
select test.olur('geri alınır', $$select test.karar('uc-' || test.n('y1'), null, 'kerem')$$);
select test.deger('... ikisi de bekler, işaret öğrencinin kalır', $$select string_agg(test.is_(a) ->> 'neden', ',') from unnest(array['y1', 'y2']) a$$, 'zaman_yetmedi,zaman_yetmedi');

-- Takılan video, mesaj, konuşma isteği
select test.olur('mesaj gider', $$select test.karar('takildi-' || test.n('takildi'), '{"is":"mesaj","mesaj":"Hangi dakikada takıldın?"}')$$);
select test.olur('aynı mesaj yeniden gelir', $$select test.karar('takildi-' || test.n('takildi'), '{"is":"mesaj","mesaj":"Hangi dakikada takıldın?"}')$$);
select test.deger('... bir kez gitmiştir', $$select count(*)::text from jsonb_array_elements(public.mesajlarim() -> 'yazismalar') y, jsonb_array_elements(y -> 'mesajlar') m where m ->> 'yazi' = 'Hangi dakikada takıldın?'$$, '1');
select test.deger('... kayıtta mesajın kendisi durmaz', $$select isaret::text from public.takip where satir like 'takildi-%'$$, '{"is": "mesaj"}');
select test.ret('boş mesaj gitmez', $$select test.karar('takildi-' || test.n('takildi'), '{"is":"mesaj","mesaj":" "}')$$);
select test.olur('test açılır', $$select test.karar('takildi-' || test.n('takildi'), '{"is":"testAc"}')$$);
select test.deger('... listeden kalkar', $$select jsonb_array_length(test.liste('takilanlar'))::text$$, '0');
select test.olur('geri alınır', $$select test.karar('takildi-' || test.n('takildi'), null)$$);
select test.deger('... yeniden bekler', $$select jsonb_array_length(test.liste('takilanlar'))::text$$, '1');
select test.ol('elif');
select test.olur('öğrenci konuşmak ister', $$select public.mesaj_yap(jsonb_build_object('tur', 'konus', 'yazisma', public.mesajlarim() #>> '{yazismalar,0,id}'))$$);
select test.ol('deniz');
select test.olur('koç ulaşamadı', $$select test.karar('konus-' || test.yaz_no(), '{"is":"ulasilamadi","saat":"14.10"}')$$);
select test.olur('koç görüştü', $$select test.karar('konus-' || test.yaz_no(), '{"is":"gorustu"}')$$);
select test.deger('... istek kapanır', $$select test.bekleyen()$$, '0');
select test.olur('geri alınır', $$select test.karar('konus-' || test.yaz_no(), null)$$);
select test.deger('... yeniden bekler', $$select test.bekleyen()$$, '1');

-- Hesap onayı ve bağlantı
reset role;
update public.ogrenci set koc_onayi_at = null where id = test.k('kerem');
delete from sunucu.giris_istegi;
select sunucu.giris_istegi_yaz(kullanici_adi) from public.giris_bilgisi where hesap_id = test.k('sevgi');
create function test.onayli() returns text language sql security definer as $$ select (koc_onayi_at is not null)::text from public.ogrenci where id = test.k('kerem') $$;
create function test.istek() returns text language sql security definer as $$ select count(*)::text from sunucu.giris_istegi $$;
create function test.acik_davet() returns text language sql security definer as $$ select count(*)::text from sunucu.davet where hesap_id = test.k('sevgi') and tur = 'yenileme' and kullanildi_at is null and kapandi_at is null $$;
grant execute on all functions in schema test to authenticated;
select test.ol('deniz');
select test.ret('satırla öğrenci uyuşmalı', $$select test.karar('onay-' || test.k('kerem'), '{"is":"onayla"}')$$);
select test.olur('koç öğrencisini onaylar', $$select test.karar('onay-' || test.k('kerem'), '{"is":"onayla"}', 'kerem')$$);
select test.deger('...', $$select test.onayli()$$, 'true');
select test.olur('geri alır', $$select test.karar('onay-' || test.k('kerem'), null, 'kerem')$$);
select test.deger('...', $$select test.onayli()$$, 'false');
select test.deger('velinin bağlantı isteği çocuğuyla gelir', $$select concat_ws(',', x ->> 'rol', (x ->> 'ogrenci_id' = test.k('elif')::text)::text) from jsonb_array_elements(test.liste('istekler')) x$$, 'veli,true');
select test.olur('bağlantı üretir', $$select * from public.davet_uret(test.k('sevgi'))$$);
select test.olur('gönderdiğini yazar', $$select test.karar('baglanti-' || test.k('sevgi') || '-1', '{"is":"secim","secim":"gonder","sonuc":"Hazırlandı"}')$$);
select test.olur('geri alır', $$select test.karar('baglanti-' || test.k('sevgi') || '-1', null)$$);
select test.deger('... bağlantı kapanır, istek yeniden bekler', $$select test.acik_davet() || test.istek()$$, '01');
select test.yetkisiz('başka koçun velisine yazamaz', $$select test.karar('baglanti-' || test.k('hakan') || '-1', '{"is":"secim","secim":"gonder"}')$$);

-- Birlikte incele
select test.olur('koç yer açar', $$select public.randevu_yap(jsonb_build_object('tur', 'yerAc', 'tarih', gizli.bugun() + 2, 'saatler', '["10.00"]'::jsonb, 'kime', 'koc'))$$);
select test.olur('davet gider', $$select test.karar('incele-' || test.k('elif'), jsonb_build_object('is', 'secim', 'kod', test.yeri()))$$);
select test.deger('...', $$select test.davet()$$, '1');
select test.olur('geri alınır', $$select test.karar('incele-' || test.k('elif'), null)$$);
select test.deger('...', $$select test.davet()$$, '0');

-- Sınırlar
select test.ret('eski günün listesine yazılmaz', $$select public.koc_isareti_yaz(gizli.bugun() - 8, 'sessiz-' || test.k('elif'), jsonb_build_object('ogrenciId', test.k('elif')), '{"is":"gorustu"}')$$);
select test.ret('tanınmayan iş', $$select test.karar('sessiz-' || test.k('elif'), '{"is":"uydurma"}')$$);
select test.ret('tanınmayan satır', $$select test.karar('uydurma', '{"is":"gorustu"}')$$);
select test.olur('görüştüğünü yazar', $$select test.karar('sessiz-' || test.k('elif'), '{"is":"gorustu"}')$$);
select test.deger('... son temas bugündür', $$select (((test.ogr('elif') ->> 'son_temas')::timestamptz at time zone 'Europe/Istanbul')::date = gizli.bugun())::text$$, 'true');
select test.yetkisiz('kayda doğrudan yazılamaz', $$insert into public.takip (koc_id, ogrenci_id, satir, veri, isaret) values (test.k('deniz'), test.k('elif'), 'abc', '{}', '{}')$$);
