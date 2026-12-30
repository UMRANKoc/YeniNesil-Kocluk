// Yönetim panelinin verisi ve işleri. Kurallar mantik.ts içinde, sunucu da aynısını uygular.

import type { AramaIsi, AramaSonucu } from '../giris/guvenlik';

export type HesapTuru = 'yonetici' | 'koc' | 'ogrenci' | 'veli';

/** Kayıt gününde kilitlenir, paket değişse de değişmez. */
export interface PaketKaydi {
  paket: string;
  ad: string;
  ucret: number;
  bas: string;
  bit: string;
  iade: string;
}

/** Yazılı verilen fiyat. son gününe kadar yükselmez. */
export interface Teklif {
  paket: string;
  ad: string;
  fiyat: number;
  son: string;
}

export interface YonetimHesabi {
  id: string;
  tur: HesapTuru;
  ad: string;
  tel?: string;
  /** Numara son 30 günde değişti: öncekini de ara. */
  eskiTel?: string;
  /** Aynı numara bu kişide de kayıtlı. */
  ayniTel?: string;
  /** Koç ve yönetici. */
  brans?: string;
  /** Öğrencisi olabilir. */
  koc?: boolean;
  /** Giriş yapamıyor, kimliği doğrulanıp yeni bağlantı verilmeli. */
  girisBekler?: boolean;
  /** Öğrenci. */
  kul?: string;
  sinif?: string;
  kocu?: string;
  /** Koçu ayrıldı, yönetici geçici olarak bakıyor. */
  gecici?: boolean;
  kayit?: PaketKaydi;
  /** Bitmeden yenilendi, eskisi bitince başlar. */
  sonraki?: PaketKaydi;
  teklif?: Teklif;
  /** Öğrencinin ya da velinin giriş bağlantısı açık. bekliyor: kurum kodu daha vermedi. */
  girisKodu?: 'bekliyor' | 'verildi';
  /** Koçundan giriş bağlantısı istediğinden beri geçen saat. */
  girisIstegi?: number;
  /** Veli: öğrencisi. */
  ogr?: string;
  /** Birden çok öğrencisi varsa hepsi. */
  ogrler?: string[];
  /** Veli: dogrula: aranmayı bekliyor. bildirim: "Ben değiştirmedim" dedi. istemedim: şifre isteği kendisinin değilmiş. */
  arama?: 'dogrula' | 'bildirim' | 'istemedim';
  /** Şifresi iptal, yeni bağlantı gerekiyor. */
  korundu?: boolean;
  davet?: boolean;
  kapali?: string;
  kapanacak?: string;
  neden?: KapatmaNedeni;
  /** Kapalı hesap yeniden davet edildi. Davet iptal olursa bu güne döner. */
  eskiKapali?: string;
}

export type KapatmaNedeni = 'Veli istedi' | 'Kayıt bitti' | 'Güvenlik' | 'Yanlış açıldı';
export type FiyatGorunurlugu = 'kapali' | 'baglanti' | 'herkes';

export interface PaketAlani {
  ad: string;
  fiyat: number;
  ay: number;
  gorusme: number;
  /** Her satır bir madde. */
  icerik: string;
  iade: string;
  gor: FiyatGorunurlugu;
}

export interface Paket extends PaketAlani {
  id: string;
  yayin: boolean;
  /** Bu fiyatın geçerli olduğu ilk gün. */
  beri?: string;
  /** Fiyatı gösteren bağlantının rastgele parçası. */
  link?: string;
  ileri?: { fiyat: number; tarih: string };
  /** Yayındaki paketin yayınlanmamış değişikliği. */
  taslak?: PaketAlani;
}

export interface BilgiIstegi {
  id: string;
  ad: string;
  kim: 'Veli' | 'Öğrenci';
  sinif: string;
  tel?: string;
  eposta?: string;
  geldi: string;
  durum: 'Yeni' | 'Dönüldü' | 'Kapandı';
  /** Tanıtım mesajı istedi. */
  tanitim?: boolean;
  teklif?: Teklif;
  /** Kişinin kendi bilgisini silebildiği bağlantı. */
  silKodu?: string;
}

export type KonuFarki = 'Aynı' | 'Kısmen' | 'Yeni';
export type AyirmaNedeni = 'Bilgi yanlış' | 'Sınıfa uygun değil' | 'Kaynak eksik';

