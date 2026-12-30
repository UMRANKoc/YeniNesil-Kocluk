# Veritabanı ve yetkiler

Sürüm 1'in tabloları ve "kim neyi görür" kuralları. Supabase (PostgreSQL) için yazıldı, **henüz hiçbir yere kurulmadı**. Giriş işlevi ve sitenin gerçek sunucu kodu hazır, ekranların verisi sırayla bağlanıyor. Buradaki bütün kişiler uydurmadır.

## Deneme

PostgreSQL 16 veya üstü gerekir. Geçici bir veritabanı açar, dener ve siler:

```
bash supabase/test/calistir.sh
```

Sitenin gerçek sunucu kodu (`src/servis/sunucu`) ve giriş işlevi, Supabase'in kendi parçalarına karşı denenir. Docker gerekir, hesap gerekmez:

```
bash supabase/test/sunucu/calistir.sh
```

## Kim neyi görür

| | Öğrenci | Veli | Koç | Yönetici |
|---|---|---|---|---|
| Program, görev, işaret | Kendisi, gönderilmişse | Gönderilen plan (günleri yazmadan) ve haftalık toplam | Kendi öğrencileri | Hepsi |
| Deneme | Kendisi | 24 saat sonra, öncesinde varlığı da belli olmaz | Kendi öğrencileri | Hepsi |
| İtiraz edilen karne | Kendisi, sayılmaz | Daha görmediyse hiç; gördüyse yalnız adı | Kendi öğrencileri | Hepsi |
| Karne dosyası, kazanım satırları | Kendi yüklediği, kendi satırları | Göremez | Kendi öğrencileri ve kendi sınıf dosyası | Hepsi |
| Denemedeki düzeltmenin izi | Kendisi | Deneme ona açıldıktan sonrakiler | Kendi öğrencileri | Hepsi |
| Kitap testleri | Kendisi | Göremez | Kendi öğrencileri | Hepsi |
| Duyuru | Kendisine gelen | Kendisine gelen, öbür alıcılar görünmez | Kendi gönderdiği | Göremez |
| Yanlışın nedeni (kaygı dahil) | Kendisi | Göremez | Kendi öğrencileri | Hepsi |
| Koçun özete yazdığı | Hemen | 3 saat sonra, gece açılmaz | Kendi yazdığı ve öğrencileri | Hepsi |
| Öğrenci-koç yazışması | Kendisi | Göremez | Kendisi | Göremez |
| Veli-koç yazışması | Göremez | Kendisi | Kendisi | Göremez |
| Haftalık yoklama | Kendisi | Göremez | Her bakış kaydedilerek | Yalnız kimin baktığını |
| Koçun özel notu | Göremez | Göremez | Yalnız yazan | Göremez |
| Çalışma günleri (Dershanem var, Çalışamam) | Kendisi | Göremez, yalnız haftalık görev sayılarını | Kendi öğrencileri | Hepsi |
| Kurumun arayacağı kişiler | Göremez | Göremez | Göremez | Hepsi |
| Fiyat ve paketler | Göremez | Göremez | Göremez | Hepsi |

Ziyaretçi veritabanına hiç ulaşamaz; yayındaki paketleri, bilgi formunu ve öğretmen onay sayfasını `giris` işlevi getirir. Fiyat yalnız yönetici açtıysa gider. Koç ve yönetici ikinci adımı geçmeden hiçbir şey göremez. Koçu değişen öğrencide eski koç erişimini, yeni koç eski yazışma ve notları kaybeder.

## Dosyalar

