-- Koç köprüdür, anahtar değildir: şifre yenileme, kısıtlı veli, yedek kod, kurumun araması.
-- Sevgi, Elif Naz'ın velisi; koçu Deniz.

create table test.j (ad text primary key, deger text);
create function test.yaz(p text, d text) returns text language sql security definer as $$
  insert into test.j values (p, d) on conflict (ad) do update set deger = excluded.deger; select 'yazıldı' $$;
create function test.al(p text) returns text language sql stable security definer as $$ select deger from test.j where ad = p $$;
create function test.kisitli(p text) returns boolean language sql stable security definer as $$
  select exists (select 1 from gizli.kisitli where hesap_id = test.k(p)) $$;
create function test.istek(p text, t text) returns uuid language sql stable security definer as $$
  select id from public.arama_istegi where hesap_id = test.k(p) and tur = t and sonuclandi_at is null $$;
-- Sunucunun yaptığı iki adım: tut, şifreyi yaz, bitir.
create function test.bitir(p_kisi text, p_jeton text, p_sifre text) returns text language plpgsql as $$
begin
  if sunucu.davet_tut(p_jeton) is distinct from test.k(p_kisi) then return 'tutulamadı'; end if;
  update auth.users set encrypted_password = p_sifre where id = test.k(p_kisi);
  perform sunucu.davet_bitir(p_jeton);
  return 'bitti';
end $$;
grant execute on all functions in schema test to anon, authenticated;
update auth.users set encrypted_password = 'ozet-1' where id in (test.k('sevgi'), test.k('elif'), test.k('nur'));
delete from public.riza where ogrenci_id = test.k('elif') and tur = 'yoklama';

-- Numara
select test.ol('deniz');
select test.satir('koç velinin numarasını görür', $$select 1 from public.iletisim where hesap_id = test.k('sevgi')$$, 1);
select test.ret('koç velinin numarasını değiştiremez', $$update public.iletisim set telefon = '+905000000099' where hesap_id = test.k('sevgi')$$);
select test.ret('koç velinin numarasını silemez', $$delete from public.iletisim where hesap_id = test.k('sevgi')$$);
select test.olur('koç öğrencisinin numarasını yazar', $$update public.iletisim set telefon = '+905000000098' where hesap_id = test.k('elif')$$);
select test.ol('yonetici');
select test.ret('yönetici doğrulandı işaretini elle koyamaz', $$update public.iletisim set dogrulandi_at = now() where hesap_id = test.k('nur')$$);
select test.olur('yönetici numarayı değiştirir', $$update public.iletisim set telefon = '+905000000097' where hesap_id = test.k('sevgi')$$);
select test.satir('değişen numara yeniden doğrulanır, eskisi durur',
  $$select 1 from public.iletisim where hesap_id = test.k('sevgi') and dogrulandi_at is null and onceki_telefon is not null and degisti_at is not null$$, 1);
select test.ret('öğrencinin numarası bu yolla doğrulanmaz', $$select public.numara_dogrula(test.k('elif'), '+905000000098')$$);

-- Koçun bağlantısı: kısıtlı açılır
select test.ol('deniz');
select test.olur('koç yenileme bağlantısı üretir', $$select test.yaz('koc', jeton) from public.davet_uret(test.k('sevgi')) where tur = 'yenileme'$$);
select test.sahne();
select test.olur('kullanıcı adı doğrulanır', $$select 1 from sunucu.davet_dogrula(test.al('koc'), 'sevgi.v' || to_char(gizli.bugun(), 'YY')) where sonuc = 'tamam'$$);
select test.deger('şifre yenilenir', $$select test.bitir('sevgi', test.al('koc'), 'ozet-2')$$, 'bitti');
select test.deger('hesap kısıtlıdır', $$select test.kisitli('sevgi')::text$$, 'true');
select test.satir('hangi yolla yenilendiği kayıttadır', $$select 1 from public.islem_kaydi where islem = 'sifre_belirlendi' and kayit_id = test.k('sevgi')::text and alanlar = '{yenileme}' and yapan_id = test.k('deniz')$$, 1);

