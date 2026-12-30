// Ekranların sunucuyla konuştuğu tek kapı.
// Bugün arkasında uydurma veri var (deneme.ts). Gerçek giriş ve veritabanı
// bağlanırken bu arayüzü uygulayan yeni bir dosya yazılır, ekranlar değişmez.
// Deneme sınırı, hesap türü ve "kim neyi görür" kuralı sunucuda denetlenmelidir.

import type { AcikPaket, BilgiFormu, OgretmenSayfasi, OgretmenYaniti, YonetimIsi, YonetimVerisi, YonetimYaniti } from '../yonetim/tipler';

export type Rol = 'ogrenci' | 'veli' | 'koc' | 'yonetici';

/** 'ben': 30 gün hatırlanır. 'ortak': 30 dakika boşta kalınca kapanır. */
export type Cihaz = 'ben' | 'ortak';

export interface Hesap {
  kullaniciAdi: string;
  rol: Rol;
  /** Oturum açılırkenki şifre sürümü. Şifre değişince eski oturumlar kapanır. */
  surum?: number;
}

export interface Bekleme {
  /** Beklemenin biteceği an (ms). */
  bitis: number;
  dakika: number;
}

export type GirisSonucu =
  | { tur: 'tamam'; hesap: Hesap }
  /** kur: ilk giriş, doğrulama uygulaması daha kurulmadı. */
  | { tur: 'kod'; islem: string; kur?: KodKurulumu }
  /** Eski şifresini yazdı. Yalnız onu bilene söylenir. */
  | { tur: 'eski'; an: string; islem: string }
  | { tur: 'uymadi' }
  | { tur: 'bekle'; bekleme: Bekleme };

/** Doğrulama uygulamasına eklenecek anahtar. Yalnız ilk girişte, bir kez gelir. */
export interface KodKurulumu {
  resim: string;
  anahtar: string;
  adres: string;
}

export type KodSonucu = Exclude<GirisSonucu, { tur: 'kod' | 'eski' }>;

/** kod: yedek kod. cihaz: açık kalan telefonu. baglanti: koçun ya da kurumun gönderdiği. */
export type YenilemeYolu = 'kod' | 'cihaz' | 'baglanti';

/** Velinin kendi hesabı. kisitli: şifresi yedek kodsuz yenilendi, kurum daha aramadı. */
export interface VeliHesabi {
  hitap: string;
  kisitli?: boolean;
  /** Kurum arayınca okuyacağı sayı. */
  sayi?: string;
  /** "Ben değiştirmedim" dedi, kurum arayacak. */
  bildirdi?: boolean;
  /** Girişten istenen şifre yenileme, yanıt bekliyor. */
  istek?: string;
  yedek?: boolean;
  /** Kısıt kalktı, veli daha görmedi. */
  acildi?: boolean;
}

export interface VeliIzni {
  id: string;
  ad: string;
  hesap: boolean;
  /** İzin yeniden verildi ama hesabı daha kurum açmadı ya da izin yok. */
  kapali: boolean;
  yoklama: boolean;
  /** Yoklama izninin metni yayında. */
  yoklamaHazir: boolean;
}

/** 18 yaşını doldurmuş öğrencinin kendi verdiği izinler. */
export interface KendiIzinleri {
  id: string;
  yoklama: boolean;
  yoklamaHazir: boolean;
  /** gorur: özetini ve denemelerini görebilir. */
  veliler: { id: string; ad: string; gorur: boolean }[];
}
/** Hangi hatırlatmalar gelsin. Öğrencide ozet, velide gorev kullanılmaz. */
export interface HatirlatmaAyari {
  gorev: boolean;
  /** Görevler bu saatte hatırlatılır: 15 - 20. */
  saat: number;
  gorusme: boolean;
  mesaj: boolean;
  ozet: boolean;
}
/** Tarayıcının bu telefon için verdiği adres ve şifreleme anahtarı. */
export interface BildirimCihazi { adres: string; p256dh: string; auth: string }

export type KendiIzinIsi = { tur: 'yoklama'; ver: boolean } | { tur: 'veli'; veli: string; ver: boolean };

/** cikis: şifre başka yerden değişti, bu oturum kapanır. */
export type VeliHesapSonucu = { tur: 'tamam'; hesap: VeliHesabi } | { tur: 'cikis'; an: string; yol: YenilemeYolu; islem: string };

/** koc: koçun ya da yöneticinin şifresi. Girişi ikinci adımla yapılır. */
export type DavetTuru = 'ogrenci' | 'veli' | 'yenileme' | 'veliYenileme' | 'koc';

/** Bağlantıyı açan kişi doğrulanana dek ad veya kullanıcı adı dönmez. */
export type DavetDurumu =
  | { durum: 'gecerli'; tur: DavetTuru }
  | { durum: 'dolmus' | 'kullanilmis' | 'kapali'; tur: DavetTuru };

export type DogrulamaSonucu =
  | { tur: 'uymadi'; kalan: number }
  | { tur: 'kapandi' }
  /** Bağlantı geldi ama kurum kodu daha vermedi. Deneme hakkı harcanmaz. */
  | { tur: 'kodBekliyor' }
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
  /** Kitaptaki hangi test. İşaretlenince kitaba da işlenir. */
  test?: { konu: string; no: number };
  /** Videonun YouTube adresi. Deneme sürümünde yoktur. */
  baglanti?: string;
  /** Bu dersten kitabı yok, bir kez sorulur. */
  kitapSor?: boolean;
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
  gorevler: Gorev[];
}

export type KocIzni = 'bugun' | 'hafta';

export interface BugunVerisi {
  /** YYYY-AA-GG, İstanbul saatiyle. */
  tarih: string;
  gorusme?: { saat: string; goruntulu: boolean };
  /** Görüşme ekranında bakması gereken bir şey var. */
  randevuHaberi?: 'davet' | 'veli' | 'iptal' | 'olmadi';
  /** ilkHafta: ilk programı daha gelmedi. */
  durum: 'hazir' | 'dinlenme' | 'programYok' | 'onayBekliyor' | 'ilkHafta';
  program?: Program;
  /** Haftalık yoklama kartı. Yanıtlar burada gelmez, yoklamaYanitim ile istenir. kapanis: kartın kalkacağı gün. */
  yoklama?: { durum: 'acik' | 'gonderildi' | 'okundu'; kapanis: string };
  kocIzinli?: KocIzni;
  /** Pazartesi: haftalık özet öğrenciye açıldı, velisi bu saatte görecek. */
  ozetHazir?: string;
  /** Denemelerim'de bekleyen iş. okundu: karnesi kontrol bekliyor. geldi: karnesini koçu yükledi. istendi: koçu yüklemesini istedi. */
  deneme?: 'okundu' | 'geldi' | 'istendi' | 'konular';
  /** 18 yaşını doldurdu, izinlerini kendisi verir. */
  kendiIzni?: true;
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
  /** "Yarın bak" bir kez kullanıldı, yeniden sorulmaz. */
  ertelendi?: boolean;
  is:
    /** yazisma: istek mesaj kutusundan geldiyse. */
    | { tur: 'ara'; telefon: string; yazisma?: string }
    /** Mesajlar sayfasında yapılır. yazisma: açılacak yazışma. */
    | { tur: 'yanit'; yazisma: string }
    | { tur: 'soru'; dugme: string; hazir: string; test?: string }
    | { tur: 'plan'; baslik: string; bilgi: string; secenekler: Secenek[]; yerine?: Secenek[]; konusunca?: string }
    | { tur: 'incele'; secenekler: Secenek[] }
    | { tur: 'onay'; yazilanAd: string; acilis: string }
    /** Program sayfasında yapılır. */
    | { tur: 'ilkHafta' }
    /** Dershane ya da çalışılamayan günler. Her düğme bir karar. */
    | { tur: 'hafta'; baslik: string; bilgi: string; kararlar: Secenek[] }
    /** Denemeler sayfasında yapılır. */
    | { tur: 'karne' }
    /** Kamplar sayfasında yapılır. */
    | { tur: 'kamp'; kamp: string }
    /** Veli ya da öğrenci yeni giriş bağlantısı istedi. yenilendi: başka yolla yeniledi, bağlantı gerekmiyor. */
    | { tur: 'baglanti'; hesapId: string; ogrenci?: true; hitap: string; saat: string; yenilendi?: string; gecmis: string[] };
}