| Yer | Ne var |
|---|---|
| `migrations/…100` - `400` | Tablolar ve kendiliğinden işleyen kurallar |
| `migrations/…500_sunucu` | Hesap açma, davet, giriş beklemesi. Yalnız sunucu çağırır |
| `migrations/…600_islemler` | Ekranların çağırdığı işlemler |
| `migrations/…700_yetkiler` | İlk tabloların **erişim kuralları** |
| `migrations/…800_karne` | Karne yükleme, geri alma, itiraz, izli düzeltme ve bunların erişim kuralları |
| `migrations/…900_mesaj_ve_kitap` | Yanıt sözü, geri çekme, ek, duyuru, kitap testleri ve bunların erişim kuralları |
| `migrations/…1000_veli_dogrulama` | Veli kodu, numara doğrulama, yedek kod, kısıtlı veli hesabı |
| `migrations/…1100_haftalik_gunler` | Haftalık çalışma günleri |
| `migrations/…1200_ogrenci_kodu` | Öğrencinin kurum kodu: koç, öğrencinin adına giremez |
| `migrations/…1300_giris_kapisi` | Giriş işlevinin okuduğu bilgiler |
| `migrations/…1400_program_yazma` | Koçun taslağı, programı toplu yazma, gün değişince görevlerin taşınması, kitaptaki sıradaki test |
| `migrations/…1500_deneme_yazma` | Öğrencinin elle girdiği deneme, konu seçimi, işlenen konular, özette kalanı devredilen yarım iş |
| `migrations/…1600_randevu` | Randevu yerleri, alma, davet, taşıma, geri alma, görüşme notu, koçun izni |
| `migrations/…1700_yoklama` | Yoklamayı yazma ve değiştirme, koçun okuması ve kararı |
| `migrations/…1800_mesaj_ekrani` | Kutuyu tek seferde okuma, okundu, yanıt gerekmiyor, konuşma isteği, duyuru |
| `migrations/…1900_koc_listesi` | "Bugün kime bakmalıyım": bekleyenleri tek seferde okuma, koçun kararını uygulama ve geri alma |
| `migrations/…2000_kitap_ekrani` | Kitaplığı tek seferde okuma, değişen hâli yazma, koçun son işini geri alma, kütüphaneye kitap ekleme |
| `migrations/…2100_kamp_ekrani` | Kampı kurma ve değiştirme, videonun programdaki göreve bağlanması, YouTube listesinin saklanması ve yenilenmesi |
| `migrations/…2200_yonetim_paneli` | Yönetim panelinin tek okuması ve tek yazması, kod sorma, geri alma, bilgi isteği, öğretmen onayı, sınav kuralı sürümleri |
| `migrations/…2300_karne_ekrani` | Karne ekranlarının okuması ve yazması, öğrencinin kendi karnesi, denemelerden koça düşen notlar |
| `migrations/…2400_mesaj_ekleri` | Mesaja eklenen dosyanın yüklenmesi, gönderilmesi ve silinmesi |
| `migrations/…2500_veli_izinleri` | Velinin izinlerini görmesi, yoklamaya ayrı izin vermesi, onayını geri alması |
| `migrations/…2600_sabit_gorusme` | Her hafta ya da iki haftada bir aynı saatte olan görüşme |
| `migrations/…2700_zamanlanmis` | Açılan özetin sayılarını dondurma, zamanlanmış günlük işler |
| `migrations/…2800_kendi_izinlerim` | 18 yaşını doldurmuş öğrencinin kendi izinleri |
| `migrations/…2900_toplu_isler` | Koçun Toplu işler ekranı: eksik işaretler, toplu soru, veliye açıklama sırası |
| `migrations/…3000_ayt` | AYT: öğrencinin alan seçimi |
| `migrations/…3100_hatirlatma` | Hatırlatma ayarı, telefonların bildirim adresi, sırası gelenlerin listesi |
| `functions/giris` | Giriş, bağlantı, yedek kod ve şifre yenileme. Gizli anahtar yalnız burada kullanılır |
| `functions/videolar` | YouTube bağlantısındaki videoları getirir. YouTube anahtarı yalnız burada durur |
| `functions/dosya` | Mesaja eklenen fotoğraf ve PDF'i depoya koyar, açar, siler |
| `functions/_shared/sifre.ts` | Şifre kuralı, site de bunu kullanır |
| `icerik/lgs_konulari.sql` | LGS konuları. kur.mjs kendisi yükler |
| `icerik/sinav_sablonlari.sql` | LGS, TYT ve AYT 2027 deneme ayarları, "geçici". kur.mjs kendisi yükler |
| `test/01` | Bütün tablolar x bütün kişiler |
| `test/sunucu` | Gerçek parçalarla deneme |
| `test/02` - `25` | Sınırlar, davet, kilitler, işlemler, denenmiş saldırılar, içerik, konu listesi, karne, mesaj ve kitap, veli doğrulama, haftalık günler, öğrenci kodu, sonra ekran ekran okuma ve yazma |

