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
}