export interface Secenek {
  ad: string;
  alt: string;
  /** Seçilince listede yazacak sonuç. */
  sonuc: string;
  /** Sunucunun kararı tanıdığı ad: görüşme konacak boş yer, görevin yeni günü. */
  kod?: string;
  /** degistir: yerine görev seçtirir. konus: önce mesaj gider, iş açık kalır. */
  ozel?: 'degistir' | 'konus';
  /** konus için hazır mesaj. */
  hazir?: string;
}

/** Koçun bir satırda verdiği karar. */
export type KocIsareti =
  | { is: 'mesaj'; mesaj: string }
  | { is: 'secim'; secim: string; sonuc: string; kod?: string }
  | { is: 'ulasilamadi'; saat: string }
  /** Öğrenciye ulaşılamadı, bir yetişkin haberdar. İş görüşünce kapanır. */
  | { is: 'haberVerildi'; kime: string }
  | { is: 'not'; notlar: string[] }
  | { is: 'gorustu' | 'konusuldu' | 'yarin' | 'testAc' | 'onayla' | 'reddet' | 'okundu' | 'gorusecek' };

export interface KocVerisi {
  tarih: string;
  /** Listenin alındığı saat. */
  saat: string;
  /** Sunucu sıralar: güvenlik, bugün dolan söz, uzun bekleyen, öğrenciyi durduran iş, sessizlik. */
  satirlar: KocSatiri[];
  gorusmeler: { id: string; saat: string; ad: string; sinif: string; alt: string; dugme: 'not' | 'katil' }[];
  /** Yalnız kimin yanıtladığı. Yanıtlar yoklamaOku ile, doğrulamadan sonra gelir. */
  yoklamalar: {
    /** Yanıt değişirse kimlik de değişir, böylece yeniden okunmamış olur. */
    id: string;
    ogrenciId: string;
    ad: string;
    sinif: string;
    telefon: string;
    /** "bugün 08.40" */
    gelis: string;
    /** Bugünkü görüşmesinin saati. */
    gorusme?: string;
  }[];
  izin?: KocIzni;
  /** Koç yokken haber gidecek kişi, ayarlardan girilir. Yoksa haber gitmez. */
  sorumlu?: string;
  toplu: { n: number; ad: string }[];
  topluEnEski: string;
  /** "Uzun süredir konuşmadıkların"da bugün gösterilmeyenler. */
  uzunKalan: number;
  /** Mesajlar alınamadı, liste eksik olabilir. */
  mesajlarEksik: boolean;
  ayar: { enCokOgrenci: number };
  isaretler: Record<string, KocIsareti>;
}

/** Son 7 günde öğrencinin işaretlemediği görev ya da sonucunu yazmadığı test. */
export interface TopluGorevi {
  id: string;
  gun: string;
  ders?: string;
  konu: string;
  soru?: number;
  eksik: 'isaret' | 'sonuc';
}
export interface TopluOgrencisi {
  id: string;
  ad: string;
  sinif: string;
  /** Koçun buradan en son sorduğu gün. */
  soruldu?: string;
  isler: TopluGorevi[];
}
export interface TopluVerisi {
  tarih: string;
  tatiller: string[];
  ogrenciler: TopluOgrencisi[];
  /** Açıklama süresinin son haftasına girenler. bekleyenDeneme: veliye daha açılmamış denemesi var. */
  aciklamalar: { ogrenciId: string; ad: string; sinif: string; enGec: string; bekleyenDeneme: boolean }[];
  kitaplar: { ogrenciId: string; ad: string; sinif: string; sayi: number }[];
  kamplar: { id: string; ad: string; sinif: string; kamp: string; kayma: number }[];
}
export type TopluIsi =
  | { tur: 'sor'; mesajlar: { id: string; ogrenciId: string; yazi: string }[] }
  | { tur: 'isaret'; id: string; durum: 'yapildi' | 'yapilmadi'; yanlis?: number; bos?: number }
  | { tur: 'geriAl'; id: string; eksik: TopluGorevi['eksik'] }
  | { tur: 'aciklama'; id: string; ogrenciId: string; yazi: string }
  | { tur: 'aciklamaSil'; id: string };

/** Her soru için geçen haftanın ve bu haftanın yanıtı, 1-10. null: yanıt yok. */
export interface YoklamaYaniti {
  id: string;
  yanitlar: { ad: string; once: number | null; simdi: number | null }[];
}

export interface GunSiniri {
  ders: number;
  okul: number;
  haftasonu: number;
}
/** O hafta hiç dershane yoksa dershanesiz sütunu geçerlidir. Panelden değişir. */
export interface GunSinirlari {
  dershaneli: GunSiniri;
  dershanesiz: GunSiniri;
}

/** Öğrencinin bir günü. Öğrenci de koç da aynı kaydı değiştirir, son yazan geçerlidir. */
export type GunHali = 'calisir' | 'dershane' | 'az' | 'calisamaz' | 'dinlenme';

/** Bir haftanın günleri ve gönderildiyse görevleri. */
export interface OgrenciHaftasi {
  /** Pazartesisi. */
  hafta: string;
  /** Pazartesi 0. */
  gunler: GunHali[];
  /** Koçun son değiştirdiği günler. */
  kocunGunleri: number[];
  tatiller: number[];
  /** Bundan öncesi değişmez. Bugün de değişmez, yalnız ilk programdan önce değişir. */
  ilkGun: number;
  /** Öğrenci bu hafta için ne dedi. Yoksa önceki haftanın günleri geçerlidir. */
  yanit?: 'boyle' | 'ayni' | 'bilmiyor';
  /** Site dinlenmeyi asil günden yer gününe taşıdı. */
  tasinan?: { asil: number; yer: number };
  /** Program gönderildiyse. */
  gorevler?: ProgramGorevi[];
  /** Gün değişince haftada yeri kalmayan görevler. Yapılmadı sayılmaz, yer açılınca döner. */
  sigmayan: ProgramGorevi[];
  /** Başlanan görevler yerinde kalır. */
  baslayan: string[];
  /** Son değişiklikten önceki hâl. */
  once?: Pick<OgrenciHaftasi, 'gunler' | 'kocunGunleri' | 'tasinan' | 'gorevler' | 'sigmayan'>;
}

export interface HaftamBilgisi {
  tarih: string;
  /** "8. sınıf, 2027 LGS" */
  sinif: string;
  /** Sınıfım yanlış dedi. */
  sinifYanlis: boolean;
  /** İlk programı daha gelmedi. */
  ilkKez: boolean;
  /** Koç dershanenin ders programını girdi. */
  dersProgrami: boolean;
  sinir: GunSinirlari;
  /** Yalnız YKS: bir görev yaklaşık kaç dakika. */
  gorevDakika?: number;
  /** Süren hafta. İlk programı gelmeyende programı yazılacak hafta. */
  bu: OgrenciHaftasi;
  gelecek: OgrenciHaftasi;
  /** Bugün'de "Gelecek haftan aynı mı?" sorulur. */
  kart: boolean;
  /** "Kitabım yok" dediği dersler. */
  kitapYok: string[];
}