select test.ol('sevgi', null, now() + interval '2 seconds');
select test.satir('kısıtlıyken denemeler açık', 'select 1 from public.deneme', 1);
select test.olur('kısıtlıyken haftalık özet açık', $$select 1 from public.veli_haftalik_ozet(test.k('elif'), date_trunc('week', gizli.bugun())::date - 7)$$);
select test.satir('kısıtlıyken onaylar görünür', 'select 1 from public.riza', 1);
select test.satir('kısıtlıyken yazışma kapalı', 'select 1 from public.yazisma', 0);
select test.satir('kısıtlıyken mesajlar kapalı', 'select 1 from public.mesaj', 0);
select test.satir('kısıtlıyken duyurular kapalı', 'select 1 from public.duyuru', 0);
select test.satir('kısıtlıyken randevular kapalı', $$select jsonb_array_elements(public.randevularim() -> 'randevular')$$, 0);
select test.yetkisiz('kısıtlıyken yazışma açılmaz', $$select public.yazisma_ac(test.k('elif'))$$);
select test.yetkisiz('kısıtlıyken randevu alınmaz', $$select public.randevu_yap(jsonb_build_object('tur', 'al', 'cocuk', test.k('elif')))$$);
select test.yetkisiz('kısıtlıyken yeni onay verilmez', $$select public.riza_ver(test.k('elif'), (select id from public.metin where tur = 'yoklama'))$$);
select test.yetkisiz('kısıtlıyken veri silme istenmez', $$insert into public.veri_talebi (ogrenci_id, tur) values (test.k('elif'), 'silme')$$);
select test.yetkisiz('kısıtlıyken veri indirme istenmez', $$insert into public.veri_talebi (ogrenci_id, tur) values (test.k('elif'), 'indirme')$$);
select test.deger('ekran kısıtı bilir, sayı daha yok', 'select kisitli::text || arama_bekliyor || (sayi is null) from public.hesap_durumum()', 'truefalsetrue');
select test.sahne();
select test.yetkisiz('kısıtlı hesap yedek kod alamaz', $$select sunucu.yedek_kod_uret(test.k('sevgi'))$$);
select test.ol('deniz');
select test.satir('koç velinin yazışmasını görmeye devam eder', $$select 1 from public.yazisma where veli_id = test.k('sevgi')$$, 1);
select test.olur('koç yeni bağlantı üretse de', $$select test.yaz('koc', jeton) from public.davet_uret(test.k('sevgi'))$$);
select test.sahne();
select test.olur('... doğrulansa da', $$select 1 from sunucu.davet_dogrula(test.al('koc'), 'sevgi.v' || to_char(gizli.bugun(), 'YY')) where sonuc = 'tamam'$$);
select test.deger('... kullanılsa da', $$select test.bitir('sevgi', test.al('koc'), 'ozet-3')$$, 'bitti');
select test.deger('kısıt kalkmaz', $$select test.kisitli('sevgi')::text$$, 'true');

-- Öbür veli etkilenmez
select test.ol('murat');
select test.satir('aynı öğrencinin öbür velisi kısıtlanmaz', 'select 1 from public.yazisma', 1);

