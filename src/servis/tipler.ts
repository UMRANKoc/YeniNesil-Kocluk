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
  /** baslangic: ilk programı daha gelmedi, başlangıç soruları açık. */
  durum: 'hazir' | 'dinlenme' | 'programYok' | 'onayBekliyor' | 'baslangic';
  program?: Program;
  /** Pazartesi: haftalık özet öğrenciye açıldı, velisi bu saatte görecek. */
  ozetHazir?: string;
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
    | { tur: 'onay'; yazilanAd: string; acilis: string }
    /** Program sayfasında yapılır. */
    | { tur: 'baslangic' };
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
  ayar: { enCokOgrenci: number };
  isaretler: Record<string, KocIsareti>;
}

/** Her soru için geçen haftanın ve bu haftanın yanıtı, 1-10. */
export interface YoklamaYaniti {
  id: string;
  yanitlar: { ad: string; once: number; simdi: number }[];
}

export interface Kitap {
  id: string;
  ders: string;
  ad: string;
  not: string;
  /** Eski öğretim programına göre basılmış. */
  eski?: boolean;
}

export interface GunSiniri {
  ders: number;
  okul: number;
  haftasonu: number;
}

/** Öğrencinin başlangıç yanıtları. Her soru boş kalabilir, kalanı koçla tamamlanır. */
export interface BaslangicYaniti {
  sinif?: 'dogru' | 'yanlis';
  okul?: 'okul' | 'acik';
  dershane?: 'evet' | 'hayir' | 'belirsiz';
  /** Pazartesi 0. */
  dershaneGunleri: number[];
  gunlerBelirsiz?: boolean;
  /** Koçun girdiği günler değişmiş. Koç bakana dek eskisi geçerli. */
  dershaneDegisti?: boolean;
  kitap?: 'var' | 'yok' | 'sonra';
  kitaplar: string[];
  /** Listede olmayan, koçun onaylayacağı kitap adları. */
  yeniKitaplar: string[];
  /** Başladığı kitapların adları. */
  baslanan: string[];
  hatirlamiyor?: boolean;
  gun?: 'uygun' | 'belirsiz';
  /** Yalnız öğrencinin değiştirdiği günler. */
  gunSayilari: Record<number, number>;
  dinlenme?: number;
}

/** Koçun girdiği bilgiler ve sınırlar. Sınırlar panelden değişir. */
export interface BaslangicProfili {
  /** "8. sınıftasın, 2027 LGS'ye hazırlanıyorsun." */
  cumle: string;
  kisa: string;
  /** Okul durumu yalnız 9-12. sınıfa sorulur. */
  okulSor: boolean;
  /** Koç dershane programını girdiyse ders günleri. */
  dershaneGunleri?: number[];
  /** Koç günleri girmedi ama gidip gitmediğini biliyor. */
  dershaneyeGidiyor?: boolean;
  sinir: { dershaneli: GunSiniri; dershanesiz: GunSiniri };
  /** "10-25" */
  gorevDakika: string;
  kitaplar: Kitap[];
}

export interface BaslangicBilgisi {
  profil: BaslangicProfili;
  yanit: BaslangicYaniti;
  /** Koça giden son hâl. */
  gonderilen?: BaslangicYaniti;
  /** Koçun baktığı gün, YYYY-AA-GG. */
  bakildi?: string;
  /** "Koçumla dolduracağım" dedi. */
  kocla: boolean;
  /** İlk program gönderildiyse haftasının pazartesisi. */
  programBaslangici?: string;
}

/** Koçun yanıtlar için verdiği karar. */
export type BaslangicKarari = 'sinifKalsin' | 'dershaneKalsin' | 'gidiyor' | 'gitmiyor' | 'bakildi';

/** Haftalık programdaki tek görev. */
export interface ProgramGorevi {
  id: string;
  /** Pazartesi 0, pazar 6. */
  gun: number;
  ders: string;
  konu: string;
  is: 'test' | 'video' | 'not' | 'ogren';
  /** Testin veya kamptaki videonun sırası. */
  no?: number;
  soru?: number;
  /** Koç azaltmadan önceki soru sayısı. */
  tamSoru?: number;
  /** "1-5. sorular" */
  aralik?: string;
  neden?: string;
  /** Hangi günkü dershane dersinin tekrarı. Neden bundan yazılır. */
  dersGunu?: number;
  /** Önce bitmesi gereken görev: videonun testi videodan önce gelmez. */
  once?: string;
  /** Geçen haftadan yarım kalan iş. */
  kalan?: boolean;
  /** Koç elle koydu ya da değiştirdi, öneri yenilenince kalır. */
  elle?: boolean;
}