Yeni tablo ekleyen, kendi dosyasının sonuna izin ve kural yazar, `test/01` listesine satır ekler. Eklemezse test kalır. Yeni tablo ve işlem kendiliğinden kapalı başlar.

## Karne nasıl işler

1. PDF, yükleyenin cihazında okunur (`src/sinav/pdf.ts`, `src/sinav/karne.ts`). **Dosya, TC, okul numarası ve sıralama sunucuya hiç gelmez.** `karne_yukleme_acik` ayarı kapalı gelir; hukukçu onayından sonra açılır.
2. Okunanlar `karne_yukle` ile yazılır. Koçta kişiyi site ad, soyad ve sınıfla bulur, veritabanı yalnız koçun kendi öğrencisi mi diye bakar. Öğrencide ad cihazda karşılaştırılır, yazılmaz.
3. `karne.sorun` boşsa hazırdır. Değilse `karne_coz`: `kisi`, `bilgi`, `sayi`, `iki_karne`. Okunamayan sayı boş gönderilir, tahmin edilmez.
4. `karne_kaydet` hazır olanları kaydeder ve yalnız onları döndürür. Elle girilmiş aynı deneme tek kayıt kalır, veli saati değişmez.
5. Geri alma: `karne_kaydini_geri_al` (son toplu kayıt, 24 saat), `karne_geri_al` (tek karne, süresiz; ayırma dosya durdukça).
6. İtiraz: `itiraz_et` veli saatini durdurur, `itiraz_sonuclandir` ya da `itirazi_geri_cek` kaldığı yerden sürdürür. Koç karar verdikten sonra aynı karneye yeniden itiraz edilemez.
7. Ekranlar `karneleri_oku` / `karneleri_yaz` (koç) ve `karnem` / `karnemi_kaydet` (öğrenci) kullanır; aradaki işlemleri onlar çağırır. Karnede kazanım varsa öğrencinin konuları oradan işaretlenir.
8. Eğilime, nete ve programa yalnız `deneme_neti.sayilir` olanlar girer.

## Haftalık günler

Öğrenci + tarih başına tek kayıt (`ogrenci_gunu`): Çalışırım, Dershanem var, Az çalışırım, Çalışamam. Öğrenci de koç da `gunleri_yaz` ile yazar, son yazan geçerlidir. Koçun değişikliği ve tatil sonraki haftaya geçmez, öğrencinin yanıtı geçer.

- Ekranlar `haftanin_gunleri` okur: yedi gün, kimin yazdığı ve en çok kaç görev. Satırı olmayan gün devralınır.
- Kart ve ekran `haftayi_yanitla` çağırır. `hafta_yaniti` satırı yoksa öğrenci yanıtlamamıştır, program beklemez.
- Haftada en az bir gün boş kalır. Pazar açılırsa cumartesi, olmazsa ilk "Çalışırım" günü boşalır.
- Günlük sınırlar `ayar` tablosunda `gunluk_sinir`dir.

## Kitaplar

Kural sitededir (`src/kitap/mantik.ts`), kayıt buradadır. `kitaplarim` öğrencinin kitap kaydının tamamını bir "hâl" ve sürümüyle verir. Site kuralı işletir, yeni hâli `kitap_yaz` ile gönderir; arada başka cihazdan yazıldıysa sürüm tutmaz, site yeniden okuyup dener.