export type HaftaIsi =
  /** Bütün haftayı onaylar. */
  | { tur: 'yanit'; hafta: string; yanit: NonNullable<OgrenciHaftasi['yanit']>; gunler: GunHali[]; tasinan?: OgrenciHaftasi['tasinan'] }
  /** Hafta içinde tek gün. Sığmayan görev taşınır. */
  | { tur: 'gun'; hafta: string; gun: number; hal: GunHali }
  | { tur: 'geriAl'; hafta: string }
  | { tur: 'sinifYanlis' }
  | { tur: 'kitapYok'; ders: string };

/** Koçun ilk yanıt için kararı. okundu: öneri hazırlanır. */
export type IlkHaftaKarari = 'sinifKalsin' | 'okundu';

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
  /** Videonun not almayla süresi. Yazılmazsa ayardaki süre sayılır. */
  dk?: number;
  /** Önce bitmesi gereken görev: videonun testi videodan önce gelmez. */
  once?: string;
  /** Dersi programda olmayan dershane günü: o gün işlenen dersin notu. */
  genel?: boolean;
  /** Geçen haftadan yarım kalan iş. */
  kalan?: boolean;
  /** Koç elle koydu ya da değiştirdi, öneri yenilenince kalır. */
  elle?: boolean;
}

export interface ProgramTaslagi {
  gorevler: ProgramGorevi[];
  /** Öğrencinin haftasıyla aynı kayıt. */
  gunler: GunHali[];
  /** Gün değişince haftaya sığmayan görevler. */
  sigmayan?: ProgramGorevi[];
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
  /** Kitaptaki son test. Bundan ötesi önerilmez. */
  sonTest?: number;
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
  /** gunlerYok: öğrenci ilk haftasının günlerini daha göndermedi. */
  durum: 'hazir' | 'gunlerYok';
  tatiller: number[];
  dersler: Record<number, string[]>;
  /** Günlük en çok görev. Panelden değişir, koç da aşamaz. */
  sinir: GunSinirlari;
  /** Öğrencinin bu haftası. */
  gunler: GunHali[];
  /** İlk programı bekliyor. Koç günlere bakmadan öneri açılmaz. */
  ilkHafta?: { sinif: string; sinifYanlis: boolean; bekliyor: boolean };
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
  /** Gönderilmiş programda duruyor, günü daha gelmedi. Yeniden önerilmez. */
  programda?: boolean;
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
  /** Yazılmazsa ayardaki sınav. */
  sinav?: { ad: string; gun: string };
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
  /** Hiçbir videonun konusu anlaşılmadıysa boş, koçun seçtiği konudan bulunur. */
  ders: string;
  videolar: KampVideosu[];
  /** Koçun seçebileceği konular. Yazılmazsa listedekiler. */
  konular?: { ders: string; ad: string }[];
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
  /** Karnenin yüklendiği gün. */
  yukleme?: string;
  /** Öğrenci karneye itiraz etti, koç bakıyor. Sayılar gönderilmez. */
  kontrolde?: boolean;
}

export interface SinavBilgisi {
  dersler: SinavDersi[];
  /** Kaç yanlış 1 doğruyu götürür. */
  goturme: number;
  /** Bundan küçük net farkı belirgin sayılmaz. Panelden değişir. */
  esik: number;
  sinavlar: SinavSonucu[];
}

/** Öğrenci ekranındaki ders: konular işlenme sırasıyla. */
export interface KonuluDers extends SinavDersi {
  katsayi: number;
  konular: string[];
}

/** Karnedeki kazanım cümlesi ve o cümlede kaçan sorular. */
export interface KarneKazanimi {
  ders: string;
  cumle: string;
  yanlis: number;
  bos: number;
  /** Bağlandığı konu. Yoksa koç bağlayacak. */
  konu?: string;
}

/** Öğrencinin kendi denemesi. Veliye bu hâliyle hiç gönderilmez. */
export interface Sinav extends SinavSonucu {
  ad: string;
  /** Yanlış ya da boş bıraktığı konular. */
  isaret: string[];
  /** "Konusunu bilmiyorum" denen dersler, koç bakar. */
  bilinmeyen: string[];
  /** Programa girecek en çok 3 konu. Yoksa seçim bekliyor. */
  secili?: string[];
  /** Seçerken önerilenler: elle seçilen konu bundan ayırt edilir. */
  oneri?: string[];
  /** İlk kayıt anı (ISO). Veliye açılma bundan sayılır, düzeltme değiştirmez. */
  kayit: string;
  /** Öğrenci beklemeden paylaştı. */
  paylasildi?: boolean;
  silinmeAni?: string;
  kazanimlar?: KarneKazanimi[];
  /** Karneyi koç yükledi. */
  koctan?: boolean;
  /** Koçun yüklediği karneye öğrenci daha bakmadı. */
  gelen?: boolean;
  /** Koç bakana dek nete, eğilime ve programa girmez, veliye açılmaz. */
  itiraz?: { neden: 'benimDegil' | 'sayi'; ders?: string; an: string };
  /** İtirazda geçen süre (ms), velinin saatinden düşülür. */
  bekledi?: number;
  /** Sayı karnedeki netle tutmadı, öğrenci "Karnede böyle yazıyor" dedi. Koç bakar. */
  boyle?: boolean;
}

/** Karneden okunan sayılar. Okunamayan sayı tahmin edilmez, yazılmaz. */
export interface OkunanSayilar {
  dogru?: number;
  yanlis?: number;
  bos?: number;
  net?: number;
}

/** TC kimlik no ve sıralama okunsa da buraya hiç alınmaz. */
export interface OkunanKarne {
  yayin: string;
  ad: string;
  tarih: string;
  dersler: Record<string, OkunanSayilar>;
  toplam?: number;
  kazanimlar: KarneKazanimi[];
}

export type KarneOkuma =
  | { durum: 'okunuyor' | 'okunamadi' | 'karneDegil' | 'taninmadi' | 'baskasi' }
  | { durum: 'okundu'; karne: OkunanKarne };

/** YKS'nin iki oturumu ayrı denemedir: dersleri, neti ve eğilimi karışmaz. */
export type SinavTuru = 'TYT' | 'AYT';
export type Alan = 'sayisal' | 'esit_agirlik' | 'sozel';

export interface DenemelerBilgisi {
  /** Yalnız YKS'de. */
  tur?: SinavTuru;
  /** AYT'nin dersleri alana göre gelir. AYT'de yoksa önce seçilir. */
  alan?: Alan;
  /** Öbür sınavda bakılmayı bekleyen karne var. */
  otekiKarne?: boolean;
  tarih: string;
  dersler: KonuluDers[];
  goturme: number;
  esik: number;
  /** Veli yeni denemeyi kaç saat sonra görür. */
  veliBekleme: number;
  /** İşlenmesi bitmiş konular. */
  biten: string[];
  sinavlar: Sinav[];
  okuma?: KarneOkuma;
  /** Karne yükleme ayarı kapalı, yalnız elle girilir. */
  karneKapali?: boolean;
}

