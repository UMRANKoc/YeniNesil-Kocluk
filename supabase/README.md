# Veritabanı ve yetkiler

Sürüm 1'in tabloları ve "kim neyi görür" kuralları. Supabase (PostgreSQL) için yazıldı, **henüz hiçbir yere kurulmadı**. Siteye de bağlı değil. Buradaki bütün kişiler uydurmadır.

## Deneme

PostgreSQL 16 veya üstü gerekir. Geçici bir veritabanı açar, dener ve siler:

```
bash supabase/test/calistir.sh
```

## Kim neyi görür

| | Öğrenci | Veli | Koç | Yönetici |
|---|---|---|---|---|
| Program, görev, işaret | Kendisi, gönderilmişse | Gönderilen plan ve haftalık toplam | Kendi öğrencileri | Hepsi |
| Deneme | Kendisi | 24 saat sonra, öncesinde varlığı da belli olmaz | Kendi öğrencileri | Hepsi |
| Yanlışın nedeni (kaygı dahil) | Kendisi | Göremez | Kendi öğrencileri | Hepsi |
| Koçun özete yazdığı | Hemen | 3 saat sonra, gece açılmaz | Kendi yazdığı ve öğrencileri | Hepsi |
| Öğrenci-koç yazışması | Kendisi | Göremez | Kendisi | Göremez |
| Veli-koç yazışması | Göremez | Kendisi | Kendisi | Göremez |
| Haftalık yoklama | Kendisi | Göremez | Her bakış kaydedilerek | Yalnız kimin baktığını |
| Koçun özel notu | Göremez | Göremez | Yalnız yazan | Göremez |
| Başlangıç yanıtları | Kendisi | Göremez | Kendi öğrencileri | Hepsi |
| Fiyat ve paketler | Göremez | Göremez | Göremez | Hepsi |

Ziyaretçi yalnız yöneticinin açtığı paketleri görür. Koç ve yönetici ikinci adımı geçmeden hiçbir şey göremez. Koçu değişen öğrencide eski koç erişimini, yeni koç eski yazışma ve notları kaybeder.

## Dosyalar

| Yer | Ne var |
|---|---|
| `migrations/…100` - `400` | Tablolar ve kendiliğinden işleyen kurallar |
| `migrations/…500_sunucu` | Hesap açma, davet, giriş beklemesi. Yalnız sunucu çağırır |
| `migrations/…600_islemler` | Ekranların çağırdığı işlemler |
| `migrations/…700_yetkiler` | **Bütün erişim kuralları** |
| `icerik/lgs_konulari.sql` | LGS konuları. Taşımalardan sonra bir kez elle yüklenir |
| `test/01` | Bütün tablolar x bütün kişiler |
| `test/02` - `08` | Sınırlar, davet, kilitler, işlemler, denenmiş saldırılar, içerik, konu listesi |

Yeni tablo ekleyen, `700_yetkiler` gibi izin ve kural yazar, `test/01` listesine satır ekler. Eklemezse test kalır. Yeni tablo ve işlem kendiliğinden kapalı başlar.

## LGS konuları

2027 LGS için 6 dersin konuları (2018 programı) ve 2028 için Maarif'in 7 ve 8. sınıf temaları. Hepsi onaysız girer; öğrenci ve veli, öğretmen onaylayana kadar görmez. Üst konu ve alt konu ayrı ayrı onaylanır: üst konusu onaysız kalan alt konu tek başına görünür.

`kaynak` sütununda MEB kazanım kodu ve bağlantısı yazar. Bakılan MEB tablolarında ayrıca geçmeyen alt konular orada belli edilir. Eski ve yeni program arasındaki eşleme (`konu_esleme`) boştur, öğretmen kararı ister.

## Kurarken

1. Supabase'de herkese açık kayıt ve e-postayla şifre sıfırlama kapatılır, en kısa şifre 15 karakter yapılır, sızmış şifre denetimi ve güvenli şifre değiştirme açılır.
2. API'ye `public` açılır. `sunucu` açılırsa yalnız `service_role` ulaşır. `gizli` açılmaz.
3. Teknik e-posta rastgele üretilir (`<rastgele>@giris.invalid`), kullanıcı adından türetilmez. Türetilirse giriş beklemesi atlanabilir.
4. Giriş sırası: `giris_dene` (ad + cihaz, sınır 5) ve `giris_dene` (yalnız ad, sınır 50) → `teknik_adres` → şifre → `giris_dogru`. İzin yoksa şifreye bakılmaz.
5. Davet sırası: `davet_dogrula` → (veli ise `veli_onayla`) → `davet_tut` → şifreyi yaz → `davet_bitir`. `davet_bitir` hata verirse yazılan şifre rastgele bir şifreyle değiştirilir.
6. `hesap_ac` çağrılmadan önce sunucu, isteyenin oturumunu ve ikinci adımını (`aal2`) doğrular; `p_yapan` istemciden alınmaz.
7. "Tüm cihazlardan çıkış"ta ve hesap kapatmada Supabase oturumları da sonlandırılır.
8. Koçun ikinci adımı ilk girişte, koçun yanında kurulur. İkinci adımı kurulmamış bir koç hesabının şifresini bilen kişi, adımı kendi telefonuna kurabilir.
9. İlk yönetici hesabı elle eklenir.

## Bilerek bırakılanlar

- **Koça güvenilen yer:** Öğrencinin bağlantısını ve velinin kodunu koç üretir ve iletir. Kötü niyetli bir koç bunlarla öğrenci adına girebilir ya da veli yerine onay verebilir. Bağlantı üretimi ve şifre değişimi kayda geçer, ama engellenmez. Engellemek için kodun veliye doğrudan gitmesi gerekir.
- Özetteki sayılar açılınca donmaz; koç geçmiş haftayı düzeltirse değişir.
- Öğrenci, veliye açılmış denemeyi değiştiremez; koç düzeltir. Tasarımdaki "düzeltildi" izi henüz yok.
- Karne yükleme, mesaj eki ve günlük görev sınırı (2 ve 3) burada yok.
- Koç hesabı silinmez, kapatılır; yazışma kaydı ona bağlıdır.
- Silinen kaydı 30 gün sonra temizleyen ve saklama süresi dolanı silen zamanlanmış iş yok. `sunucu.silinecekler()` yalnız listeler.
- Veli metinleri ve yoklamanın ayrı izni hukukçu onayı bekler. `metin` tablosu boştur; onaysız yoklama gönderilemez.