- Koç her şeyi yazar. Öğrenci yalnız sonucunu, listede olmayan kitabın adını ve testlerini, "hatırlamıyorum"u; koçun baktığı sonuç kapalıdır.
- Boş, sıradaki ve atlanan test yazılmaz, okurken bulunur. Yalnız planda testi olan ana kitaptan ödev önerilir.
- Koçun her işinden önceki hâl bir gün saklanır. `kitap_geri_al`, öğrenci arada bir şey yazdıysa geri almaz.
- Kitabı ekleyen koç düzeltir. Konusu belli olmayan test, konusu yazılınca kitabın sonuna eklenir ki numaralar kaymasın.
- Sayılar ve sınav günü `ayar` tablosunda `kitap`tır.

## Kamplar

Tempo, bitiş ve kayma hesabı sitededir (`src/kamp/mantik.ts`), kayıt buradadır. Videonun bittiği ayrıca yazılmaz: programdaki görevin (`gorev.video_id`) işaretinden bulunur.

- Koç bağlantı yapıştırır, `videolar` işlevi listeyi ortak kampa (`kamp`, `kamp_video`) yazar, site başlıktan konuyu bulur (`src/kamp/esle.ts`). Anlaşılmayanı koç seçer.
- Kamp ilk videosu programla gidince öğrenciye ve veliye açılır. Gönderilmiş programda duran video yeniden önerilmez; bittiği hâlde testi hiçbir programda olmayan video yeniden test alır.
- Veli yalnız kampın adını, bitişini, kaydıysa ilk tarihini ve nedenini görür (`veli_kamplari`). Tarih, program gidince ve koç kampı değiştirince yenilenir.
- Kitabında boş test kalmayan konuda videodan sonra not gözden geçirilir.
- Sayılar `ayar` tablosunda `kamp`tır, sınav günü `kitap` ayarındaki `sinavlar`dan, tatiller `tatil` tablosundan gelir.

## Yönetim paneli

`yonetim_oku()` panelin bütün verisini, `yonetim_yap(is)` bütün işlerini görür. Ekranın sözleri ve ön denetimi sitededir (`src/yonetim/mantik.ts`), yetkiye, fiyata ve koda veritabanı bakar.

- **Kod:** Koç ya da yönetici hesabı açmak, onları yeniden açmak, yöneticinin erişimini kesmek ve kalıcı silmek her seferinde yeni bir kod ister; girişi yenilemek ve fiyat yayınlamak son 10 dakikada girilmiş kodla olur. İşlev kodu `kodTazele` ile sorar, veritabanı jetondaki anına bakar.
- **Geri al:** Son iş 10 dakika içinde, araya başka değişiklik girmediyse geri alınır (`gizli.geri_satiri`). Bağlantı, kod, erişim kesme ve kalıcı silme geri alınmaz.
- **Hesap açma, girişi yenileme, kalıcı silme** Supabase'in giriş hesabına dokunduğu için `giris` işlevinden geçer.
- Koçu ayrılan öğrenci, yenisi seçilene dek panelde yöneticide görünür. Kayıtta eski koç durur: yönetici öğrencinin koçu olamaz, yoksa bağlantı ve kod aynı kişide buluşurdu.
- Kayıt fiyatı kayıt gününde kilitlenir, yazılı verilen fiyat süresi dolana dek yükselmez. Paket, fiyat ve kayıt tabloları panel dışında yazılamaz.
- Sayısı değişen sınav kuralı yeni sürüm açar, eski denemeler eski sürümde kalır.

## Veli kodu ve şifre yenileme

Koç yalnız bağlantı gönderir. Velinin numarasını ve ilk kodunu kurum verir.