export interface ProgramTaslagi {
  gorevler: ProgramGorevi[];
  dinlenme: number;
  /** Bu hafta dershane olmayan ders günleri. */
  derssiz: number[];
  /** yogun: en çok 1 görev. yok: çalışamayacak. */
  ozel: Record<number, 'yogun' | 'yok'>;
  silinen: string[];
  /** Yarım kalan işe ne olacağına karar verildi. */
  kararVerildi: boolean;
  /** Boşsa site kendisi yazar. */
  gerekce: string;
  gerekceEski: boolean;
}

export interface KonuBilgisi {
  ad: string;
  kitap: string;
  siradakiTest: number;
  soru: number;
  siradakiVideo?: number;
  /** Paragraf gibi, ders notu olmayan konu. */
  notsuz?: boolean;
}

export interface ProgramBilgisi {
  ogrenci: { id: string; ad: string; sinif: string };
  /** Haftanın pazartesisi. */
  hafta: string;
  /** Bu günden öncesi geçti, görev konmaz. */
  ilkGun: number;
  durum: 'hazir' | 'sorularYanitsiz' | 'dersProgramiYok';
  tatiller: number[];
  dersler: Record<number, string[]>;
  /** Günlük en çok görev. Panelden değişir, koç da aşamaz. */
  sinir: GunSiniri;
  /** Öğrencinin söylediği günlük görev sayıları. Sınırdan küçükse o geçerlidir. */
  gunSayilari?: number[];
  /** Öğrencinin seçtiği dinlenme günü. Yoksa pazar. */
  dinlenme?: number;
  /** Başlangıç yanıtları. bekliyor: koç bakmadan öneri açılmaz, ilk program gitmez. degisti: sonradan değişti, koç henüz bakmadı. */
  baslangic?: { profil: BaslangicProfili; yanit: BaslangicYaniti; kararlar: BaslangicKarari[]; bekliyor: boolean; degisti: boolean };
  son2Hafta: { verilen: number; yapilan: number };
  son7GunEksiksiz: boolean;
  /** Öğrenciye özel bilgi satırları. */
  satirlar: string[];
  haftaninKonusu: string;
  /** Öneri sırasıyla. */
  adaylar: ProgramGorevi[];
  konular: Record<string, KonuBilgisi[]>;
  bekleyen?: { gorev: ProgramGorevi; baslik: string; aciklama: string; bilgi: string };
  taslak?: ProgramTaslagi;
  /** Öğrencinin başladığı görevler kilitlidir. */
  baslayan: string[];
  /** zaman: ISO. Öğrenci bir göreve başlayınca gönderme geri alınamaz. */
  gonderim?: { zaman: string; geriAlinir: boolean };
  ayar: { enAzGorev: number; enAzKayit: number; baslangicOrani: number; notDakika: number; ogrenDakika: number; videoDakika: number };
}

export interface ProgramListesi {
  hafta: string;
  toplam: number;
  kisiler: { id: string; ad: string; sinif: string; not: string }[];
}

/** Kamptaki tek video. Konudaki sırası no. */
export interface KampVideosu {
  id: string;
  konu: string;
  no: number;
  /** Videonun süresi, dakika. */
  dk: number;
  /** youtube: sitede açılamaz. cocuk: izleme ölçülmez. İkisinde de öğrenci işaretler. */
  izleme?: 'youtube' | 'cocuk';
  bitti?: 'olctu' | 'isaret';
  /** Testi de çözüldü, konu pekişti. */
  test?: boolean;
  /** Takıldı, kaç iş günüdür koçu bekliyor. Test ve sıradaki video da bekler. */
  takildi?: number;
  /** Koç açıkladı, testi yeniden verilecek. */
  testAcildi?: boolean;
  /** YouTube'dan silinmiş ya da gizlenmiş. */
  acilmiyor?: boolean;
}

export type KaymaNedeni = 'Koç yanıtı beklendi' | 'Program yenilendi' | 'Okul yoğundu';