/** Öğrencinin denemelerindeki tek iş. İki kez gönderilirse sonuç değişmez. an: ISO. */
export type SinavIsi =
  /** karne: aynı yayın ve tarihteki kayıtla birleşir. */
  | { tur: 'kaydet'; an: string; karne?: boolean; sinav: Pick<Sinav, 'id' | 'yayin' | 'ad' | 'tarih' | 'kapsam' | 'dersler' | 'kazanimlar' | 'boyle'> }
  | { tur: 'konular'; id: string; isaret: string[]; bilinmeyen: string[]; oneri?: string[]; secili?: string[] }
  | { tur: 'islendi'; konu: string }
  | { tur: 'bakti'; id: string }
  | { tur: 'itiraz'; id: string; an: string; neden: 'benimDegil' | 'sayi'; ders?: string }
  | { tur: 'itirazGeri'; id: string; an: string }
  /** paylas geri alınamaz. Silinen 30 gün geri alınır, koç görür. */
  | { tur: 'paylas' | 'sil' | 'geriAl'; id: string; an: string };

export interface KarneKisisi {
  id: string;
  ad: string;
  sinif: string;
}

/** Toplu dosyadaki tek karne. */
export interface KarneSayfasi {
  id: string;
  /** Karnede yazan ad ve varsa sınıf. */
  yazan: string;
  okunan: OkunanKarne;
  /** Eşleşen öğrenci. Yoksa koç seçer. */
  kisi?: string;
  adaylar: string[];
  /** Neden kendiliğinden eşleşmedi. */
  neden?: string;
  /** Koçun yazdığı sayılar. */
  yazilan?: Sinav['dersler'];
  boyle?: boolean;
  /** Bu denemenin sayıları farklı başka bir karnesi kayıtlı. */
  ikiKarne?: boolean;
  /** Bekleyen bir karneydi, koç karar verdi. */
  cozuldu?: boolean;
  istendi?: boolean;
  ayrildi?: boolean;
}

export interface KarneDosyasi {
  yuklendi: string;
  sayfalar: KarneSayfasi[];
  /** Her Kaydet'in karneleri. Yalnız sonuncusu topluca geri alınır. */
  kayitlar: { an: string; sayfalar: string[] }[];
}

/** Öğrencinin denemesinden koça düşen iş. itiraz karar ister, diğerleri bilgidir. */
export interface DenemeNotu {
  id: string;
  ogrenci: string;
  ad: string;
  metin: string;
  /** sablon: öğrenci ekrandaki dosyadan başka bir sınava giriyorsa. */
  itiraz?: { sinav: Sinav; sablon?: Pick<DenemelerBilgisi, 'dersler' | 'goturme'> };
}

export interface KocKarneVerisi {
  alindi: string;
  tarih: string;
  dersler: KonuluDers[];
  goturme: number;
  veliBekleme: number;
  /** Kaydedilmeyen karneler en geç kaç günde silinir. */
  dosyaGun: number;
  ogrenciler: KarneKisisi[];
  okuma?: { toplam: number; okunan: number };
  /** Dosyada deneme sonucu bulunamadı. */
  okunamadi?: boolean;
  dosya?: KarneDosyasi;
  /** Karne yükleme ayarı kapalı. */
  kapali?: boolean;
  /** Koçun bağladığı kazanımlar. null: konuya bağlanmasın. */
  baglar: Record<string, string | null>;
  notlar: DenemeNotu[];
}

export type KocKarneIsi =
  | { tur: 'kisi'; sayfa: string; kisi: string }
  /** boyle: tutmasa da karnede böyle yazıyor. */
  | { tur: 'sayi'; sayfa: string; dersler: Sinav['dersler']; boyle?: boolean }
  /** ayir: kararı geri alır ya da hazır karneyi kenara koyar. Kaydedildiyse öğrenciden kalkar. */
  /** yerine: denemenin kayıtlı karnesi değil, bu geçsin. */
  | { tur: 'iste' | 'ayir' | 'geriKoy' | 'yerine'; sayfa: string }
  /** Karnelerde yazmayan bilgi. Kaydedilmemişlerin hepsine yazılır. */
  | { tur: 'bilgi'; yayin: string; ad: string; tarih: string }
  | { tur: 'kazanim'; anahtar: string; konu: string | null }
  | { tur: 'kaydet' | 'sonKaydiGeri' | 'kapat' }
  | { tur: 'itiraz'; ogrenci: string; sinav: string; karar: 'dogru' | 'duzelt' | 'kaldir'; dersler?: Sinav['dersler'] }
  | { tur: 'not'; id: string };

/** Haftası biten bir görev ne oldu. yarimDevir: yarım, kalanı devredildi. karar: koç henüz karar vermedi. */
export type GorevSonu = 'yapildi' | 'sonucsuz' | 'yarim' | 'yarimDevir' | 'devir' | 'cikarildi' | 'karar' | 'mazeret';

/** Haftanın planı ders ders. Gün yazılmaz: boş gün öğrencinin "Çalışamam"ını ele verir. İşaret, neden ve yarım iş gönderilmez. */
export interface PlanDersi {
  ders: string;
  isler: string[];
}

/** Velinin gördüğü her şey. Öğrenci de aynısını önizler. */
export interface VeliBilgisi {
  tarih: string;
  kocIzinli?: KocIzni;
  /** Sunucudan alındığı an (ISO). */
  alindi: string;
  cocuk: { id: string; ad: string; sinif: string };
  koc: string;
  /** Velinin bütün çocukları. */
  cocuklar: { id: string; ad: string }[];
  /** Bugünkü görüşmeler, bütün çocukların. */
  gorusmeler: { cocuk: string; ad: string; saat: string }[];
  /** Özetin pazartesi veliye açıldığı saat. */
  ozetSaati: string;
  /** Son açılan özet. Yoksa ilk hafta sürüyor. hafta: pazartesisi. */
  biten?: { hafta: string; /** Bir önceki haftada planlanan görev sayısı. */ oncekiPlan?: number; sonlar: Partial<Record<GorevSonu, number>>; /** Yalnız önizlemede: velisi daha görmedi. */ acilmadi?: boolean };
  /** plan yoksa ilk program hazırlanıyor. */
  suren: { hafta: string; neden?: string; plan?: PlanDersi[]; gecGun?: number };
  /** Gelecek haftanın programı gönderildiyse planı. */
  gelecek?: { hafta: string; plan?: PlanDersi[] };
  /** Koçun son açıklaması. metin yalnız bu özete yazdıysa gelir. */
  /** Süren kampların bitiş tarihi. Kaydıysa ilk tarihi ve nedeni. Video dökümü gönderilmez. */
  kamplar: { ad: string; bitis: string; ilk?: string; neden?: string }[];
  aciklama?: { tarih: string; metin?: string };
  aciklamaEnGec: string;
  /** Yalnız veliye açılmış denemeler. Bekleyen deneme velinin cihazına hiç gönderilmez. */
  sinav: SinavBilgisi;
  /** Yalnız YKS'de: sinav TYT'dir, bu AYT. Alanını seçmemiş öğrencide yoktur. */
  ayt?: SinavBilgisi;
  konular?: { tarih: string; adlar: string[] };
  /** Yalnız öğrenciye gider. acilis: ISO. */
  bekleyen?: { sinav: SinavSonucu; tur?: SinavTuru; acilis: string };
}

/** once: öğrenci siteden önce çözmüş ya da sonucunu hatırlamıyor, sonuçsuz sayılır. atlandi: aynı konuda sonraki test yapıldı. */
export type TestDurumu = 'bos' | 'once' | 'cozuldu' | 'bekliyor' | 'yarim' | 'atlandi';
export type AtlamaNedeni = 'Konuyu görmedik' | 'Takıldım' | 'Sonra çözeceğim';