1. İlk giriş: koç `davet_uret` ile bağlantıyı gönderir. Yönetici numarayı arar, paneldeki "Aradım, kodu göster" `numara_dogrula` ve `veli_kodu_ver` çağırır, kodu telefonda okur. Kod yalnız son bağlantıda işler.
2. Şifre yenilemenin üç yolu: yedek kod (`yedek_kod_dogrula`), açık kalan telefon (`cihazdan_yenile`), koçun bağlantısı. Son ikisinde veli hesabı **kısıtlı** açılır: özet, denemeler ve onayı geri alma açık; yazışma, randevu, yeni onay, veri talebi ve yedek kod kapalı.
3. Kısıtı yedek kod ya da kurumun araması kaldırır. Veli `beni_ara` der, ekranında 4 haneli sayı çıkar; yönetici sayıyı sorup `arama_dogrula` ile yazar. Yönetici sayıyı göremez.
4. "Ben değiştirmedim" veliyi kısıtlıya döndürür ve yöneticiye düşer. Yönetici `hesabi_koru` ile içeridekini çıkarır; hesap yeni bağlantı ve yeni kurum koduyla açılır.
5. Öğrencide kısıt yoktur, bildirimler ve yedek kod aynıdır.
6. Öğrenciye giden **her** bağlantı, ilk giriş ve şifre yenileme, kurumun kodunu ister. Koç `davet_uret` ile bağlantıyı gönderir; yönetici `kod_bekleyenler` listesinden `ogrenci_kodu_ver` çağırır ve kodu öğrencinin kendisine söyler: `yuz_yuze` (görüntülü görüşme de olur) ya da `veli_telefonu` (numara önceden doğrulanmış olmalı). Nasıl verdiği kayda geçer. Koç yeni bağlantı üretirse kod düşer. Yedek kod ve açık kalan telefon koçtan geçmez, kod istemez.

## LGS konuları

2027 LGS için 6 dersin konuları (2018 programı) ve 2028 için Maarif'in 7 ve 8. sınıf temaları. Hepsi onaysız girer; öğrenci ve veli, öğretmen onaylayana kadar görmez. Üst konu ve alt konu ayrı ayrı onaylanır: üst konusu onaysız kalan alt konu tek başına görünür.

`kaynak` sütununda MEB kazanım kodu ve bağlantısı yazar. Bakılan MEB tablolarında ayrıca geçmeyen alt konular orada belli edilir. Eski ve yeni program arasındaki eşleme (`konu_esleme`) boştur, öğretmen kararı ister.

## Kurarken

Kısa yol: `node supabase/kur.mjs <commit>` tek bir SQL yazdırır; SQL ekranında çalıştırılınca veritabanı bütün dosyaları bu depodan indirir, özetlerini denetler ve sırayla kurar. Ardından 22, 15, 9 ve dört işlevin yüklenmesi yeter. Çıktı `supabase/kur.sql` dosyasında da durur: telefondan `do $$ begin execute (select content from extensions.http_get('https://raw.githubusercontent.com/…/<commit>/supabase/kur.sql')); end $$;` yeter (önce `create extension if not exists http with schema extensions;`). Kurulan site boştur: örnek hesap ve öğrenci yoktur. Aynı sıra `bash supabase/test/sunucu/calistir.sh kurulum` ile denenir.