export interface Kamp {
  id: string;
  ogrenciId: string;
  ad: string;
  ders: string;
  videolar: KampVideosu[];
  /** Haftada kaç video. */
  tempo: number;
  /** 1, 1.25 ya da 1.5 */
  hiz: number;
  /** İlk haftanın pazartesisi. */
  basla: string;
  /** Kurulduğu gün hesaplanan bitiş. Hiç silinmez. */
  ilk: string;
  enGec: string;
  neden: KaymaNedeni;
  /** Nedenin yazıldığı bitiş tarihi. Neden yalnız tarih daha ileri giderse değişir. */
  nedenBitis?: string;
  /** Daha hiçbir programa girmedi, öğrenci görmüyor. */
  yeni?: boolean;
  durdu?: boolean;
  bitti?: string;
  /** Takıldığı yerin sorulduğu gün. */
  soruldu?: string;
}

export interface KampOgrencisi {
  id: string;
  ad: string;
  sinif: string;
  dershaneli: boolean;
  /** Pazartesiden pazara günlük en çok görev, dinlenme günü 0. */
  sinir: number[];
  verilen: number;
  yapilan: number;
  /** Dershanesizde bitirdiği konular. */
  bitirdi: string[];
  /** Dershanelide yalnız eksik konular seçili gelir. */
  eksik?: string[];
  /** Programı gönderilmemiş ilk hafta. */
  ilkHafta: string;
}

/** Panelden değişen sayılar. */
export interface KampAyari {
  sinavAdi: string;
  sinav: string;
  tatiller: string[];
  /** Not alma payı. Bir video, süresinin bu katı kadar iştir. */
  pay: number;
  /** Bundan uzun video iki parçaya bölünür. */
  enUzun: number;
  /** Haftada kampa verilmeyen görev sayısı. */
  kampDisi: number;
  enAzGorev: number;
  /** Sınavdan önce tekrara kalması istenen gün. */
  tekrarGunu: number;
  oneriTempo: number;
}

export interface VideoListesi {
  ad: string;
  kanal: string;
  ders: string;
  videolar: KampVideosu[];
  /** Site konusunu bulamadı, koç karar verir. */
  konusuz: { id: string; ad: string; dk: number }[];
}

export interface KampVerisi {
  /** Alındığı an (ISO). */
  alindi: string;
  tarih: string;
  ayar: KampAyari;
  ogrenciler: KampOgrencisi[];
  /** Kurulma sırasıyla: önce kurulan önce yer alır. */
  kamplar: Kamp[];
  kayitli: { id: string; ad: string; kanal: string; sayi: number }[];
}

export type YeniKamp = Pick<Kamp, 'ogrenciId' | 'ad' | 'ders' | 'videolar' | 'tempo' | 'hiz'>;

export interface SinavDersi {
  ad: string;
  soru: number;
  bolum: 'sozel' | 'sayisal';
}

export interface SinavSonucu {
  id: string;
  yayin: string;
  /** YYYY-AA-GG */
  tarih: string;
  kapsam: 'tam' | 'sozel' | 'sayisal' | 'tek';
  /** Ders başına yanlış ve boş. Çözülmeyen ders yazılmaz. */
  dersler: Record<string, [yanlis: number, bos: number]>;
  /** Veliye açıldıktan sonra yapılan düzeltmeler. */
  izler?: { tarih: string; metin: string }[];
  /** Açıldıktan sonra silindiği gün. */
  silindi?: string;
}

export interface SinavBilgisi {
  dersler: SinavDersi[];
  /** Kaç yanlış 1 doğruyu götürür. */
  goturme: number;
  /** Bundan küçük net farkı belirgin sayılmaz. Panelden değişir. */
  esik: number;
  sinavlar: SinavSonucu[];
}

/** Haftası biten bir görev ne oldu. yarimDevir: yarım, kalanı devredildi. karar: koç henüz karar vermedi. */
export type GorevSonu = 'yapildi' | 'sonucsuz' | 'yarim' | 'yarimDevir' | 'devir' | 'cikarildi' | 'karar' | 'mazeret';

/** Yalnız gün, ders ve görev. İşaret, neden ve hangi görevin yarım kaldığı gönderilmez. */
export interface PlanGunu {
  /** Pazartesi 0. */
  gun: number;
  /** "Dershane: Matematik, Fen", "Resmî tatil" */
  bilgi?: string;
  isler: string[];
}

