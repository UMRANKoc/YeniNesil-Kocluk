-- Hesap açma, davet, veli onayı, oturum kapatma, bekleme.

create table test.j (ad text primary key, jeton text, kod text);
create function test.uret(p text) returns text language plpgsql as $$
declare d record;
begin
  select * into d from public.davet_uret(test.k(p));
  perform test.yaz(p, d.jeton, null);
  return d.tur;
end $$;
create function test.yaz(p text, j text, k text) returns void language sql security definer as $$
  insert into test.j values (p, j, k) on conflict (ad) do update set jeton = excluded.jeton, kod = excluded.kod $$;
create function test.kod_yaz(p text, k text) returns void language sql security definer as $$ update test.j set kod = k where ad = p $$;
create function test.jeton(p text) returns text language sql stable as $$ select jeton from test.j where ad = p $$;

insert into test.kisi (ad, rol) values ('mert', 'ogrenci'), ('aylin', 'veli'), ('elif2', 'ogrenci');
insert into auth.users (id, email) select id, id || '@ornek.invalid' from test.kisi where ad in ('mert', 'aylin', 'elif2');
grant execute on all functions in schema test to anon, authenticated;

select test.deger('öğrencinin kullanıcı adı üretilir',
  $$select sunucu.hesap_ac(test.k('deniz'), test.k('mert'), 'ogrenci', 'Mert', 'Çağ', '{"sinav":"LGS","sinav_yili":2027,"sinif":"8","program":"2018"}')$$, 'mert.c27');
select test.deger('aynı ad çakışmaz',
  $$select sunucu.hesap_ac(test.k('deniz'), test.k('elif2'), 'ogrenci', 'Elif', 'Nur', '{"sinav":"LGS","sinav_yili":2027,"sinif":"8","program":"2018"}')$$, 'elif.n27-2');
select test.ret('koç, başka koçun öğrencisine veli açamaz',
  $$select sunucu.hesap_ac(test.k('mine'), test.k('aylin'), 'veli', 'Aylin', 'Çağ', jsonb_build_object('ogrenci_id', test.k('mert')))$$);
select test.ret('koç, koç hesabı açamaz', $$select sunucu.hesap_ac(test.k('deniz'), test.k('aylin'), 'koc', 'X', 'Y')$$);
select test.ret('veli hesap açamaz', $$select sunucu.hesap_ac(test.k('sevgi'), test.k('aylin'), 'ogrenci', 'X', 'Y')$$);
select test.olur('koç veli hesabı açar',
  $$select sunucu.hesap_ac(test.k('deniz'), test.k('aylin'), 'veli', 'Aylin', 'Çağ', jsonb_build_object('ogrenci_id', test.k('mert')))$$);

-- Veli onayı olmadan hiçbir yoldan açılmaz.
select test.ol('deniz');
select test.ret('veli onayından önce öğrenci bağlantısı üretilmez', $$select test.uret('mert')$$);
select test.sahne();
select test.ret('veli onayından önce hesap sunucudan da açılmaz', $$update public.hesap set durum = 'acik' where id = test.k('mert')$$);