export interface UniteKonusu {
  ad: string;
  /** Yeni programdaki konunun eski programdaki karşılığı. Yoksa karşılaştırma gerekmez. */
  eski?: string;
  fark?: KonuFarki;
  not?: string;
  /** Öğretmen ayırdı: öğrenciye kapalı. */
  ayri?: AyirmaNedeni;
  /** Ayrılan konu düzeltilip öğretmene yeniden gönderildi. */
  yeniden?: string;
}

export interface Unite {
  id: string;
  ders: string;
  ad: string;
  grup: string;
  kaynak: string;
  /** Maarif Modeli: öğretmen her konuyu eski programla karşılaştırır. */
  esleme?: boolean;
  konular: UniteKonusu[];
  /** Eski programda olup yenisinde görünmeyen konu. */
  kalkan?: { ad: string; sonuc?: 'Kalktı' | 'Başka ünitede' };
  onay?: { kim: string; gun: string };
  /** Öğretmenin yanıtı bekleniyor. */
  gonder?: { kim: string; gun: string; link: string };
  /** Planında bu ünite olan öğrenciler. */
  plan: string[];
}

export interface KuralSurumu {
  no: number;
  /** Kaç yanlış bir doğruyu götürür. */
  oran: number;
  sure: { ad: string; dakika: number }[];
  dersler: { ad: string; soru: number; katsayi?: number }[];
  /** Bu kuralla hesaplanmış deneme sayısı. */
  deneme: number;
}

export interface SinavKurali {
  id: string;
  ad: string;
  /** gecici: kılavuz çıkana dek önceki yılın kuralı. taslak: net hesaplanmaz. */
  durum: 'kesin' | 'gecici' | 'taslak';
  kaynak?: string;
  /** Puan ağırlıkları daha girilmedi. */
  agirliksiz?: boolean;
  /** Sonuncusu geçerli olan. Eski denemeler kendi sürümünde kalır. */
  surumler: KuralSurumu[];
}

/** Ad yazılmaz, hesap kimliği tutulur. Veri silinince satırda "Silinmiş hesap" kalır. */
export interface IslemKaydi {
  gun: string;
  saat: string;
  kim: string;
  tur: 'Hesap' | 'Fiyat' | 'Konu' | 'Şablon' | 'Ayar';
  hesap?: string;
  yazi: string;
}

export interface YonetimVerisi {
  tarih: string;
  /** Giriş yapan yöneticinin hesabı. */
  ben: string;
  /** Resmî tatiller. Dinî bayram günleri her yıl elle eklenir. */
  tatiller: string[];
  /** Elle girilen, önümüzdeki tatiller. */
  tatilListesi: { gun: string; ad: string }[];
  /** Koç izindeyken haber alan yöneticinin hesabı. */
  sorumlu?: string | null;
  /** İzindeki koçlar. bekleyen: yoklaması okunmamış ya da görüşme bekleyen öğrencilerin adları. */
  izinliler: { id: string; bitis: string; bekleyen: string[] }[];
  hesaplar: YonetimHesabi[];
  paketler: Paket[];
  istekler: BilgiIstegi[];
  uniteler: Unite[];
  kurallar: SinavKurali[];
  kayit: IslemKaydi[];
  /** Yanıt bekleyen bilgi isteme ve silme istekleri. */
  talepler: { id: string; ogr: string; isteyen: string; tur: 'indirme' | 'silme'; gun: string; son: string }[];
  cop: { gun: string; paket: Paket }[];
}

export interface YeniHesap {
  tur: HesapTuru;
  ad: string;
  tel?: string;
  brans?: string;
  sinif?: string;
  kocu?: string;
  /** Lise öğrencisi. Boşsa okula gidiyor. */
  okul?: 'okul' | 'acik_lise';
  /** '' sonra seçilecek. */
  paket?: string;
  veliAd?: string;
  veliTel?: string;
  ogr?: string;
  /** Kaydolan bilgi isteği. */
  istek?: string;
}

export interface KuralSayilari {
  oran: number;
  sure: number[];
  soru: number[];
  katsayi: (number | undefined)[];
}