1. Supabase'de herkese açık kayıt ve e-postayla şifre sıfırlama kapatılır, en kısa şifre 15 karakter yapılır, sızmış şifre denetimi ve güvenli şifre değiştirme açılır.
2. API'ye `public` açılır. `sunucu` açılırsa yalnız `service_role` ulaşır. `gizli` açılmaz.
3. Teknik e-posta rastgele üretilir (`<rastgele>@giris.invalid`), kullanıcı adından türetilmez. Türetilirse giriş beklemesi atlanabilir.
4. Giriş sırası: `giris_dene` (ad + cihaz, sınır 5) ve `giris_dene` (yalnız ad, sınır 50) → `teknik_adres` → şifre → `giris_dogru`. İzin yoksa şifreye bakılmaz.
5. Davet sırası: `davet_dogrula` → (veli ise `veli_onayla`) → `davet_tut` → şifreyi yaz → `davet_bitir`. `davet_bitir` hata verirse yazılan şifre rastgele bir şifreyle değiştirilir.
6. `hesap_ac` çağrılmadan önce sunucu, isteyenin oturumunu ve ikinci adımını (`aal2`) doğrular; `p_yapan` istemciden alınmaz.
7. "Tüm cihazlardan çıkış"ta ve hesap kapatmada Supabase oturumları da sonlandırılır.
8. Koçun ikinci adımı ilk girişte, koçun yanında kurulur. İkinci adımı kurulmamış bir koç hesabının şifresini bilen kişi, adımı kendi telefonuna kurabilir.
9. İlk yönetici `select * from sunucu.ilk_yonetici('Ad', 'Soyad')` ile açılır (yalnız veritabanının sahibi çağırabilir, başka yönetici varsa çalışmaz). Dönen kullanıcı adı ve `<site>/#/davet/<jeton>` bağlantısı 72 saat geçerlidir, yalnız o kişiye verilir; şifresini ve ikinci adımını kendisi kurar.
10. `dosya` işlevi yüklenir (`supabase functions deploy dosya --no-verify-jwt`). Kapalı `ekler` deposunu taşıma kendisi açar; depoya satır kuralı yazılmaz, tarayıcı doğrudan ulaşamaz. İşlev dosyanın türünü içine bakarak, boyutunu ölçerek denetler, fotoğraftan konumu ve cihaz bilgisini siler. Açmak isteyene, mesajı görebiliyorsa bir saatlik adres verir. Her gece `{"is": "temizle"}` ile çağrılır (22): silinen mesajın ve bir gün içinde gönderilmeyen dosyanın kendisi depodan kalkar.
11. Karne okumaları ve silinmiş denemeler günlük işle silinir (21).
12. Resmî ve dinî tatiller yönetim panelinde Diğer, Kurum ayarları'ndan girilir. Boşsa yanıt sözü tatilde de işler.
13. Yedek kod sırası: `giris_dene` → `yedek_kod_dogrula` → `davet_tut` → şifreyi yaz → `davet_bitir`. `yedek_kod_uret` öncesi şifre yeniden sorulur. `cihazdan_yenile` öncesi oturum doğrulanır; cihaz "Yalnız ben" değilse çağrılmaz.
14. Yanlış şifrede `eski_sifre_oku` özetiyle karşılaştırılır; uyarsa "Bu şifre … değişti" yazar, "Ben değiştirmedim" `degistirmedim` çağırır.