-- Veli bağlantısı
select test.ol('deniz');
select test.deger('veli bağlantısı', $$select test.uret('aylin')$$, 'veli');
select test.sahne();
select test.deger('kurum kodu vermeden bağlantı ilerlemez', $$select sonuc from sunucu.davet_dogrula(test.jeton('aylin'), '123456')$$, 'kod_bekliyor');
select test.ol('deniz');
select test.yetkisiz('koç velinin numarasını yazamaz', $$insert into public.iletisim (hesap_id, telefon) values (test.k('aylin'), '+905000000021')$$);
select test.yetkisiz('koç numarayı doğrulayamaz', $$select public.numara_dogrula(test.k('aylin'), '+905000000021')$$);
select test.yetkisiz('koç veli kodunu alamaz', $$select public.veli_kodu_ver(test.k('aylin'))$$);
select test.ol('yonetici');
select test.ret('numara yokken kod verilmez', $$select public.veli_kodu_ver(test.k('aylin'))$$);
select test.olur('yönetici numarayı yazar', $$insert into public.iletisim (hesap_id, telefon) values (test.k('aylin'), '+905000000021')$$);
select test.ret('numara doğrulanmadan kod verilmez', $$select public.veli_kodu_ver(test.k('aylin'))$$);
select test.ret('başka numara doğrulanmaz', $$select public.numara_dogrula(test.k('aylin'), '+905000000022')$$);
select test.olur('yönetici aradığı numarayı doğrular', $$select public.numara_dogrula(test.k('aylin'), '+905000000021')$$);
select test.olur('yönetici kodu verir', $$select test.kod_yaz('aylin', public.veli_kodu_ver(test.k('aylin')))$$);
select test.sahne();
select test.satir('bağlantının kendisi saklanmaz', $$select 1 from sunucu.davet d where d::text like '%' || test.jeton('aylin') || '%'$$, 0);
select test.deger('kod 6 hanelidir', $$select (kod ~ '^[0-9]{6}$')::text from test.j where ad = 'aylin'$$, 'true');
select test.ret('kod girilmeden onay verilemez', $$select sunucu.veli_onayla(test.jeton('aylin'), (select id from public.metin where tur = 'hesap_acma' and surum = 1))$$);
select test.deger('kod girilmeden şifre belirlenemez', $$select sunucu.davet_tut(test.jeton('aylin'))::text$$, null);
select test.deger('yanlış kod', $$select sonuc || kalan from sunucu.davet_dogrula(test.jeton('aylin'), 'abc')$$, 'uymadi4');
select test.deger('doğru kod', $$select sonuc from sunucu.davet_dogrula(test.jeton('aylin'), (select kod from test.j where ad = 'aylin'))$$, 'tamam');
select test.deger('yayımlanmamış metne onay yazılmaz', $$select count(*)::text from public.riza where ogrenci_id = test.k('mert') and sunucu.veli_onayla(test.jeton('aylin'), (select id from public.metin where surum = 2)) is null$$, '0');
select test.olur('veli onaylar', $$select sunucu.veli_onayla(test.jeton('aylin'), (select id from public.metin where tur = 'hesap_acma' and surum = 1))$$);
select test.deger('veli şifresini belirler', $$select (sunucu.davet_tut(test.jeton('aylin')) = test.k('aylin'))::text$$, 'true');
select test.deger('aynı anda ikinci kez tutulamaz', $$select sunucu.davet_tut(test.jeton('aylin'))::text$$, null);
select test.olur('bağlantı kullanılır', $$select sunucu.davet_bitir(test.jeton('aylin'))$$);
select test.deger('kullanılmış bağlantı', $$select durum from sunucu.davet_oku(test.jeton('aylin'))$$, 'kullanilmis');
select test.ret('kullanılmış bağlantı bir daha işlemez', $$select sunucu.davet_bitir(test.jeton('aylin'))$$);
select test.deger('... tutulamaz da', $$select sunucu.davet_tut(test.jeton('aylin'))::text$$, null);