export type YonetimIsi =
  | { tur: 'talepBitir'; id: string }
  | { tur: 'dosyaAc' | 'baglanti' | 'girisYenile' | 'oturumKapat' | 'davetIptal' | 'kapatmaIptal' | 'yenidenAc' | 'kes'; id: string }
  | { tur: 'veliArama'; id: string; ne: AramaIsi; sayi?: string }
  /** Giriş kodu. Öğrenciye yüz yüze ya da velisinin kayıtlı numarasından, veliye kendi numarasından söylenir. */
  | { tur: 'ogrenciKodu'; id: string; nasil: 'yuz' | 'veli' }
  | { tur: 'telYaz'; id: string; tel: string }
  | { tur: 'hesapAc'; hesap: YeniHesap }
  | { tur: 'kocSec'; id: string; koc: string }
  | { tur: 'yenilemeYazildi' | 'kayitYenile'; id: string; paket: string }
  | { tur: 'kapat'; id: string; neden: KapatmaNedeni }
  | { tur: 'ayir'; id: string; yeni: Record<string, string>; not: string }
  | { tur: 'veriSil'; id: string; kim: 'veli' | 'kendi'; dogrulandi: boolean; haber: boolean; ad: string }
  | { tur: 'paketTaslak'; id: string; alan: PaketAlani }
  | { tur: 'paketYayinla'; id: string; alan: PaketAlani; gun?: string }
  | { tur: 'paketSira'; id: string; yon: -1 | 1 }
  | { tur: 'taslakSil' | 'ileriIptal' | 'paketAt' | 'copGeri'; id: string }
  | { tur: 'copSil'; id: string; ad: string }
  | { tur: 'fiyatlariKapat' | 'geriAl' }
  | { tur: 'istekDonuldu' | 'istekKapat' | 'istekSil'; id: string }
  | { tur: 'tatilEkle'; gun: string; ad: string }
  | { tur: 'tatilSil'; gun: string }
  /** '' kimse. */
  | { tur: 'sorumluSec'; id: string }
  | { tur: 'teklif'; id: string; paket: string }
  | { tur: 'uniteGonder'; id: string; kim: string }
  | { tur: 'uniteVazgec' | 'uniteKaldir' | 'konuYeniden'; id: string }
  | { tur: 'kuralKesinlestir'; id: string; sayilar: KuralSayilari; kaynak: string }
  | { tur: 'kuralDuzelt'; id: string; surum: number; sayilar: KuralSayilari; neden: string };

/** Pencerede gösterilecek sonuç. Bağlantılar yalnız bir kez gelir. */
export interface YonetimSonucu {
  mesaj: string;
  geriAlinir?: boolean;
  link?: string;
  veliLink?: string;
  /** Velinin ilk girişte yazacağı 6 haneli kod. Kurum verir, koç görmez. */
  veliKod?: string;
  /** Öğrencinin giriş kodu. */
  kod?: string;
  arama?: AramaSonucu['hal'];
  kul?: string;
  /** Açılan hesap. */
  id?: string;
}

export type YonetimYaniti =
  | { hal: 'tamam'; sonuc: YonetimSonucu; veri: YonetimVerisi }
  | { hal: 'red'; neden: string }
  /** her: bu işte kod her seferinde sorulur. */
  | { hal: 'kod'; her: boolean; uymadi?: boolean };

/** Ziyaretçinin gördüğü. Fiyat kapalıysa hiç gönderilmez. */
export interface AcikPaket {
  id: string;
  ad: string;
  ay: number;
  gorusme: number;
  icerik: string[];
  iade: string;
  fiyat?: { tutar: number; beri: string; ileri?: { fiyat: number; tarih: string } };
}

export interface BilgiFormu {
  ad: string;
  /** Telefon ya da e-posta. */
  iletisim: string;
  kim: 'Veli' | 'Öğrenci';
  sinif: string;
  tanitim: boolean;
}

export interface OgretmenSayfasi {
  kim: string;
  unite: Pick<Unite, 'ad' | 'ders' | 'kaynak' | 'esleme' | 'kalkan' | 'konular'>;
}

export interface OgretmenYaniti {
  konular: Pick<UniteKonusu, 'fark' | 'not' | 'ayri'>[];
  kalkan?: 'Kalktı' | 'Başka ünitede';
}
