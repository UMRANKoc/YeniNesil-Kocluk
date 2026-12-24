// Ekranların sunucuyla konuştuğu tek kapı.
// Bugün arkasında uydurma veri var (deneme.ts). Gerçek giriş ve veritabanı
// bağlanırken bu arayüzü uygulayan yeni bir dosya yazılır, ekranlar değişmez.
// Deneme sınırı, hesap türü ve "kim neyi görür" kuralı sunucuda denetlenmelidir.

export type Rol = 'ogrenci' | 'veli' | 'koc';

/** 'ben': 30 gün hatırlanır. 'ortak': 30 dakika boşta kalınca kapanır. */
export type Cihaz = 'ben' | 'ortak';

export interface Hesap {
  kullaniciAdi: string;
  rol: Rol;
}

export interface Bekleme {
  /** Beklemenin biteceği an (ms). */
  bitis: number;
  dakika: number;
}

export type GirisSonucu =
  | { tur: 'tamam'; hesap: Hesap }
  | { tur: 'kod'; islem: string }
  | { tur: 'uymadi' }
  | { tur: 'bekle'; bekleme: Bekleme };

export type KodSonucu = Exclude<GirisSonucu, { tur: 'kod' }>;

export type DavetTuru = 'ogrenci' | 'veli' | 'yenileme';

/** Bağlantıyı açan kişi doğrulanana dek ad veya kullanıcı adı dönmez. */
export type DavetDurumu =
  | { durum: 'gecerli'; tur: DavetTuru }
  | { durum: 'dolmus' | 'kullanilmis' | 'kapali'; tur: DavetTuru };

export type DogrulamaSonucu =
  | { tur: 'uymadi' }
  | { tur: 'kapandi' }
  | { tur: 'tamam'; kullaniciAdi: string; ogrenciAdi: string; hitap: string };

export type GorevTuru = 'test' | 'not' | 'video';

export interface Gorev {
  id: string;
  tur: GorevTuru;
  ders: string;
  gorev: string;
  kisa: string;
  kaynak: string;
  /** Koçun tahmini, dakika. */
  sure: number;
  neden: string;
  soru?: number;
  /** Önce bitmesi gereken videonun id'si. */
  bagli?: string;
  devir?: boolean;
}

export interface Isaret {
  durum: 'yapildi' | 'yarim' | 'yapilmadi' | 'islenmedi';
  dershane?: boolean;
  yanlis?: number;
  bos?: number;
  anladi?: boolean;
  takildi?: boolean;
  kac?: number;
  neden?: string;
}

export type Isaretler = Record<string, Isaret>;

export interface Program {
  satir: [etiket: string, metin: string];
  dershane: boolean;
  yoklama: boolean;
  gorevler: Gorev[];
}

export interface BugunVerisi {
  /** YYYY-AA-GG, İstanbul saatiyle. */
  tarih: string;
  yeniMesaj: boolean;
  gorusme?: { saat: string };
  durum: 'hazir' | 'dinlenme' | 'programYok' | 'onayBekliyor';
  program?: Program;
  isaretler: Isaretler;
}

/** Koçun listesindeki tek bir iş. Bir öğrencinin birden çok işi olabilir. */
export interface KocSatiri {
  id: string;
  ogrenciId: string;
  ad: string;
  sinif: string;
  /** once: güvenlik. sira: sıradaki işler. uzun: çoktandır konuşulmayan. bekleyen: soruldu, yanıt bekleniyor. */
  grup: 'once' | 'sira' | 'uzun' | 'bekleyen';
  neden: string;
  sure?: string;
  /** Kaç iş günüdür bekliyor. */
  gun: number;
  is:
    | { tur: 'ara'; telefon: string }
    | { tur: 'yanit'; mesaj: string; soz: string }
    | { tur: 'soru'; dugme: string; hazir: string; test?: string }
    | { tur: 'plan'; baslik: string; bilgi: string; secenekler: Secenek[]; yerine?: Secenek[]; konusunca?: string }
    | { tur: 'incele'; secenekler: Secenek[] }
    | { tur: 'onay'; yazilanAd: string; acilis: string };
}

