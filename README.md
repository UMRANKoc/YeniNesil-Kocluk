# Yeni Nesil Koçluk

LGS ve YKS öğrencileri için koçluk sitesinin ilk hâli. Önce telefon için yapıldı, ana ekrana uygulama gibi kurulur.

**Şu an uydurma verilerle çalışır.** Gerçek giriş ve veritabanı bağlı değildir. Gerçek öğrenci bilgisi, şifre veya gizli anahtar bu depoya yazılmaz.

## Neler var

- Giriş: her gün giriş, öğrencinin ve velinin ilk girişi, şifre yenileme, koçun iki adımı, bütün hata hâlleri
- Öğrencinin Bugün ekranı: dershaneye giden ve gitmeyen iki hâliyle
- Koçun ana ekranı: “Bugün kime bakmalıyım”, telefonda ve bilgisayarda
- “Bu haftan nasıl?”: öğrenci dershane, az çalışacağı ve çalışamayacağı günleri söyler, her hafta tek kartla onaylar, Haftam'dan değiştirir; görevler yeni günlere kendiliğinden yerleşir
- Öğrencinin bağlantısını koç gönderir, 6 haneli kodunu kurum söyler: ikisini tek kişi bilmez, koç öğrencinin adına giremez
- Velinin şifre yenilemesi: yedek kodla kendisi, açık kalan telefonundan ya da gelen bağlantıyla. Yedek kodsuz yenilenen hesapta yazışma ve randevu, kurum arayıp ekrandaki sayıyı doğrulayana dek kapalıdır
- Koçun haftalık programı: öneriyle açılır, koç düzeltip gönderir
- Koçun video kampları: bitiş tarihi haftadaki boş görev yerinden hesaplanır, videolar programın önerisine girer
- Öğrencinin kitapları ve koçun kitap kontrolü: sıradaki test, bekleyen sonuç, plan azaltma, kütüphane ve kitap onayı
- Öğrencinin denemeleri: karne yükleme, yalnız okunamayan sayıyı sorma, elle giriş, sıradaki 3 konu, veliye açılma saati
- Koçun karneleri: sınıfın dosyasını yükleme, belirsiz karneleri çözme, kazanımı konuya bağlama, geri alma, itiraz
- Mesajlar: öğrenci, veli ve koç kutuları; her mesajda kesin yanıt saati, konuşma isteği, 10 saniye Vazgeç, şablon ve duyuru
- Randevu ve görüşme: öğrenci, veli ve koç; saat seçme ve değiştirme, koçun daveti, katılma vakti, yedek bağlantı, görüşme notu, tatilde kalan görüşmeleri taşıma
- Haftalık yoklama: öğrencinin dört sorusu, koçun okuması ve izni, veliye açıklaması; yanıtlar cihaza yazılmaz
- Yönetim paneli: hesap açma, kapatma ve silme, koç ayırma, paketler ve fiyatın kime görüneceği, bilgi isteyenler, konu onayı, sınav şablonları, işlem kaydı, çöp kutusu
- Ziyaretçinin tanıtım ve fiyat sayfası, dışarıdan öğretmenin konu onayı sayfası
- Velinin haftalık özeti ve Denemeler; öğrenci aynı ekranı “Velim ne görüyor?” ile önizler
- İnternet yokken işaretleme; bağlanınca kendiliğinden gönderme

Diğer ekranlar henüz yok, düğmeleri bunu söyler.

## Çalıştırma

Node 22 gerekir.

```
npm install
npm run dev      # geliştirme
npm test         # kuralların testleri
npm run build    # yayımlanacak site: dist/
```

Giriş ekranının altındaki **Örnek hesaplar** (`#/deneme`) bütün hâlleri açar.

## Klasörler

| Yer | Ne var |
|---|---|
| `src/giris` | Giriş ekranları |
| `src/bugun` | Bugün ekranı; kurallar `mantik.ts` |
| `src/koc` | Koçun ana ekranı; sıralama ve kapanma kuralları `mantik.ts` |
| `src/hafta` | Bu haftan nasıl?, Haftam ve haftalık kart; günlük sınır, dinlenme ve görev taşıma kuralları `mantik.ts` |
| `src/program` | Haftalık program; sınır, öneri ve sıra kuralları `mantik.ts` |
| `src/kamp` | Video ve kamp takibi; bitiş, tempo ve kayma hesabı `mantik.ts` |
| `src/kitap` | Kitaplarım ve koçun Kitaplar ekranı; sıradaki test, hız, azaltma ve koça düşen işler `mantik.ts` |
| `src/sinav` | Denemelerim ve koçun Karneler ekranı; 3 konu ve veli saati `mantik.ts`, karne okuma ve eşleştirme `karne.ts` |
| `src/mesaj` | Mesajlar; yanıt ve arama sözü, sıra, düzeltme ve şablon kuralları `mantik.ts`, kutunun ortak hâli `MesajSaglayici.tsx` |
| `src/randevu` | Görüşme, Randevu ve Randevular ekranları; katılma vakti, boş yer, tatil ve doluluk kuralları `mantik.ts` |
| `src/yoklama` | Haftalık yoklama; kartın çıktığı ve kalktığı gün, koçun okuma sırası `mantik.ts` |
| `src/yonetim` | Yönetim paneli, ziyaretçi ve öğretmen sayfaları; bütün kurallar ve kayda yazılan işler `mantik.ts` |
| `src/hatirlatma` | Hatırlatmalar ekranı; telefonun izni `src/ortak/bildirim.ts`, gösterme `public/bildirim.js`, gönderme `supabase/functions/hatirlat` |
| `src/veli` | Velinin haftalık özeti ve Denemeler; cümleler `mantik.ts`, net ve eğilim `src/ortak/net.ts` |
| `src/servis` | Sunucuyla konuşan tek kapı |
| `src/ortak` | Oturum, depo, gönderilmeyi bekleyenler (`kuyruk.ts`), metin ve ortak parçalar |
| `src/deneme` | Örnek hesaplar sayfası |