/** Boş sayısı yazılmaz, konunun soru sayısından bulunur. */
export interface KitapTesti {
  no: number;
  /** Koçun planında. */
  plan: boolean;
  durum: TestDurumu;
  dogru?: number;
  yanlis?: number;
  tarih?: string;
  /** Yarım testte kalan soru. */
  kalan?: number;
  /** Soru sayısı konunun öbür testlerinden farklıysa. */
  soru?: number;
  neden?: AtlamaNedeni;
  /** Koçun baktığı gün. Bakılan sonucu öğrenci değiştiremez. */
  bakildi?: string;
  /** Programda yoktu, kendi çözdü. */
  kendi?: boolean;
  /** Siteye yazarken sonucunu hatırlamadı. "Önceden çözdüklerim" bunu değiştirmez. */
  beyan?: boolean;
  /** "Bunu çözmedim" dedi, önceden çözülenlere katılmaz. */
  cozmedi?: boolean;
  /** Koç sıraya aldı. */
  sirada?: boolean;
  /** Başka kitap ana olunca plandan çıktı, geri dönünce plana girer. */
  eskiPlan?: boolean;
  /** Koçun sonucu hatırlattığı gün. */
  hatirlatildi?: string;
}

export interface KitapKonusu {
  ad: string;
  soru: number;
  /** Sırası gelmedi. */
  gelmedi?: boolean;
  testler: KitapTesti[];
}

export interface OgrenciKitabi {
  id: string;
  ad: string;
  ders: string;
  /** Yalnız ana kitap plana sayılır. Konu başına tek ana kitap olur. */
  tur: 'ana' | 'yedek' | 'ara' | 'bitti';
  /** Öğrenci ekledi, koç daha bakmadı. */
  yeni?: boolean;
  /** Ana kitap yapılırken bütün testleri plana girdi. */
  oto?: boolean;
  konular: KitapKonusu[];
}

export interface YazilanTest {
  konu: string;
  no: number;
  soru: number;
  dogru: number;
  yanlis: number;
}

/** Kütüphanede olmayan, koçun onaylayacağı kitap. */
export interface OnayKitabi {
  ad: string;
  testler: YazilanTest[];
  /** Koç eklemedi, öğrenciyle konuşacak. */
  konusacak?: boolean;
}

/** Kütüphanedeki kitap. Yalnız test adı, konu ve soru sayısı; sayfa ya da soru tutulmaz. */
export interface RafKitabi {
  id: string;
  ad: string;
  ders: string;
  yayin: string;
  yil: string;
  sinif: string;
  program: '2018' | 'maarif';
  konular: RafKonusu[];
  /** Konusu belli olmayan testler. Ödev verilemez. */
  belirsiz: BelirsizTest[];
}

export interface RafKonusu {
  ad: string;
  sayi: number;
  soru: number;
  /** Testlerin soru sayısı aynı değilse sırayla hepsi. */
  sorular?: number[];
}

export interface BelirsizTest {
  ad: string;
  soru: number;
  secenekler: string[];
}

export interface KitaplarBilgisi {
  tarih: string;
  kitaplar: OgrenciKitabi[];
  onay: OnayKitabi[];
  /** Nerede kaldığını hatırlamadığı konular. Koç görüşmede sorar. */
  sor: string[];
  /** Bugünün programındaki ana kitap testleri. */
  program: { konu: string; no: number }[];
  /** Öğrencinin sınıfına uyan kitaplar. */
  raf: RafKitabi[];
}

export type TestSonucu =
  | { durum: 'cozuldu'; dogru: number; yanlis: number }
  | { durum: 'bekliyor' | 'hatirlamiyor' | 'cozmedi' }
  | { durum: 'neden'; neden: AtlamaNedeni };

/** Öğrencinin kitaplığındaki tek iş. İki kez gönderilirse sonuç değişmez. */
export type KitapIsi =
  | { tur: 'test'; kitap: string; konu: string; no: number; sonuc: TestSonucu; tarih: string }
  | { tur: 'once'; kitap: string; konu: string; n: number }
  | { tur: 'hatirlamiyor'; konu: string }
  | { tur: 'ekle'; ad: string }
  /** eski: düzeltilen kaydın konusu ve numarası. */
  | { tur: 'yaz'; ad: string; test: YazilanTest; eski?: { konu: string; no: number } }
  | { tur: 'yazSil'; ad: string; konu: string; no: number }
  /** Geri alma: konunun testleri önceki hâline döner. Koçun baktığı test değişmez. */
  | { tur: 'geri'; kitap: string; konu: KitapKonusu };

/** Panelden değişen sayılar. */
export interface KitapAyari {
  sinav: string;
  /** Sınavdan önce tekrara kalan hafta. */
  tekrarHafta: number;
  /** Son hız kaç haftadan hesaplanır. */
  kayitHafta: number;
  farkGun: number;
  farkTest: number;
  farkSoru: number;
  farkTestUst: number;
  farkDeneme: number;
  farkDenemeSoru: number;
  farkDenemeAlt: number;
  /** Azaltınca konuda en az kalan test. */
  enAzPlan: number;
  /** Görüşme başına önerilen kontrol. */
  kontrol: number;
  /** Bekleyen sonuç kaç günde koça düşer. */
  bekleme: number;
}

export interface KocKitapOgrencisi {
  id: string;
  ad: string;
  sinif: string;
  dershaneli?: boolean;
  kitaplar: OgrenciKitabi[];
  onay: OnayKitabi[];
  sor: string[];
  /** Son denemede eksik çıkan konular. */
  eksik: string[];
  /** Son denemelerde konudan kaç doğru, kaç soru. */
  denemeler: Record<string, [dogru: number, soru: number][]>;
  /** Kapatılan "testte iyi, denemede zor" uyarıları. Yeni denemede yeniden çıkar. */
  kapananFark: string[];
  /** Sınav günü, ayardakinden farklıysa. */
  sinav?: string;
  /** İlk kayıttan bu yana 4 hafta geçmediyse hız tahmini yazılmaz. */
  ilkKayit: string;
  /** Elindeki kitap eski programa göre. Koç uyan konuları seçer. */
  eskiKitap?: { ad: string; ders: string; yil: string; sinav: string; konular: { ad: string; sayi: number; soru: number; uyum: 'ayni' | 'kismen' | 'kalkti' }[] };
}

export interface KocKitapVerisi {
  /** Alındığı an (ISO). */
  alindi: string;
  tarih: string;
  ayar: KitapAyari;
  ogrenciler: KocKitapOgrencisi[];
  /** Bütün öğrencilerin sayısı. */
  toplam: number;
  raf: RafKitabi[];
  /** Ders başına seçilebilecek konular. Sınıfa ve programa göre değişiyorsa "ders|sınıf|program". */
  konular: Record<string, string[]>;
}

export type YeniRafKitabi = Omit<RafKitabi, 'id'>;

/** Koçun kitaplarda verdiği tek karar. */
export type KocKitapIsi =
  | { tur: 'test'; kisi: string; kitap: string; konu: string; no: number; ne: 'kontrol' | 'kontrolGeri' | 'sirada' | 'cikar' | 'plan' | 'hatirlat' }
  | { tur: 'kitapTuru'; kisi: string; kitap: string; yeni: 'ana' | 'yedek' | 'ara' }
  | { tur: 'yedekKalsin'; kisi: string; kitap: string }
  /** sayilar: "kitap|konu" başına çıkarılacak test. */
  | { tur: 'azalt'; kisi: string; sayilar: Record<string, number> }
  | { tur: 'farkKapat'; kisi: string; konu: string }
  | { tur: 'kaldigi'; kisi: string; konu: string; n: number }
  /** raf: aynı kitap. Yoksa eklenmez, koç öğrenciyle konuşur. */
  | { tur: 'onay'; kisi: string; ad: string; raf?: string }
  | { tur: 'rafaEkle'; kitap: YeniRafKitabi; onay?: { kisi: string; ad: string } }
  | { tur: 'konusuBelli'; raf: string; secilen: { ad: string; konu: string }[] }
  | { tur: 'eskiKitap'; kisi: string; konular: string[] };