15. `giris` işlevi yüklenir (`supabase functions deploy giris --no-verify-jwt`), sitenin adresi kasaya yazılır: `select sunucu.kasaya_yaz('site_adresi', 'https://…')` (virgülle birden çok olabilir, bir dakikada geçerli olur). İşlev kimliği kendisi denetler; 4, 5, 13 ve 14. adımların sırası onun içindedir.
16. Giriş istekleri işlevden geçtiği için Supabase hepsini aynı adresten sanar. Ayarlardan "IP address forwarding" açılır ve işleve `sb_secret` ile başlayan anahtar verilir. Açılmazsa 5 dakikada 150 girişten sonrası reddedilir.
17. Gerçek site `npm run build:gercek` ile derlenir (`wrangler deploy` kendisi yapar); adres ve herkese açık anahtar `.env.gercek` dosyasındadır. `npm run build` uydurma verilerle çalışan deneme sitesini üretir. Gizli anahtar siteye hiç yazılmaz. Yayın: `npx wrangler deploy` (Cloudflare, `wrangler.jsonc`), güvenlik başlıkları `public/_headers`.
18. API'ye açılan şemalar: `public` ve `sunucu`.
19. Her sınav yılı için yayında bir şablon girilir (`sinav_sablonu`, dersleri ve `bolum` sütunu). YKS'de iki şablon girilir, adları `TYT` ve `AYT` ile başlar; AYT derslerinde `alanlar` sütunu dersi hangi alanın çözdüğünü söyler. Şablon yoksa öğrencinin denemeleri ve velinin özeti açılmaz.
20. `videolar` işlevi yüklenir (`supabase functions deploy videolar --no-verify-jwt`), YouTube Data API anahtarı kasaya `youtube_anahtari` adıyla yazılır. Yazılmazsa koç "YouTube bağlantısı daha kurulmadı" görür, kayıtlı kamplar çalışır. Her gece `{"is": "yenile"}` ile çağrılır (22): YouTube bilgisi 30 günden eski tutulamaz, silinen video da böyle bulunur.
21. Her gece `sunucu.yonetim_gunluk()` çalışır: günü gelen hesabı kapatır; 90 günlük bilgi isteğini, 30 günlük çöpü, süresi dolan karne okumalarını ve 30 günü geçen silinmiş denemeleri siler. `sunucu.silinecekler()` yarıda kalmış kalıcı silmeleri ve kullanılmamış davetleri de listeler.
22. Zamanlanmış işler `pg_cron` ile taşıma sırasında kurulur. İşlevleri çağırabilmeleri için bir kez `select sunucu.kurulumu_tamamla('https://<proje>.supabase.co')` çalıştırılır: adresi kasaya yazar, çağrı anahtarını kendisi üretir. Çalışıp çalışmadığı `select * from cron.job_run_details order by start_time desc` ile görülür.
22. Koç Meet ya da Zoom adresini Randevular ekranında yazar. Yazmazsa katılma düğmesi "Bağlantı hazır değil" der. Bekleme odası açık olmalı: aynı adresi günün bütün görüşmeleri kullanır. Kurum ayarlarında koç izindeyken sorumlu olacak yönetici seçilir.
23. `hatirlat` işlevi yüklenir (`supabase functions deploy hatirlat --no-verify-jwt`). Bildirim anahtar çiftini ilk çalışmasında kendisi üretip kasaya yazar; site açık anahtarı veritabanından okur (`bildirim_anahtarim`). Çift sonradan değişirse herkesin hatırlatmayı yeniden açması gerekir. Site adresi (15) yazılmadan bildirim gitmez. 08.00 - 21.00 arası her 10 dakikada bir çağrılır (22). Gerçek telefonda denenmedi.

## Bilerek bırakılanlar