-- Öğrenci bağlantısı
select test.ol('deniz');
select test.deger('onaydan sonra öğrenci bağlantısı üretilir', $$select test.uret('mert')$$, 'ogrenci');
select test.sahne();
select test.deger('süresi 72 saattir', $$select (bitis - now() between interval '71 hours 59 minutes' and interval '72 hours')::text from sunucu.davet where ozet = sunucu.davet_ozeti(test.jeton('mert'))$$, 'true');
select test.deger('kurum kodu olmadan ad yazmak yetmez', $$select sonuc from sunucu.davet_dogrula(test.jeton('mert'), 'Mert Çağ')$$, 'kod_bekliyor');
select test.ol('yonetici');
select test.olur('yönetici öğrenci kodunu yüz yüze verir', $$select test.kod_yaz('mert', public.ogrenci_kodu_ver(test.k('mert'), 'yuz_yuze'))$$);
select test.sahne();
update sunucu.davet set bitis = now() where ozet = sunucu.davet_ozeti(test.jeton('mert'));
select test.deger('süresi dolan bağlantı doğru kodla da işlemez', $$select sonuc from sunucu.davet_dogrula(test.jeton('mert'), (select kod from test.j where ad = 'mert'))$$, 'kapandi');
select test.ol('deniz');
select test.deger('yeni bağlantı', $$select test.uret('mert')$$, 'ogrenci');
select test.ol('yonetici');
select test.kod_yaz('mert', public.ogrenci_kodu_ver(test.k('mert'), 'yuz_yuze'));
select test.sahne();
select test.deger('dört yanlış kod', $$select string_agg((select sonuc || kalan from sunucu.davet_dogrula(test.jeton('mert'), 'yanlış' || n)), ',') from generate_series(1, 4) n$$, 'uymadi4,uymadi3,uymadi2,uymadi1');
select test.deger('beşinci yanlışta bağlantı kapanır', $$select sonuc from sunucu.davet_dogrula(test.jeton('mert'), 'x')$$, 'kapandi');
select test.deger('sonra doğru kod da açmaz', $$select sonuc from sunucu.davet_dogrula(test.jeton('mert'), (select kod from test.j where ad = 'mert'))$$, 'kapandi');
select test.ol('deniz');
select test.deger('bir bağlantı daha', $$select test.uret('mert')$$, 'ogrenci');
select test.ol('yonetici');
select test.kod_yaz('mert', public.ogrenci_kodu_ver(test.k('mert'), 'yuz_yuze'));
select test.sahne();
select test.olur('kod doğrulanır', $$select * from sunucu.davet_dogrula(test.jeton('mert'), (select kod from test.j where ad = 'mert')) where sonuc = 'tamam'$$);
select test.olur('öğrenci şifresini belirler', $$select sunucu.davet_tut(test.jeton('mert'))$$);
select test.olur('hesap açılır', $$select sunucu.davet_bitir(test.jeton('mert'))$$);

-- Koç "Bu öğrencim" diyene dek
select test.ol('mert');
select test.deger('onay bekleyen öğrenci durumunu görür', 'select onay_bekliyor::text from public.durumum()', 'true');
select test.satir('... ama öğrenci kartını göremez', 'select 1 from public.ogrenci', 0);
select test.ret('... yazışma da açamaz', $$select public.yazisma_ac(test.k('mert'))$$);
select test.ret('... kendini onaylayamaz', $$select public.ogrenci_onayla(test.k('mert'))$$);
select test.ol('mine');
select test.ret('başka koç onaylayamaz', $$select public.ogrenci_onayla(test.k('mert'))$$);
select test.ol('deniz');
select test.olur('koç onaylar', $$select public.ogrenci_onayla(test.k('mert'))$$);
select test.ol('mert');
select test.satir('onaydan sonra görür', 'select 1 from public.ogrenci', 1);
select test.ol('deniz');
select test.olur('koç "Öğrencim değil" der', $$select public.ogrenci_reddet(test.k('mert'))$$);
select test.ol('mert');
select test.satir('açık oturum hemen kapanır', 'select 1 from public.hesap', 0);

-- Oturum
select test.ol('elif', null, now() + interval '5 seconds');
select test.olur('açık oturum çalışır', 'select 1 from public.gorev');
select test.olur('tüm cihazlardan çıkar', 'select public.tum_cihazlardan_cik()');
select test.ol('elif', null, now() - interval '1 second');
select test.satir('eski oturum artık göremez', 'select 1 from public.gorev', 0);
select test.sahne();
create function test.ham(p_talep jsonb) returns void language sql as $$
  select set_config('request.jwt.claims', p_talep::text, false), set_config('role', 'authenticated', false) $$;
select test.ham(jsonb_build_object('sub', test.k('kerem'), 'aal', 'aal1', 'amr', jsonb_build_array(jsonb_build_object('method', 'otp', 'timestamp', 9999999999))));
select test.satir('şifresiz açılmış oturum göremez', 'select 1 from public.hesap', 0);
select test.sahne();
select test.ham(jsonb_build_object('sub', test.k('kerem'), 'aal', 'aal1'));
select test.satir('giriş yöntemi yazmayan oturum göremez', 'select 1 from public.hesap', 0);