export interface Secenek {
  ad: string;
  alt: string;
  /** Seçilince listede yazacak sonuç. */
  sonuc: string;
  /** degistir: yerine görev seçtirir. konus: önce mesaj gider, iş açık kalır. */
  ozel?: 'degistir' | 'konus';
  /** konus için hazır mesaj. */
  hazir?: string;
}

/** Koçun bir satırda verdiği karar. */
export type KocIsareti =
  | { is: 'mesaj'; mesaj: string }
  | { is: 'secim'; secim: string; sonuc: string }
  | { is: 'ulasilamadi'; saat: string }
  | { is: 'not'; notlar: string[] }
  | { is: 'gorustu' | 'konusuldu' | 'yarin' | 'yanitGerekmiyor' | 'testAc' | 'onayla' | 'reddet' | 'okundu' | 'gorusecek' };

export interface KocVerisi {
  tarih: string;
  /** Listenin alındığı saat. */
  saat: string;
  /** Sunucu sıralar: güvenlik, bugün dolan söz, uzun bekleyen, öğrenciyi durduran iş, sessizlik. */
  satirlar: KocSatiri[];
  gorusmeler: { id: string; saat: string; ad: string; sinif: string; alt: string; dugme: 'not' | 'katil' }[];
  /** Yalnız kimin yanıtladığı. Yanıtlar yoklamaOku ile, doğrulamadan sonra gelir. */
  yoklamalar: { id: string; ogrenciId: string; ad: string; sinif: string; telefon: string }[];
  toplu: { ad: string; alt: string }[];
  topluEnEski: string;
  /** "Uzun süredir konuşmadıkların"da bugün gösterilmeyenler. */
  uzunKalan: number;
  /** Mesajlar alınamadı, liste eksik olabilir. */
  mesajlarEksik: boolean;
  ayar: { enCokOgrenci: number; kilitDakika: number };
  isaretler: Record<string, KocIsareti>;
}

/** Her soru için geçen haftanın ve bu haftanın yanıtı, 1-10. */
export interface YoklamaYaniti {
  id: string;
  yanitlar: { ad: string; once: number; simdi: number }[];
}

/** Sunucuya ulaşılamadı. Yazılanlar silinmeden yeniden denenir. */
export class UlasilamadiHatasi extends Error {
  constructor(readonly neden: 'internet' | 'sunucu') {
    super(neden);
  }
}

export interface Servis {
  girisYap(kullaniciAdi: string, sifre: string): Promise<GirisSonucu>;
  /** Koç ve yönetici hesabında şifreden sonra gelen ikinci adım. */
  kodDogrula(islem: string, kod: string): Promise<KodSonucu>;
  /** Kullanıcı adı kayıtlı olmasa da aynı biçimde tamamlanır. */
  yeniBaglantiIste(kullaniciAdi: string): Promise<void>;
  cikisYap(): Promise<void>;

  davetOku(davet: string): Promise<DavetDurumu>;
  /** Öğrenci adını, veli 6 haneli kodu, şifresini yenileyen kullanıcı adını yazar. */
  davetDogrula(davet: string, yazilan: string): Promise<DogrulamaSonucu>;
  davetKapat(davet: string): Promise<void>;
  veliOnayla(davet: string): Promise<void>;
  /** Bağlantı burada kullanılmış sayılır. */
  sifreBelirle(davet: string, sifre: string): Promise<Hesap>;

  bugunuGetir(hesap: Hesap): Promise<BugunVerisi>;
  /** isaret null ise işaret geri alınır. */
  isaretGonder(hesap: Hesap, tarih: string, gorevId: string, isaret: Isaret | null): Promise<void>;

  kocVerisi(hesap: Hesap): Promise<KocVerisi>;
  kocIsaretGonder(hesap: Hesap, tarih: string, satirId: string, isaret: KocIsareti | null): Promise<void>;
  /** Parmak izi veya telefon şifresiyle, ekran başındakinin koç olduğunu doğrular. */
  yenidenDogrula(hesap: Hesap): Promise<boolean>;
  /** Sunucu yeni doğrulama arar ve kimin baktığını kaydeder. Yanıtlar cihaza yazılmaz. */
  yoklamaOku(hesap: Hesap): Promise<YoklamaYaniti[]>;
}