/** Velinin gördüğü her şey. Öğrenci de aynısını önizler. */
export interface VeliBilgisi {
  tarih: string;
  /** Sunucudan alındığı an (ISO). */
  alindi: string;
  cocuk: { id: string; ad: string; sinif: string };
  koc: string;
  /** Velinin bütün çocukları. */
  cocuklar: { id: string; ad: string }[];
  /** Bugünkü görüşmeler, bütün çocukların. */
  gorusmeler: { cocuk: string; ad: string; saat: string; konu: string }[];
  /** Özetin pazartesi veliye açıldığı saat. */
  ozetSaati: string;
  /** Son açılan özet. Yoksa ilk hafta sürüyor. hafta: pazartesisi. */
  biten?: { hafta: string; sonlar: Partial<Record<GorevSonu, number>>; /** Yalnız önizlemede: velisi daha görmedi. */ acilmadi?: boolean };
  /** plan yoksa başlangıç soruları bitmedi. */
  suren: { hafta: string; neden?: string; plan?: PlanGunu[]; gecGun?: number };
  /** Gelecek haftanın programı gönderildiyse planı. */
  gelecek?: { hafta: string; plan?: PlanGunu[] };
  /** Koçun son açıklaması. metin yalnız bu özete yazdıysa gelir. */
  /** Süren kampların bitiş tarihi. Kaydıysa ilk tarihi ve nedeni. Video dökümü gönderilmez. */
  kamplar: { ad: string; bitis: string; ilk?: string; neden?: string }[];
  aciklama?: { tarih: string; metin?: string };
  aciklamaEnGec: string;
  /** Yalnız veliye açılmış denemeler. Bekleyen deneme velinin cihazına hiç gönderilmez. */
  sinav: SinavBilgisi;
  konular?: { tarih: string; adlar: string[] };
  /** Yalnız öğrenciye gider. acilis: ISO. */
  bekleyen?: { sinav: SinavSonucu; acilis: string };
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

  /** Veli yalnız kendi çocuğunu, öğrenci yalnız kendini görür. cocuk boşsa ilki. */
  veliOku(hesap: Hesap, cocuk?: string): Promise<VeliBilgisi>;
  /** Öğrenci bekleyen denemesini velisine hemen açar. Geri alınamaz. */
  denemePaylas(hesap: Hesap, sinavId: string): Promise<VeliBilgisi>;

  baslangicOku(hesap: Hesap): Promise<BaslangicBilgisi>;
  /** taslak: yalnız saklar. gonder: koça gider. kocla: koça "birlikte dolduralım" işi düşer. */
  baslangicYaz(hesap: Hesap, yanit: BaslangicYaniti, is: 'taslak' | 'gonder' | 'kocla'): Promise<BaslangicBilgisi>;
  /** Koçun kararı. Yanıtlar veliye hiçbir yoldan dönmez. */
  baslangicKarar(hesap: Hesap, ogrenciId: string, karar: BaslangicKarari): Promise<ProgramBilgisi>;

  programListesi(hesap: Hesap): Promise<ProgramListesi>;
  programOku(hesap: Hesap, ogrenciId: string): Promise<ProgramBilgisi>;
  /** Taslağı saklar. Gönderilmiş programda değişiklik öğrenciye hemen geçer. */
  programKaydet(hesap: Hesap, ogrenciId: string, hafta: string, taslak: ProgramTaslagi): Promise<void>;
  /** Sunucu sınırları ve karar bekleyen işi yeniden denetler. */
  programGonder(hesap: Hesap, ogrenciId: string, hafta: string, taslak: ProgramTaslagi): Promise<ProgramBilgisi>;
  programGeriCek(hesap: Hesap, ogrenciId: string, hafta: string): Promise<ProgramBilgisi>;

  kampVerisi(hesap: Hesap): Promise<KampVerisi>;
  /** Bağlantıdaki ya da kayıtlı kamptaki videolar, konularına bağlanmış. null: liste gizli ya da silinmiş. */
  videolariGetir(hesap: Hesap, nereden: { baglanti: string } | { kayitli: string }): Promise<VideoListesi | null>;
  /** İlk ve en geç tarihi sunucu yeniden hesaplar. */
  kampKur(hesap: Hesap, kamp: YeniKamp): Promise<{ id: string; veri: KampVerisi }>;
  /** Yalnız kurma geri alınırken. */
  kampSil(hesap: Hesap, id: string): Promise<KampVerisi>;
  /** mesaj: takıldığı yer sorulurken öğrenciye gider. */
  kampYaz(hesap: Hesap, kamp: Kamp, mesaj?: string): Promise<KampVerisi>;

  /** Parmak izi veya telefon şifresiyle, ekran başındakinin koç olduğunu doğrular. */
  yenidenDogrula(hesap: Hesap): Promise<boolean>;
  /** Sunucu yeni doğrulama arar ve kimin baktığını kaydeder. Yanıtlar cihaza yazılmaz. */
  yoklamaOku(hesap: Hesap): Promise<YoklamaYaniti[]>;
}