-- Kurumun araması
select test.ol('sevgi', null, now() + interval '2 seconds');
select test.olur('veli "Beni arayın"a basar', $$select test.yaz('sayi', public.beni_ara())$$);
select test.deger('sayı 4 hanelidir', $$select (test.al('sayi') ~ '^[0-9]{4}$')::text$$, 'true');
select test.deger('yeniden basınca aynı sayı', $$select (public.beni_ara() = test.al('sayi'))::text$$, 'true');
select test.deger('... ekranda da o', $$select (sayi = test.al('sayi') and arama_bekliyor)::text from public.hesap_durumum()$$, 'true');
select test.ol('murat');
select test.yetkisiz('kısıtlı olmayan veli arama istemez', 'select public.beni_ara()');
select test.ol('deniz');
select test.satir('koç arama isteklerini görmez', 'select 1 from public.arama_istegi', 0);
select test.yetkisiz('koç sayıyla kısıtı kaldıramaz', $$select public.arama_dogrula(test.istek('sevgi', 'dogrula'), test.al('sayi'))$$);
select test.ol('yonetici');
select test.satir('yönetici isteği tek satır görür', $$select 1 from public.arama_istegi where hesap_id = test.k('sevgi') and tur = 'dogrula' and sonuclandi_at is null$$, 1);
select test.ret('numara doğrulanmadan kısıt kalkmaz', $$select public.arama_dogrula(test.istek('sevgi', 'dogrula'), test.al('sayi'))$$);
select test.olur('yönetici numarayı doğrular', $$select public.numara_dogrula(test.k('sevgi'), '+905000000097')$$);
select test.deger('yanlış sayı 1', $$select public.arama_dogrula(test.istek('sevgi', 'dogrula'), 'xx')::text$$, 'false');
select test.deger('boş sayı uymaz', $$select public.arama_dogrula(test.istek('sevgi', 'dogrula'), null)::text$$, 'false');
select test.deger('yanlış sayı 3', $$select public.arama_dogrula(test.istek('sevgi', 'dogrula'), 'xx')::text$$, 'false');
select test.satir('uymayan sayı kayda geçer', $$select 1 from public.islem_kaydi where islem = 'sayi_uymadi'$$, 3);
select test.sahne();
select test.deger('kısıt durur', $$select test.kisitli('sevgi')::text$$, 'true');
-- 3 yanlıştan sonra sayı yenilenir (10.000'de bir aynısı çıkabilir, o yüzden sayaca bakılır).
select test.deger('sayaç yeni sayıyla baştan başlar', $$select yanlis::text from gizli.kisitli where hesap_id = test.k('sevgi')$$, '0');
select test.yaz('sayi', (select sayi from gizli.kisitli where hesap_id = test.k('sevgi')));
select test.ol('yonetici');
select test.deger('doğru sayı', $$select public.arama_dogrula(test.istek('sevgi', 'dogrula'), test.al('sayi'))::text$$, 'true');
select test.ol('sevgi', null, now() + interval '2 seconds');
select test.satir('yazışma açılır', 'select 1 from public.yazisma', 1);
select test.olur('yeni onay verilir', $$select public.riza_ver(test.k('elif'), (select id from public.metin where tur = 'yoklama'))$$);
select test.deger('ekranda kutu kalmaz', 'select kisitli::text || arama_bekliyor from public.hesap_durumum()', 'falsefalse');

-- Yedek kod: koça gitmeden, kısıtsız
select test.sahne();
select test.olur('veli yedek kod alır', $$select test.yaz('kod', sunucu.yedek_kod_uret(test.k('sevgi')))$$);
select test.deger('kod 12 karakterdir', $$select (test.al('kod') ~ '^[A-HJ-NP-Z2-9]{12}$')::text$$, 'true');
select test.satir('kodun kendisi saklanmaz', $$select 1 from sunucu.yedek_kod y where y::text like '%' || test.al('kod') || '%'$$, 0);
select test.deger('yanlış kod', $$select sunucu.yedek_kod_dogrula('sevgi.v' || to_char(gizli.bugun(), 'YY'), 'AAAABBBBCCCC')$$, null);
select test.deger('kod başkasının adıyla uymaz', $$select sunucu.yedek_kod_dogrula('elif.n27', test.al('kod'))$$, null);
select test.deger('olmayan ad da aynı yanıtı alır', $$select sunucu.yedek_kod_dogrula('yok.yok', test.al('kod'))$$, null);
select test.yetkisiz('koç yedek kod alamaz', $$select sunucu.yedek_kod_uret(test.k('deniz'))$$);
select test.yetkisiz('yönetici de alamaz', $$select sunucu.yedek_kod_uret(test.k('yonetici'))$$);
select test.ol('deniz');
select test.olur('koç bir bağlantı daha üretir', $$select test.yaz('koc', jeton) from public.davet_uret(test.k('sevgi'))$$);
select test.sahne();
select sunucu.davet_dogrula(test.al('koc'), 'sevgi.v' || to_char(gizli.bugun(), 'YY')), test.bitir('sevgi', test.al('koc'), 'ozet-4');
select test.deger('koçun bağlantısı yine kısıtlar', $$select test.kisitli('sevgi')::text$$, 'true');
select test.ol('deniz');
select test.yaz('koc', jeton) from public.davet_uret(test.k('sevgi'));
select test.sahne();
select test.olur('gerçek veli yedek kodunu yazar, küçük harf ve boşluk sorun olmaz',
  $$select test.yaz('yedek', sunucu.yedek_kod_dogrula('sevgi.v' || to_char(gizli.bugun(), 'YY'), lower(substr(test.al('kod'), 1, 4)) || ' ' || substr(test.al('kod'), 5))) where test.al('kod') is not null$$);
select test.ol('deniz');
select test.yaz('koc', jeton) from public.davet_uret(test.k('sevgi'));
select test.sahne();
select test.deger('koç araya bağlantı üretip bunu düşüremez', $$select test.bitir('sevgi', test.al('yedek'), 'ozet-5')$$, 'bitti');
select test.deger('kısıt kalkar', $$select test.kisitli('sevgi')::text$$, 'false');
select test.deger('koçun açık bağlantısı kapanır', $$select durum from sunucu.davet_oku(test.al('koc'))$$, 'kapali');
select test.deger('kod ikinci kez işlemez', $$select sunucu.yedek_kod_dogrula('sevgi.v' || to_char(gizli.bugun(), 'YY'), test.al('kod'))$$, null);

-- Yarıda kalan yedek kod, kod yenilenince geçersizdir.
select test.yaz('kod', sunucu.yedek_kod_uret(test.k('sevgi')));
select test.yaz('yedek', sunucu.yedek_kod_dogrula('sevgi.v' || to_char(gizli.bugun(), 'YY'), test.al('kod')));
select sunucu.yedek_kod_uret(test.k('sevgi'));
select test.deger('eski kodla başlayan yenileme bitmez', $$select test.bitir('sevgi', test.al('yedek'), 'x')$$, 'tutulamadı');

-- Açık kalan telefon
select test.yetkisiz('istek yokken cihazdan yenilenemez', $$select sunucu.cihazdan_yenile(test.k('sevgi'), now() + interval '2 seconds')$$);
select sunucu.giris_istegi_yaz('sevgi.v' || to_char(gizli.bugun(), 'YY'));
select test.ol('sevgi', null, now() + interval '2 seconds');
select test.satir('açık telefonda istek görünür', 'select 1 from public.hesap_durumum() where yenileme_istendi_at is not null', 1);
select test.ol('deniz');
select test.yaz('koc', jeton) from public.davet_uret(test.k('sevgi'));
select test.ol('sevgi', null, now() + interval '2 seconds');
select test.satir('koç bağlantı üretince de görünür', 'select 1 from public.hesap_durumum() where yenileme_istendi_at is not null', 1);
select test.sahne();
select test.yetkisiz('kapanmış oturum "Evet" diyemez', $$select sunucu.cihazdan_yenile(test.k('sevgi'), now() - interval '1 hour')$$);
select test.yetkisiz('oturum anı bilinmiyorsa da', $$select sunucu.cihazdan_yenile(test.k('sevgi'), null)$$);
select test.olur('"Evet, ben istedim"', $$select test.yaz('cihaz', sunucu.cihazdan_yenile(test.k('sevgi'), now() + interval '2 seconds'))$$);
select test.deger('şifre orada belirlenir', $$select test.bitir('sevgi', test.al('cihaz'), 'ozet-6')$$, 'bitti');
select test.deger('hesap yine kısıtlıdır', $$select test.kisitli('sevgi')::text$$, 'true');

-- "Ben istemedim"
select test.ol('deniz');
select test.yaz('koc', jeton) from public.davet_uret(test.k('nur'));
select test.sahne();
select sunucu.giris_istegi_yaz((select kullanici_adi from public.giris_bilgisi where hesap_id = test.k('nur')));
select test.ol('nur', null, now() + interval '2 seconds');
select test.olur('"Ben istemedim"', 'select public.yenilemeyi_istemedim()');
select test.satir('kutu kapanır', 'select 1 from public.hesap_durumum() where yenileme_istendi_at is not null', 0);
select test.sahne();
select test.deger('bağlantı kapanır', $$select durum from sunucu.davet_oku(test.al('koc'))$$, 'kapali');
select test.deger('hesap kısıtlanmaz', $$select test.kisitli('nur')::text$$, 'false');
select test.satir('yöneticiye düşer', $$select 1 where test.istek('nur', 'istemedi') is not null$$, 1);
select test.ol('murat');
select public.yenilemeyi_istemedim();
select test.sahne();
select test.satir('istek yokken bildirim yazılmaz', $$select 1 where test.istek('murat', 'istemedi') is not null$$, 0);

-- "Ben değiştirmedim"
select test.satir('son değişimden önceki şifrenin özeti bilinir', $$select 1 from sunucu.eski_sifre_oku('sevgi.v' || to_char(gizli.bugun(), 'YY')) where ozet = 'ozet-5'$$, 1);
update sunucu.eski_sifre set degisti_at = now() - interval '31 days';
select test.satir('30 günden eskisi dönmez', $$select 1 from sunucu.eski_sifre_oku('sevgi.v' || to_char(gizli.bugun(), 'YY'))$$, 0);

-- İçerideki kişi yedek kodla girmiş olsun: tam yetkili ve yeni kodu var.
delete from gizli.kisitli;
select test.yaz('kod', sunucu.yedek_kod_uret(test.k('sevgi')));
select test.yaz('yedek', sunucu.yedek_kod_dogrula('sevgi.v' || to_char(gizli.bugun(), 'YY'), test.al('kod')));
select test.olur('veli bildirir', $$select sunucu.degistirmedim(test.k('sevgi'))$$);
select test.deger('hesap kısıtlıya döner', $$select test.kisitli('sevgi')::text$$, 'true');
select test.deger('içeridekinin yedek kodu işlemez', $$select sunucu.yedek_kod_dogrula('sevgi.v' || to_char(gizli.bugun(), 'YY'), test.al('kod'))$$, null);
select test.deger('... başlattığı yenileme de', $$select test.bitir('sevgi', test.al('yedek'), 'x')$$, 'tutulamadı');
select test.ol('sevgi', null, now() + interval '2 seconds');
select test.yaz('sayi', public.beni_ara());
select test.ol('yonetici');
select test.ret('bildirim sonuçlanmadan sayı kısıtı kaldırmaz', $$select public.arama_dogrula(test.istek('sevgi', 'dogrula'), test.al('sayi'))$$);
select test.olur('yönetici hesabı korur', $$select public.hesabi_koru(test.k('sevgi'))$$);
select test.satir('istekler kapanır', $$select 1 from public.arama_istegi where hesap_id = test.k('sevgi') and sonuclandi_at is null$$, 0);
select test.ol('sevgi', null, now());
select test.satir('içerideki dışarı çıkar', 'select 1 from public.hesap', 0);
select test.yetkisiz('... arama da isteyemez', 'select public.beni_ara()');
select test.ol('deniz');
select test.olur('koç yeni bağlantı gönderir', $$select test.yaz('koc', jeton) from public.davet_uret(test.k('sevgi')) where tur = 'veli'$$);
select test.sahne();
select test.deger('kullanıcı adı yetmez, kurum kodu gerekir', $$select sonuc from sunucu.davet_dogrula(test.al('koc'), 'sevgi.v' || to_char(gizli.bugun(), 'YY'))$$, 'kod_bekliyor');
select test.ol('yonetici');
select test.yaz('kod', public.veli_kodu_ver(test.k('sevgi')));
select test.ol('deniz');
select test.yaz('koc2', jeton) from public.davet_uret(test.k('sevgi'));
select test.sahne();
select test.deger('kod, koçun sonradan ürettiği bağlantıya geçmez', $$select sonuc from sunucu.davet_dogrula(test.al('koc2'), test.al('kod'))$$, 'kod_bekliyor');
select test.ol('yonetici');
select test.yaz('kod', public.veli_kodu_ver(test.k('sevgi')));
select test.sahne();
select sunucu.davet_dogrula(test.al('koc2'), 'x') from generate_series(1, 4);
select test.ol('yonetici');
select test.yaz('kod', public.veli_kodu_ver(test.k('sevgi')));
select test.sahne();
select test.deger('yeni kodla 5 deneme baştan başlar', $$select kalan::text from sunucu.davet_dogrula(test.al('koc2'), 'x')$$, '4');
select test.olur('yeni kodla girer', $$select 1 from sunucu.davet_dogrula(test.al('koc2'), test.al('kod')) where sonuc = 'tamam'$$);
select test.deger('hesap yeniden açılır', $$select test.bitir('sevgi', test.al('koc2'), 'ozet-7')$$, 'bitti');
select test.deger('kısıtsız', $$select test.kisitli('sevgi')::text$$, 'false');
select test.olur('kullanılmış bağlantıdan "Ben belirlemedim"', $$select sunucu.davet_ben_belirlemedim(test.al('koc2'))$$);
select test.deger('... kısıtlar', $$select test.kisitli('sevgi')::text$$, 'true');
select test.ol('yonetici');
select test.olur('yönetici aramada sorun görmez', $$select public.arama_kapat(test.istek('sevgi', 'degistirmedi'))$$);
select test.sahne();
select test.deger('... bu tek başına kısıtı kaldırmaz', $$select test.kisitli('sevgi')::text$$, 'true');

-- Öğrencide kısıt yoktur, her bağlantı kurum kodu ister
select test.ol('deniz');
select test.yaz('koc', jeton) from public.davet_uret(test.k('elif'));
select test.ol('yonetici');
select test.yaz('okod', public.ogrenci_kodu_ver(test.k('elif'), 'yuz_yuze'));
select test.sahne();
select sunucu.davet_dogrula(test.al('koc'), test.al('okod')), test.bitir('elif', test.al('koc'), 'ozet-2');
select test.deger('öğrenci kısıtlanmaz', $$select test.kisitli('elif')::text$$, 'false');
select test.olur('öğrenci "Ben değiştirmedim" der', $$select sunucu.degistirmedim(test.k('elif'))$$);
select test.deger('... yine kısıtlanmaz', $$select test.kisitli('elif')::text$$, 'false');
select test.satir('... yöneticiye düşer', $$select 1 where test.istek('elif', 'degistirmedi') is not null$$, 1);
select test.ol('elif', null, now() + interval '2 seconds');
select test.yetkisiz('öğrenci "Beni arayın" diyemez', 'select public.beni_ara()');
select test.sahne();
select test.yaz('kod', sunucu.yedek_kod_uret(test.k('elif')));
select test.ol('deniz');
select public.ogrenci_reddet(test.k('elif'));
select test.sahne();
select test.deger('"Öğrencim değil" denen hesapta yedek kod işlemez', $$select sunucu.yedek_kod_dogrula('elif.n27', test.al('kod'))$$, null);

update public.hesap set durum = 'acik' where id = test.k('elif');
select test.ol('deniz');
select public.ogrenci_reddet(test.k('elif'));
select test.yaz('koc', jeton) from public.davet_uret(test.k('elif'));
select test.ol('yonetici');
select test.yaz('okod', public.ogrenci_kodu_ver(test.k('elif'), 'yuz_yuze'));
select test.sahne();
select sunucu.davet_dogrula(test.al('koc'), test.al('okod'));
select test.deger('hesap baştan verilir', $$select test.bitir('elif', test.al('koc'), 'ozet-3')$$, 'bitti');
select test.deger('... önceki sahibinin yedek kodu işlemez', $$select sunucu.yedek_kod_dogrula('elif.n27', test.al('kod'))$$, null);
select test.yaz('kod', sunucu.yedek_kod_uret(test.k('elif')));
select test.yaz('yedek', sunucu.yedek_kod_dogrula('elif.n27', test.al('kod')));
update public.hesap set durum = 'pasif' where id = test.k('elif');
select test.deger('hesap kapanınca başlamış yenileme de durur', $$select durum from sunucu.davet_oku(test.al('yedek'))$$, 'kapali');
update public.hesap set durum = 'acik' where id = test.k('elif');
select test.ol('yonetici');
select public.hesabi_koru(test.k('elif'));
select test.sahne();
select test.satir('korunan hesabın yedek kodu silinir', $$select 1 from sunucu.yedek_kod where hesap_id = test.k('elif')$$, 0);

-- Aynı adımlar gerçek sunucu rolüyle de yürür.
grant usage on schema test to service_role;
grant execute on all functions in schema test to service_role;
select set_config('role', 'service_role', false);
select test.olur('sunucu yedek kod üretir', $$select test.yaz('kod', sunucu.yedek_kod_uret(test.k('nur')))$$);
select test.olur('sunucu kodu doğrular', $$select test.yaz('yedek', sunucu.yedek_kod_dogrula((select kullanici_adi from public.giris_bilgisi where hesap_id = test.k('nur')), test.al('kod')))$$);
select test.olur('sunucu bağlantıyı tutar', $$select 1 where sunucu.davet_tut(test.al('yedek')) = test.k('nur')$$);
select test.olur('sunucu bitirir', $$select sunucu.davet_bitir(test.al('yedek'))$$);
select test.satir('sunucu eski özeti okur', $$select 1 from sunucu.eski_sifre_oku((select kullanici_adi from public.giris_bilgisi where hesap_id = test.k('nur')))$$, 1);
select test.olur('sunucu bildirimi yazar', $$select sunucu.degistirmedim(test.k('nur'))$$);