/** Excel dosyasından okunan testler. Sayfa ve soru metni alınmaz. */
export interface ExcelOnizleme {
  konular: RafKitabi['konular'];
  belirsiz: BelirsizTest[];
  /** Dosyada birden çok geçen test sayısı. Bir kez alındı. */
  tekrar: number;
  /** Soru sayısı sıra dışı olduğu için alınmayanlar. */
  siraDisi: { ad: string; soru: number }[];
}

// --- Mesajlaşma

/** Dosya seçilince yüklenir, mesaj yalnız kimliğini taşır. */
export interface MesajEki {
  id: string;
  ad: string;
  /** Bayt. */
  boyut: number;
  foto?: boolean;
}

export interface Mesaj {
  id: string;
  /** karsi: öğrenci ya da veli. */
  kim: 'koc' | 'karsi';
  an: number;
  yazi: string;
  ekler?: MesajEki[];
  okundu?: number;
  /** Düzeltilen mesajın ilk hâli. İki taraf da görür. */
  ilk?: string;
  /** Yanlış kişiye gitti. Aslı yalnız kayıtta durur. */
  geri?: boolean;
  /** "Sorum yanıtlanmadı" ile yazıldı: hangi mesajdan sonra. */
  sorum?: string;
  soruldu?: boolean;
  /** Koç "Yanıt gerekmiyor" dedi. */
  kapandi?: boolean;
  /** "Bugün görüşeceğim" yazısı ya da öğrencinin ona yanıtı. Ders sorusunu kapatmaz. */
  gorusme?: boolean;
  /** Koç aradı, ulaşamadı. */
  aradi?: boolean;
  /** Daha sunucuya ulaşmadı. */
  gidiyor?: boolean;
}

/** Koçla bir öğrencinin ya da bir velinin yazışması. */
export interface Yazisma {
  id: string;
  ogrenciId: string;
  /** Öğrencinin adı. Velide hangi çocuk için yazıldığı. */
  ogrenci: string;
  sinif: string;
  /** Velinin adı. Yoksa öğrencinin yazışmasıdır. */
  veli?: string;
  mesajlar: Mesaj[];
  /** "Koçumla konuşmak istiyorum" dediği an. Yalnız "Görüştüm" kapatır. */
  konus?: number;
  /** Koçun "Bugün görüşeceğim" dediği an. */
  gorus?: number;
  gorusYanit?: boolean;
  ulasilamadi?: number;
  /** Bugünkü görüşmenin saati. */
  gorusme?: string;
  /** Yalnız koça gider. */
  telefon?: string;
}

/** Hepsi panelden değişir. Saatler İstanbul saatidir. */
export interface MesajAyari {
  acilis: number;
  kapanis: number;
  /** Konuşma isteği bu saatten önceyse aynı gün aranır, sonraysa ertesi iş günü aramaSaati'ne kadar. */
  aramaSiniri: number;
  aramaSaati: number;
  tatiller: string[];
  duzeltDakika: number;
  vazgecSaniye: number;
  ekMb: number;
  ekSayisi: number;
}

export type DuyuruGrubu = 'hepsi' | 'dershaneli' | 'dershanesiz';

export interface MesajVerisi {
  koc: string;
  /** Koç izinliyse arama sözü verilmez. */
  kocIzinli?: KocIzni;
  ayar: MesajAyari;
  /** Öğrencide tek, velide çocuk başına bir, koçta hepsi. */
  yazismalar: Yazisma[];
  /** Kişiye giden son duyuru. */
  duyuru?: string;
  /** Yalnız koçta: duyuru kaç kişiye gider. */
  alicilar?: Record<'veli' | 'ogrenci', Record<DuyuruGrubu, number>>;
}

/** Yazışmadaki tek iş. Aynı kimlikle iki kez gönderilirse sonuç değişmez. */
export type MesajIsi =
  | { tur: 'gonder'; yazisma: string; id: string; an: number; yazi: string; ekler?: MesajEki[]; sorum?: string; gorusme?: boolean }
  | { tur: 'duzelt'; yazisma: string; id: string; an: number; yazi: string }
  | { tur: 'geriCek'; yazisma: string; id: string }
  | { tur: 'oku' | 'konus' | 'gorustu'; yazisma: string; an: number }
  | { tur: 'ulasilamadi'; yazisma: string; id: string; an: number }
  | { tur: 'gerekmez'; yazisma: string; idler: string[] }
  | { tur: 'duyuru'; id: string; kime: 'veli' | 'ogrenci'; grup: DuyuruGrubu; yazi: string };

// --- Randevu

/** Boş yer. id: "2026-12-29 17.10" */
export interface RandevuYeri {
  id: string;
  tarih: string;
  saat: string;
  /** Koçun koyacağı, öğrenciye açık ya da veliye açık. */
  kime: 'koc' | 'ogrenci' | 'veli';
}

export interface GorusmeNotu {
  karar: string;
  odev: string;
  sonraki: string;
}

export interface Randevu {
  id: string;
  ogrenciId: string;
  ogrenci: string;
  sinif: string;
  /** Hangi tür yeri dolduruyor. Boşalınca aynı türde açılır. */
  kime?: RandevuYeri['kime'];
  /** Dershaneye gitmeyen öğrenci ve veli görüntülü görüşür, dershaneli kurumda. */
  goruntulu: boolean;
  tarih: string;
  saat: string;
  /** Kim koydu. sabit: her hafta aynı saat. */
  tur: 'sabit' | 'ogrenci' | 'koc' | 'veli';
  durum: 'var' | 'davet' | 'iptal' | 'kocIptal' | 'olmadi' | 'reddedildi' | 'dustu';
  /** Veli aldıysa kim katılıyor. */
  veliId?: string;
  katilan?: 'veli' | 'birlikte';
  /** Veliye hiç gönderilmez. */
  konu?: string;
  not?: GorusmeNotu;
  /** Öğrenci bağlanamadı, yedek bağlantıda ya da rahat konuşamıyor. Veliye gönderilmez. */
  yardim?: 'ara' | 'yedek' | 'rahat';
  /** Öğrencinin, velisinin aldığı randevuya yanıtı. */
  veliYanit?: 'tamam' | 'uymuyor' | 'degisti';
  /** Geri alınabilsin diye değişmeden önceki hâl. */
  onceki?: Pick<Randevu, 'tarih' | 'saat' | 'durum' | 'kime'>;
  /** Karşı taraf değişikliği daha görmedi. */
  yeni?: boolean;
  /** Koçun değişikliği karşıya bu anda bildirilir. */
  bildirim?: number;
  davetAn?: number;
  /** Koç telefonla ya da görüntülü görüştü. */
  gorusuldu?: boolean;
  /** Yalnız koça gider. */
  telefon?: string;
  baglanti?: string;
  yedekBaglanti?: string;
}

/** Hepsi panelden değişir, süreler dakikadır. */
export interface RandevuAyari {
  sure: number;
  ara: number;
  /** Katılma düğmesi bu kadar önce açılır, bitişten şu kadar sonra kapanır. */
  onceAc: number;
  sonraKapat: number;
  enGec: string;
  davetSaat: number;
  /** Bu kadar az kala boşalan yer yeniden açılmaz. */
  kapaliDakika: number;
}

export interface RandevuAdayi {
  id: string;
  ad: string;
  sinif: string;
  /** Neden görüşmeli. Yoksa yalnız aramada çıkar. */
  neden?: string;
  konu?: string;
}