- Hesap ve yoklama izninin metni `metin` tablosunda yayınlanmadan izin alınmaz. Metinleri `select sunucu.metinleri_yayinla('sorumlunun adı', 'adresi', 'iletişimi')` yayınlar; bu bilgiler depoya yazılmaz. Veli onayını geri alınca hesap hemen kapanır, panelde nedeni yazar ama yöneticiye ayrıca haber gitmez. Veli onayı aranmayan (18 yaşını doldurmuş) öğrenci yoklama iznini ve velisinin görmesini İzinlerim ekranından kendisi verir.
- Koçun listesindeki satırları site kurar (`src/koc/satirlar.ts`), veritabanı yalnız bekleyen kayıtları verir. Veli başka yolla şifresini yenilerse bağlantı isteği sessizce kalkar, "yenilendi" satırı çıkmaz. Kamp en geç tarihini de aşarsa listeye düşer; daha az kayan yalnız Kamplar ekranında görünür. Koç izindeyken bakılmayan yoklama, sorumlu yöneticinin panelinde satır olur; bildirim gitmez.
- Koçun şifre bağlantısında kurum kodu yoktur, kullanıcı adı sorulur. Bağlantıyı yönetici koçun kendisine verir.
- Şifre değiştiği saniyede açılmış eski oturum kapanmış sayılmaz (an saniyeyle tutulur).
- **Koça güvenilen yer:** Koç artık veli yerine onay veremez, yazışamaz; kurum kodunu bilmediği için öğrencinin adına da giremez. Açık kalanlar: öğrenci kodu kendisi koça söylerse korumaz (ekran söylememesini yazar); velinin bağlantısını açan kişi özeti ve denemeleri görür, onayı geri alabilir. Yönetici koçla aynı kişiyse kurum araması ve kurum kodu korumaz. Var olan bir veliyi kardeşe bağlamayı koç hâlâ kendisi yapar.
- Randevu tablolarına doğrudan ulaşılmaz: `randevularim()` kişiye görebileceği kadarını verir, `randevu_yap()` yazar. Her hafta ya da iki haftada bir aynı saatte olan görüşmeyi koç `sabit_gorusme_yaz()` ile kurar; randevular iki hafta öncesinden yazılır, günlük iş sürdürür. Dolu saatin üstüne yazılmaz, o hafta atlanır. "Yer açılınca haber ver" isteği içinde bulunulan hafta geçerlidir.
- Hatırlatmayı kişi kendi telefonunda açar; koça ve ortak cihaza gönderilmez (koçun oturumu 30 dakikada kapanır). 21.00 - 08.00 arası gitmez. Kilit ekranında ad, ders ve mesaj metni yazmaz. Duyuru, koçun daveti, saat değişikliği ve çarşamba sorusu için ayrı bildirim yok. Gönderilemeyen hatırlatma yeniden denenmez.
- Yoklama ve ekran kilidi açılırken sorulan parmak izi ya da telefon şifresini cihaz denetler, sunucu bakışı kaydeder. Ekran kilidi olmayan cihazda yoklama okunamaz.
- Paneldeki "Eski programda olup burada görünmeyen konu" sorusu gerçek veride çıkmaz: `konu_esleme` boştur, ünite düzeyinde bağ yoktur. Açık oturumlar tek tek listelenmez, hepsi birden kapatılır. Yöneticinin yedek kodu yoktur; tek yönetici telefonunu kaybederse Supabase panelinden doğrulaması silinir.
- Sınavın soru sayısı değişirse eski denemenin doğrusu ve neti korunur, boş sayısı yeni sayıya göre yazılır.
- PDF'in içindeki yazar adı gibi bilgiler silinmez, virüs taraması yoktur. Telefonun açamadığı HEIC fotoğraf eklenemez, ekran JPG ister. Dosyanın verilmiş adresi, mesaj geri çekilse de en çok bir saat daha açılır. Ekranda bir kutunun son 100 mesajı görünür.
- Kısıtlı velinin randevusu ve duyuruları da kapalıdır. Tasarımda yazmıyordu; veli adına iş yapıldığı için kapatıldı.
- Özetin sayıları pazartesi 18.00'de, veliye açılınca donar (`ozetleri_dondur`). Koç hep bugünkü hâlini görür. 08.00-18.00 arası öğrencinin gördüğü daha değişebilir.
- Karnenin PDF'ini okuyan program sitededir; taranmış (resim) PDF okunmaz. Yayınların düzeni farklı olabilir: okuyucu gerçek karneyle hiç denenmedi, tanımadığı düzende elle girişe yönlendirir. 3 konu önerisi ve gecikme uyarıları burada yok; burada yalnız kayıtları ve kuralları var. `program_yaz` günlük sınırı aşan programı reddeder; koçun tek tek eklediği görevde sınır aranmaz.
- Koç, sınıfın AYT karnelerini toplu yükleyemez: her öğrencinin dersleri alanına göre değişir. Öğrenci kendisininkini yükler. Dil (YDT) denemesi yok.
- Video YouTube'da açılır ve öğrenci kendisi işaretler. Sitede gömülü oynatma ve izlemeyi ölçme yok; `video_ilerleme` tablosu bunun için hazır durur.
- Karne dosyası silinince (öğrencide en geç 24 saat, koçta 7 gün) kaydedilmemiş okumalar da silinir.
- Öğrenci açılmamış denemesini silerse veli hiç görmez, koç görür.
- "Vazgeç"in 10 saniyesi göndermeden öncedir, ekranda beklenir; veritabanına gelen mesaj gönderilmiştir.
- Koç hesabı silinmez, kapatılır; yazışma kaydı ona bağlıdır.
- Saklama süresi dolan öğrenciler kendiliğinden silinmez: `sunucu.silinecekler()` listeler, kalıcı silme panelden kodla yapılır.
- Metinleri bir hukukçu onaylamadı; sorumluluk siteyi yönetendedir. Yoklama metni yayınlanmadığı için yoklama sorulmaz. Yurt dışına aktarımın standart sözleşmesi tamamlanınca metinlere yeni sürüm gerekir.