## Gerçek sunucu bağlanırken

1. `src/servis/sunucu` klasörü `Servis` arayüzünün gerçek hâlidir. Bütün işler bağlıdır.
2. Site `VITE_SUPABASE_URL` ile derlenince onu kullanır, `DENEME` kendiliğinden `false` olur. Ekranlar değişmez. Kurulum adımları `supabase/README.md` içindedir.
3. Şunlar tarayıcıda değil **sunucuda** denetlenmelidir: hesap türü, deneme sayısı ve bekleme, şifre kuralı, bağlantının 72 saat ve tek kullanım sınırı, veli onayı, oturum süresi, kimin hangi veriyi gördüğü, yoklama yanıtı açılmadan önceki doğrulama ve kimin baktığının kaydı, yoklama yanıtının veliye hiç gönderilmemesi, okunan yanıtın değişmemesi, koçun izninde görüşmelerin iptali, öğrencinin günlerinin veliye kapalı olması, haftalık programın günlük sınırları, karar bekleyen iş ve başlanan görevlerin değişmemesi.
   Velisine açılmamış deneme velinin cihazına hiç gönderilmez. Plan gönderilirken işaret, neden ve yarım kalan görev çıkarılır.
   Koçun baktığı sonucu öğrenci değiştiremez; onaysız ve yedek kitaptan test ödev verilmez. Excel dosyası koçun cihazında okunur (`src/kitap/excel.ts`), hiçbir yere gönderilmez; yalnız konu, test adı ve soru sayısı kaydedilir.
   Karne PDF'i yükleyenin cihazında okunur (`src/sinav/pdf.ts`) ve dosya sunucuya gitmez; yalnız sayılar ve kazanımlar gönderilir. TC kimlik no ve sıralama alınmaz. Kaydedilmeyen okuma öğrencide 24 saatte, koçta 7 günde silinir. Okuyucu uydurma PDF'lerle denendi; her yayının düzeni için adı silinmiş örnek karne gerekir. Deneme sürümü dosyayı okumaz, hazır yazı kullanır.
   Mesajlarda yanıt süresi, mesaj sunucuya ulaşınca başlar. Öğrencinin yazışması veliye, geri çekilen mesajın metni kimseye gönderilmez; asıl metin yalnız kayıtta durur. Düzeltme ve geri çekme hakkını, ekin türünü ve boyutunu sunucu yeniden denetler, fotoğraftan konumu siler (`supabase/functions/dosya`). Fotoğraf gönderilmeden önce cihazda küçültülür. Bildirimde yalnız “Yeni mesajın var” yazar. Saklama süresini ve silme isteğini hukukçu belirler.
   Boş saati ilk alan alır; aynı yere iki kişi düşmemesini sunucu tek işlemde sağlar. Konu, görüşme notu, koçun daveti ve “rahat konuşamıyorum” veliye hiç gönderilmez. Koçun değişikliği karşıya bir dakika sonra bildirilir. Meet ya da Zoom bağlantısı sunucudan gelir; 18 yaş altıyla görüntülü görüşmeyi önce hukukçu onaylar.
   Yönetim panelinde her işin yetkisini, doğrulama kodunu ve işlem kaydını sunucu denetler; kayıt değiştirilemez, kaydı tutulamayan öğrenci dosyası açılmaz. Fiyatı kapalı paketin fiyatı ziyaretçiye hiç gönderilmez. Koçun özel notu ve yoklama yanıtları yöneticiye gönderilmez. Tarihe kurulan fiyat, kapanacak hesap, sıradaki kayıt, 30 günlük çöp kutusu ve 90 günlük bilgi isteği her gün sunucuda işlenir. Dinî bayramlar her yıl elle girilir. Paketler, fiyatlar, iade koşulu ve 2027 sınav sayıları örnektir.
   Öğrencinin yanıtı ile koçun “Bu hafta farklı”sı aynı kayda yazılır, son yazan geçerlidir. Görevleri sunucu taşır, tarayıcıdaki kural yalnız hemen göstermek içindir.
   Velinin kısıtlı hesabını, arama sayısını ve yedek kodu sunucu denetler: kod geri çözülemez saklanır, sayı yöneticiye ve cihazın belleğine yazılmaz, kısıt satır kuralında uygulanır. Şifre değişince eski oturumlar sunucuda kapanır.
   YouTube'dan video bilgisi sunucuda alınır (`supabase/functions/videolar`). Yayından önce YouTube'un 18 yaş altı ve toplam izleme süresi kuralları kontrol edilir.
4. Veli onayı ve aydınlatma metinlerini önce hukukçu onaylar. Metne öğrencinin günleri ve dershane bilgisi eklenir.