export interface RandevuVerisi {
  tarih: string;
  koc: string;
  ayar: RandevuAyari;
  randevular: Randevu[];
  /** Bu kişinin seçebileceği boş yerler. Koçta hepsi. */
  yerler: RandevuYeri[];
  /** "Yer açılınca haber ver" dedi. */
  bekliyor?: boolean;
  cocuklar?: { id: string; ad: string; sinif: string }[];
  /** Yalnız koçta: önündeki iş günleri, dolu yerler, tatil ve davet edebileceği öğrenciler. */
  gunler?: string[];
  dolu?: { tarih: string; saat: string; tur: Randevu['tur'] }[];
  tatil?: string;
  adaylar?: RandevuAdayi[];
  /** Yalnız koçta. Yoksa görüntülü görüşmeye katılınamaz. */
  oda?: GorusmeOdasi;
  /** Yalnız koçta: bütün öğrencileri. */
  sabitler?: SabitGorusme[];
  /** İstenen saat az önce kapıldı, hiçbir şey değişmedi. */
  kapildi?: boolean;
}

export type RandevuIsi =
  | { tur: 'al'; id: string; yer: string; konu?: string; cocuk?: string; katilan?: Randevu['katilan'] }
  | { tur: 'degistir'; id: string; yer: string }
  | { tur: 'iptal' | 'geriAl' | 'gordum' | 'gorusemedik' | 'gorustum'; id: string }
  | { tur: 'yanit'; id: string; yanit: 'uygun' | 'istemiyorum' | 'tamam' | 'uymuyor' }
  | { tur: 'yardim'; id: string; ne: Randevu['yardim'] }
  | { tur: 'bekle' }
  | { tur: 'davet'; id: string; yer: string; ogrenciId: string; konu?: string }
  | { tur: 'yerAc'; tarih: string; saatler: string[]; kime: RandevuYeri['kime'] }
  | { tur: 'tasi'; oneriler: { id: string; yer: string }[] }
  | { tur: 'not'; id: string; not: GorusmeNotu }
  /** Koçun bütün görüntülü görüşmelerinde kullandığı adres. */
  | ({ tur: 'oda' } & GorusmeOdasi)
  /** Kapılırsa o saatte başka öğrenciyle sabit görüşme vardır. */
  | { tur: 'sabit'; ogrenciId: string; gun: number; saat: string; siklik: 1 | 2 }
  | { tur: 'sabitKaldir'; ogrenciId: string };

/** Koçun öğrencisi, varsa sabit görüşmesiyle. gun: 0 pazartesi. siklik: kaç haftada bir. */
export interface SabitGorusme {
  id: string;
  ad: string;
  sinif: string;
  gun?: number;
  saat?: string;
  siklik?: 1 | 2;
}

export interface GorusmeOdasi {
  baglanti: string;
  yedek?: string;
}

/** Sunucuya ulaşılamadı. Yazılanlar silinmeden yeniden denenir. */
/** Kuralın reddettiği iş. Metni kişiye gösterilebilir, yeniden denemek işe yaramaz. */
export class KuralHatasi extends Error {}

export class UlasilamadiHatasi extends Error {
  constructor(readonly neden: 'internet' | 'sunucu') {
    super(neden);
  }
}

export type MetinTuru = 'aydinlatma' | 'aydinlatma_ogrenci' | 'hesap_acma' | 'yoklama';
/** govde: '## ' başlık, '- ' madde, öbür satırlar paragraf. */
export interface Metin { govde: string; gun: string }

/** Kişinin kendisi ya da velisi olduğu öğrenci için bilgi istemesi ya da sildirmesi. son: yanıt için son gün. */
export interface VeriTalebi { id: string; kisi: string; tur: 'indirme' | 'silme'; gun: string; son: string; bitti: string | null }
export interface VeriTaleplerim { kisitli: boolean; kisiler: { id: string; ad: string }[]; talepler: VeriTalebi[] }

export interface Servis {
  girisYap(kullaniciAdi: string, sifre: string): Promise<GirisSonucu>;
  /** Koç ve yönetici hesabında şifreden sonra gelen ikinci adım. */
  kodDogrula(islem: string, kod: string): Promise<KodSonucu>;
  /** Kullanıcı adı kayıtlı olmasa da aynı biçimde tamamlanır. */
  yeniBaglantiIste(kullaniciAdi: string): Promise<void>;
  /** Velinin yedek kodu. Uyarsa şifre sifreYenile ile belirlenir. */
  yedekKodGir(kullaniciAdi: string, kod: string): Promise<{ tur: 'tamam'; islem: string } | { tur: 'uymadi' } | { tur: 'bekle'; bekleme: Bekleme }>;
  /** Yedek kodun işlemi ya da velinin açık kalan oturumu ile. */
  sifreYenile(kimden: { islem: string } | { hesap: Hesap }, sifre: string): Promise<Hesap>;
  /** "Ben değiştirmedim": hesabı kısıtlar, kurum arar. Koça gitmez. */
  sifreBildir(kimden: { islem: string } | { davet: string }): Promise<void>;
  veliHesabi(hesap: Hesap): Promise<VeliHesapSonucu>;
  veliHesapYaz(hesap: Hesap, is: 'aramaIste' | 'istemedim' | 'acildiGordum'): Promise<VeliHesapSonucu>;
  /** Velinin verdiği izinler, çocuk çocuk. */
  veliIzinleri(hesap: Hesap): Promise<VeliIzni[]>;
  /** Hesap izni geri alınınca öğrencinin hesabı hemen kapanır. */
  veliIzniYaz(hesap: Hesap, cocuk: string, tur: 'hesap' | 'yoklama', ver: boolean): Promise<VeliIzni[]>;
  /** null: izinlerini velisi veriyor. */
  kendiIzinleri(hesap: Hesap): Promise<KendiIzinleri | null>;
  kendiIzniYaz(hesap: Hesap, is: KendiIzinIsi): Promise<KendiIzinleri | null>;
  /** Aboneliğin açılacağı açık anahtar. null: sunucuda daha kurulmadı. */
  bildirimAnahtari(hesap: Hesap): Promise<string | null>;
  hatirlatmaOku(hesap: Hesap): Promise<HatirlatmaAyari>;
  hatirlatmaYaz(hesap: Hesap, ayar: HatirlatmaAyari): Promise<HatirlatmaAyari>;
  /** Hatırlatmalar bu telefona da gelsin. Telefon tek hesabındır. */
  hatirlatmaCihazi(hesap: Hesap, cihaz: BildirimCihazi): Promise<void>;
  /** Kod yalnız burada, bir kez döner. Yenisi alınınca eskisi geçersizdir. */
  yedekKodAl(hesap: Hesap, sifre: string): Promise<{ tur: 'tamam'; kod: string } | { tur: 'uymadi' } | { tur: 'bekle'; bekleme: Bekleme }>;
  cikisYap(): Promise<void>;

  /** Yayındaki bilgilendirme ya da onay metni. Giriş istemez. null: daha yayınlanmadı. */
  metinOku(tur: MetinTuru): Promise<Metin | null>;
  veriTaleplerim(hesap: Hesap): Promise<VeriTaleplerim>;
  veriIste(hesap: Hesap, kisi: string, tur: VeriTalebi['tur']): Promise<VeriTaleplerim>;