select test.ol('deniz');
select test.olur('koç hesap kapatır', $$select public.hesap_kapat(test.k('kerem'))$$);
select test.ol('kerem');
select test.satir('kapanan hesap hiçbir şey göremez', 'select 1 from public.hesap', 0);
select test.ol('nur');
select test.satir('kapanan öğrencinin velisi de göremez', 'select 1 from public.deneme', 0);
select test.sahne();
select test.deger('kapanan hesabın teknik adresi dönmez', $$select sunucu.teknik_adres('kerem.a27')$$, null);

select test.ol('hakan');
select test.olur('veli hesap iznini geri alır', $$select public.riza_geri_al(test.k('toprak'), 'hesap_acma')$$);
select test.ol('toprak');
select test.satir('öğrencinin hesabı kapanır', 'select 1 from public.hesap', 0);
select test.ol('mine');
select test.olur('koç hesabı yeniden açmak ister', $$select public.hesap_yeniden_ac(test.k('toprak'))$$);
select test.ret('izin yokken bağlantı üretilmez', $$select test.uret('toprak')$$);

-- Giriş isteği ve bekleme
select test.sahne();
create function test.dokuz_deneme() returns text language plpgsql as $$
declare r record; s text[];
begin
  for i in 1..9 loop
    select * into r from sunucu.giris_dene('a');
    s := s || case when not r.izin then 'ret' else coalesce(round(extract(epoch from r.bekle_bitis - clock_timestamp()) / 60)::text, '-') end;
    -- Bekleme dolmuş gibi yapılır.
    update sunucu.giris_denemesi set bekle_bitis = now() - interval '1 second' where anahtar = 'a' and i < 9;
  end loop;
  return array_to_string(s, ',');
end $$;
select test.olur('giriş isteği yazılır', $$select sunucu.giris_istegi_yaz('elif.n27')$$);
select test.olur('ikinci istek birleşir', $$select sunucu.giris_istegi_yaz(' ELIF.n27 ')$$);
select test.olur('olmayan ad da aynı biter', $$select sunucu.giris_istegi_yaz('yok.yok')$$);
select test.ol('deniz');
select test.deger('koç isteği tek satır görür', 'select string_agg(sayi::text, '','') from public.giris_istekleri()', '2');
select test.ol('mine');
select test.satir('başka koç görmez', 'select 1 from public.giris_istekleri()', 0);
select test.ol('yonetici');
select test.satir('yönetici 24 saatten önce görmez', 'select 1 from public.giris_istekleri()', 0);
select test.sahne();
select test.deger('ilk 4 yanlışta bekleme yok, sonra 1, 5, 15, 30, 30 dakika',
  $$select test.dokuz_deneme()$$, '-,-,-,-,1,5,15,30,30');
select test.deger('beklerken deneme kabul edilmez', $$select izin::text from sunucu.giris_dene('a')$$, 'false');
select test.deger('başka cihaz beklemez', $$select izin::text from sunucu.giris_dene('b')$$, 'true');
select test.olur('doğru şifre sayacı siler', $$select sunucu.giris_dogru('a')$$);
select test.deger('... ve baştan başlar', $$select (izin and bekle_bitis is null)::text from sunucu.giris_dene('a')$$, 'true');

-- Silme: giriş hesabı silinince öğrencinin her şeyi gider.
update public.ogrenci set sinav_yili = 2026 where id = test.k('elif');
select test.deger('süresi dolmadan listelenmez', $$select count(*)::text from sunucu.silinecekler() where gizli.bugun() < '2027-07-01'$$, '0');
delete from auth.users where id in (test.k('elif'), test.k('sevgi'), test.k('murat'));
create function test.kalan(p uuid) returns int language plpgsql as $$
declare t record; n int; toplam int := 0;
begin
  for t in select table_name from information_schema.columns where table_schema = 'public' and column_name = 'ogrenci_id'
    and table_name not in ('islem_kaydi', 'deneme_neti') loop
    execute format('select count(*) from public.%I where ogrenci_id = $1', t.table_name) into n using p;
    toplam := toplam + n;
  end loop;
  return toplam;
end $$;
select test.deger('silinen öğrenciden kayıt kalmaz', $$select test.kalan(test.k('elif'))::text$$, '0');