  davetOku(davet: string): Promise<DavetDurumu>;
  /** Öğrenci ve ilk kez giren veli, kurumun verdiği 6 haneli kodu yazar; koç bu kodu bilmez. Şifresini yenileyen veli kullanıcı adını yazar. */
  davetDogrula(davet: string, yazilan: string): Promise<DogrulamaSonucu>;
  davetKapat(davet: string): Promise<void>;
  /** yoklama: haftalık yoklamaya da izin verdi. Hesap için gerekmez. */
  veliOnayla(davet: string, yoklama: boolean): Promise<void>;
  /** Bağlantı burada kullanılmış sayılır. null: koç hesabı, girişi ikinci adımla yapar. */
  sifreBelirle(davet: string, sifre: string): Promise<Hesap | null>;

  bugunuGetir(hesap: Hesap): Promise<BugunVerisi>;
  /** isaret null ise işaret geri alınır. */
  isaretGonder(hesap: Hesap, tarih: string, gorevId: string, isaret: Isaret | null): Promise<void>;

  kocVerisi(hesap: Hesap): Promise<KocVerisi>;
  kocIsaretGonder(hesap: Hesap, tarih: string, satirId: string, isaret: KocIsareti | null): Promise<void>;
  /** Şifre yenileme bağlantısını üretir, kişinin kayıtlı numarasına yazılmış WhatsApp mesajının adresini verir. */
  baglantiHazirla(hesap: Hesap, kisi: string, ogrenci: boolean): Promise<string>;

  /** Veli yalnız kendi çocuğunu, öğrenci yalnız kendini görür. cocuk boşsa ilki. */
  veliOku(hesap: Hesap, cocuk?: string): Promise<VeliBilgisi>;
  /** Öğrenci bekleyen denemesini velisine hemen açar. Geri alınamaz. */
  denemePaylas(hesap: Hesap, sinavId: string): Promise<VeliBilgisi>;

  /** tur yalnız YKS'de okunur, yazılmazsa TYT'dir. */
  denemeleriOku(hesap: Hesap, tur?: SinavTuru): Promise<DenemelerBilgisi>;
  /** AYT denemesi girildikten sonra değişmez. */
  alanSec(hesap: Hesap, alan: Alan): Promise<DenemelerBilgisi>;
  /** İlk kayıt anını, düzeltme izini ve birleştirmeyi sunucu yeniden hesaplar. */
  denemeYaz(hesap: Hesap, is: SinavIsi, tur?: SinavTuru): Promise<DenemelerBilgisi>;
  /** Dosya cihazda okunur, sunucuya gitmez. Kaydedince, vazgeçince ya da 24 saatte okunanlar silinir. */
  karneYukle(hesap: Hesap, dosya: File, tur?: SinavTuru): Promise<DenemelerBilgisi>;
  karneSil(hesap: Hesap, tur?: SinavTuru): Promise<DenemelerBilgisi>;
  kocKarneleri(hesap: Hesap): Promise<KocKarneVerisi>;
  karneleriYukle(hesap: Hesap, dosyalar: File[]): Promise<KocKarneVerisi>;
  /** Eşleşmeyi ve sayıları sunucu yeniden denetler. */
  kocKarneYaz(hesap: Hesap, is: KocKarneIsi): Promise<KocKarneVerisi>;

  haftamOku(hesap: Hesap): Promise<HaftamBilgisi>;
  haftamYaz(hesap: Hesap, is: HaftaIsi): Promise<HaftamBilgisi>;
  /** Koç ilk haftanın günlerine baktı. */
  ilkHaftaKarari(hesap: Hesap, ogrenciId: string, karar: IlkHaftaKarari): Promise<ProgramBilgisi>;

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

  topluIsler(hesap: Hesap): Promise<TopluVerisi>;
  /** Sorulan mesaj geri alınmaz, öbürleri alınır. */
  topluYaz(hesap: Hesap, is: TopluIsi): Promise<TopluVerisi>;

  kitaplarOku(hesap: Hesap): Promise<KitaplarBilgisi>;
  /** Programdaki test çözülünce o günkü görev de tamamlanır. */
  kitapYaz(hesap: Hesap, is: KitapIsi): Promise<KitaplarBilgisi>;
  kocKitaplari(hesap: Hesap): Promise<KocKitapVerisi>;
  /** geri: kitapGeriAl'a verilir. */
  kocKitapYaz(hesap: Hesap, is: KocKitapIsi): Promise<{ veri: KocKitapVerisi; geri: string }>;
  /** Yalnız son iş geri alınır. */
  kitapGeriAl(hesap: Hesap, geri: string): Promise<KocKitapVerisi>;
  /** null: dosya okunamadı. */
  excelOku(hesap: Hesap, dosya: File, kitap: Pick<RafKitabi, 'ders' | 'sinif' | 'program'>): Promise<ExcelOnizleme | null>;

  /** Öğrenci ve veli yalnız kendi randevusunu ve kendine açık boş yerleri görür. */
  randevulariOku(hesap: Hesap): Promise<RandevuVerisi>;
  /** Sıraya girmez: saat başkasına da açık olduğu için sonucu hemen bilinmelidir. */
  randevuYap(hesap: Hesap, is: RandevuIsi): Promise<RandevuVerisi>;

  /** Öğrenci ve veli yalnız kendi yazışmasını görür. Geri çekilen mesajın metni gönderilmez. */
  mesajlariOku(hesap: Hesap): Promise<MesajVerisi>;
  /** Yanıt süresi, mesajın sunucuya ulaştığı anda başlar. */
  mesajYaz(hesap: Hesap, is: MesajIsi): Promise<MesajVerisi>;
  /** Fotoğraftan konum bilgisi silinir. */
  /** Fotoğraf cihazda küçültülür. */
  mesajEkiYukle(hesap: Hesap, dosya: File): Promise<MesajEki>;
  /** Kısa süreli adres. null: deneme sürümü ya da dosya artık yok. */
  mesajEkiAc(hesap: Hesap, id: string): Promise<string | null>;

  /** Parmak izi veya telefon şifresiyle, ekran başındakinin koç olduğunu doğrular. */
  yenidenDogrula(hesap: Hesap): Promise<boolean>;
  /** Sunucu yeni doğrulama arar ve kimin baktığını kaydeder. Yanıtlar cihaza yazılmaz. */
  yoklamaOku(hesap: Hesap): Promise<YoklamaYaniti[]>;
  /** Öğrencinin bu hafta gönderdiği yanıt. Cihaza yazılmaz. */
  yoklamaYanitim(hesap: Hesap): Promise<(number | null)[] | null>;
  /** false: koç bu sırada okudu, yanıt değişmedi. */
  yoklamaGonder(hesap: Hesap, yanit: (number | null)[]): Promise<boolean>;
  /** Koç izinliyken yoklama açılmaz, bugünkü (hafta: bu haftaki) görüşmeler iptal olur. */
  izinYaz(hesap: Hesap, izin: KocIzni | null): Promise<void>;

  yonetimVerisi(hesap: Hesap): Promise<YonetimVerisi>;
  /** kod: doğrulama uygulamasındaki 6 hane. Gerekince yanıt 'kod' olur, iş yapılmaz. */
  yonetimIsi(hesap: Hesap, is: YonetimIsi, kod?: string): Promise<YonetimYaniti>;
  /** Giriş yapmamış ziyaretçiye. link: fiyat bağlantısının parçası. */
  paketleriGor(link?: string): Promise<{ paketler: AcikPaket[]; donusGunu: string }>;
  /** Kişinin kendi bilgisini silebileceği kodu verir. */
  bilgiIste(form: BilgiFormu): Promise<string>;
  bilgiSil(kod: string): Promise<void>;
  /** null: bağlantı kullanılmış ya da kapanmış. */
  onaySayfasi(link: string): Promise<OgretmenSayfasi | null>;
  onayGonder(link: string, yanit: OgretmenYaniti): Promise<boolean>;
}
