import { kalici } from '../ortak/depo';
import { adUyar, kullaniciAdiDuzelt } from '../ortak/metin';
import { dosyaKur, dosyaUygula, karneCoz, kayitliMi, kazanimAnahtari, kazanimBagla, sayfadanSinav } from '../sinav/karne';
import { birlesecek, itirazKapat, kacan, kazanimKonulari, konuDersi, konuOner, sinavUygula, sirali } from '../sinav/mantik';
import { ayniGunler, hazirGunler, kartCikar, kocaDusen, uygula as haftayaUygula } from '../hafta/mantik';
import { baglantiTuru, durum as kampDurumu, haftaSatirlari, hesapla, oburleri, suruyor } from '../kamp/mantik';
import { kocUygula, siradaki, uygula } from '../kitap/mantik';
import { dersVar, gonderEngeli, gunlereUydur, oneriKur, yeniTaslak } from '../program/mantik';
import { bugunTarihi, gunEkle, haftaninGunu, programHaftasi, saatYaz } from '../ortak/tarih';
import { elifOnayi, satirlar, TELEFON, yanitKur, YOKLAMA_YANITLARI, YOKLAMALAR } from './denemeKoc';
import { kendiGunleri, PROFILLER, type HaftaDefteri, type HaftaKaydi } from './denemeHafta';
import { bosToplu, topluKur, topluUygula, type TopluKaydi } from './denemeToplu';
import { gununGorevleri, PROGRAM_KISILERI, PROGRAMLAR, programAnahtari, programTemeli, tatiller } from './denemeProgram';
import { aytKaydi, DERSLER, dersleri, KARNE_KISILERI, sinavOgrencisi, yksMi, ornekKarne, ornekSayfalar, ornekSinavlar, SINAV_AYARI, sinavTemeli, yeniSinav } from './denemeSinav';
import { cocukAdi, veliKur, type VeliHali } from './denemeVeli';
import { KAMP_AYARI, KAMP_OGRENCILERI, LISTELER, ornekKamplar } from './denemeKamp';
import { KITAP_AYARI, KITAP_KONULARI, ORNEK_RAF, ornekExcel, ornekOgrenciler } from './denemeKitap';
import { ALICILAR, MESAJ_AYARI, ornekYazismalar, velininYazismasi, type MesajHali } from './denemeMesaj';
import { guncelle, ornekRandevular, RANDEVU_AYARI, randevuUygula, randevuVer, type RandevuHali, type RandevuKaydi } from './denemeRandevu';
import { baslangic, bugunkuGorusme, kocunGorusmeleri, randevuHaberi } from '../randevu/mantik';
import { kartAcik, okumaSirasi, tercihGunu } from '../yoklama/mantik';
import { mesajUygula } from '../mesaj/mantik';
import { kayanKamplar, topluOzeti } from '../koc/toplu';
import { HAFTA_ISI, isGunuFarki, kampSatirlari, mesajSatirlari } from '../koc/satirlar';
import { aramaIsle, aramaIste, baglantiIste, degistirmedim, istemedim, sifreYenilendi, YEDEK_BOY, YEDEK_HARF, yedekYaz, yeniGuven, type Guven } from '../giris/guvenlik';
import { yonetimOrnegi } from './denemeYonetim';
import { acikPaketler, donusGunu, formEksigi, geriAl, iletisim, kayitEkle, kodGerekir, KuralHatasi, ogretmenOnayi, yonet } from '../yonetim/mantik';
import type { YonetimVerisi } from '../yonetim/tipler';
import { DAVETLER, HESAPLAR } from './denemeVerisi';
import { UlasilamadiHatasi, type Alan, type SinavTuru, type GunHali, type HaftamBilgisi, type OgrenciHaftasi, type Bekleme, type BugunVerisi, type DenemelerBilgisi, type DenemeNotu, type KarneDosyasi, type KarneKazanimi, type KarneOkuma, type KarneSayfasi, type KocKarneIsi, type KocKarneVerisi, type Sinav, type SinavIsi, type Gorev, type Hesap, type Isaret, type Isaretler, type Kamp, type KampVerisi, type KitaplarBilgisi, type KitapTesti, type KocIsareti, type GirisSonucu, type VeliHesapSonucu, type HatirlatmaAyari, type KendiIzinleri, type VeliIzni, type YenilemeYolu, type MetinTuru, type VeriTalebi, type VeriTaleplerim, type KocKitapOgrencisi, type KocKitapVerisi, type RafKitabi, type ProgramBilgisi, type ProgramGorevi, type ProgramTaslagi, type KocSatiri, type KocVerisi, type KocIzni, type RandevuIsi, type MesajIsi, type MesajVerisi, type Servis, type TopluVerisi, type Yazisma } from './tipler';

// Uydurma sunucu. Durumu bu tarayıcıda tutar, dışarıya hiçbir şey göndermez.
// Şifre hiçbir yere yazılmaz: 15 karakter ve üstü uyar, kısası uymaz.
// "eski" ile başlayan uzun şifre, şifresi yenilenmiş velide eski şifre sayılır. Velinin 12 karakterli her yedek kodu uyar.
// Koçun, velinin ve öğrencinin kodunda 000000 uymaz, diğer 6 haneli kodlar uyar. Toprak'ın kodu yönetim panelinden çıkar.

export type DenemeHali = 'normal' | 'dinlenme' | 'programYok' | 'yukleniyor' | 'hata' | 'bos' | 'mesajsiz' | 'kilithata' | 'yoklamahata' | VeliHali;

interface Sayac {
  sayi: number;
  bekleme?: Bekleme;
  son: number;
}

interface Durum {
  hal: DenemeHali;
  sayaclar: Record<string, Sayac>;
  davetler: Record<string, 'kullanilmis' | 'kapali'>;
  davetYanlis: Record<string, number>;
  onayBekleyen: string[];
  isaretler: Record<string, Isaretler>;
  koc: Record<string, Record<string, KocIsareti>>;
  programlar: Record<string, KayitliProgram>;
  /** Öğrencilerin haftaları. Kayıt yoksa koçun girdiği ders günleri geçerlidir. */
  hafta: Record<string, HaftaDefteri>;
  /** Deneme sayfası haftalık kartı her gün açık tutar. */
  haftaKarti?: boolean;
  /** Öğrencinin denemeleri. Kayıt yoksa örnekler. */
  sinav: Record<string, SinavKaydi>;
  /** YKS öğrencisinin AYT alanı. */
  alanlar?: Record<string, Alan>;
  karne: KarneKaydi;
  /** Yoksa örnek kamplar. */
  kamplar?: Kamp[];
  /** Yoksa örnek kitaplar. */
  kitap?: KitapKaydi;
  /** Koçun Toplu işler'de yaptıkları. */
  toplu?: TopluKaydi;
  hatirlatma?: Record<string, HatirlatmaAyari>;
  veriTalepleri?: Record<string, VeriTalebi[]>;
  /** Yoksa örnek yazışmalar. */
  mesaj?: MesajKaydi;
  /** Velinin geri aldığı izinler. Yazmayan açıktır. */
  izinsiz?: Record<string, { hesap?: boolean; yoklama?: boolean }>;
  /** 18 yaşını doldurmuş sayılan örnek öğrenci ve velisinin görüp görmediği. */
  yetiskin?: { id: string; gorur: boolean };
  /** Öğrencinin bu haftaki yoklaması. */
  yoklama?: Record<string, YoklamaKaydi>;
  /** Deneme sayfası kartı her gün açık tutar. */
  yoklamaAcik?: boolean;
  izin?: { tarih: string; sure: KocIzni };
  /** Günü geçince örnek yeniden kurulur. once: son işten önceki hâl, geri almak için. */
  yonetim?: { veri: YonetimVerisi; once?: YonetimVerisi };
  /** Yoksa ya da günü geçtiyse örnek randevular. */
  randevu?: RandevuKaydi;
  /** Yöneticinin verdiği öğrenci giriş kodları. */
  kodlar?: Record<string, string>;
  /** Velilerin şifre yenileme durumu. */
  guven?: Record<string, Guven>;
  /** Koçun son kitap işinden önceki hâl. */
  kitapGeri?: { id: string; onceki?: KitapKaydi; sonraki: string };
}

interface YoklamaKaydi {
  hafta: string;
  yanit: (number | null)[];
  an: number;
  degisti?: boolean;
  okundu?: boolean;
}

interface MesajKaydi {
  yazismalar: Yazisma[];
  duyurular: { id: string; kime: 'veli' | 'ogrenci'; grup: string; yazi: string }[];
  /** "Görüştüm" geri alınırsa istek yeniden açılır. */
  kapanan: Record<string, Pick<Yazisma, 'konus' | 'gorus' | 'ulasilamadi'>>;
}

interface SinavKaydi {
  sinavlar: Sinav[];
  /** "Bunu işledim" dediği konular. */
  islendi: string[];
  okuma?: { bitis: number; dosya: string };
}

interface KarneKaydi {
  okuma?: { basla: number; dosya: string };
  okunamadi?: boolean;
  dosya?: KarneDosyasi;
  baglar: KocKarneVerisi['baglar'];
  /** Koçun kaydından önce öğrencide duran deneme. Geri alınınca o döner. */
  onceki: Record<string, Sinav | null>;
  bakilan: string[];
}

interface KitapKaydi {
  ogrenciler: KocKitapOgrencisi[];
  raf: RafKitabi[];
}

interface KayitliProgram {
  taslak: ProgramTaslagi;
  gonderildi?: string;
  /** Deneme sayfasının "hafta başladı" hâli. */
  baslayan?: string[];
}

const ANAHTAR = 'deneme-sunucu';
const GUN = 24 * 60 * 60 * 1000;
const BEKLEME_DAKIKA = [1, 5, 15, 30];

const bos = (): Durum => ({ hal: 'normal', sayaclar: {}, davetler: {}, davetYanlis: {}, onayBekleyen: [], isaretler: {}, koc: {}, programlar: {}, hafta: {}, sinav: {}, karne: { baglar: {}, onceki: {}, bakilan: [] } });
const oku = (): Durum => ({ ...bos(), ...kalici.oku<Partial<Durum>>(ANAHTAR) });

function degistir(f: (d: Durum) => void) {
  const d = oku();
  f(d);
  kalici.yaz(ANAHTAR, d);
}

async function yol(ms = 600) {
  await new Promise((r) => setTimeout(r, ms));
  if (!navigator.onLine) throw new UlasilamadiHatasi('internet');
}

/** 5. yanlışta 1 dakika, sonrakilerde 5, 15 ve en çok 30. 24 saatte sıfırlanır. */
export function yanlisSay(eski: Sayac | undefined, simdi: number): Sayac {
  const sayi = (eski && simdi - eski.son < GUN ? eski.sayi : 0) + 1;
  if (sayi < 5) return { sayi, son: simdi };
  const dakika = BEKLEME_DAKIKA[Math.min(sayi - 5, BEKLEME_DAKIKA.length - 1)];
  return { sayi, son: simdi, bekleme: { dakika, bitis: simdi + dakika * 60_000 } };
}

function sinirla<T>(hangi: 'sifre' | 'kod' | 'yedek', dogru: boolean, tamam: () => T) {
  const s = oku().sayaclar[hangi];
  if (s?.bekleme && s.bekleme.bitis > Date.now()) return { tur: 'bekle' as const, bekleme: s.bekleme };
  if (dogru) {
    degistir((d) => delete d.sayaclar[hangi]);
    return tamam();
  }
  const yeni = yanlisSay(s, Date.now());
  degistir((d) => (d.sayaclar[hangi] = yeni));
  return yeni.bekleme ? { tur: 'bekle' as const, bekleme: yeni.bekleme } : { tur: 'uymadi' as const };
}

function gecerliDavet(davet: string) {
  const d = DAVETLER[davet];
  if (!d || d.durum || oku().davetler[davet]) throw new UlasilamadiHatasi('sunucu');
  return d;
}

async function gunlukOku() {
  if (oku().hal === 'yukleniyor') await new Promise(() => {});
  await yol(500);
  const d = oku();
  if (d.hal === 'hata') {
    // Bir kez hata verir, "Yeniden dene" ile düzelir.
    degistir((s) => (s.hal = 'normal'));
    throw new UlasilamadiHatasi('sunucu');
  }
  return d;
}

const guveni = (id: string) => oku().guven?.[id] ?? yeniGuven();
const guvenYaz = (id: string, g: Guven) => degistir((d) => (d.guven = { ...d.guven, [id]: g }));
const simdiki = () => new Date().toISOString();
const saati = (an: string) => saatYaz(new Date(an));
/** Yedek kod ve yeni şifre, koçun gönderdiği bağlantıyı da kapatır. */
function guvenleYenile(id: string, yol: YenilemeYolu): Hesap {
  guvenYaz(id, sifreYenilendi(guveni(id), yol, simdiki()));
  degistir((d) => {
    for (const [k, x] of Object.entries(DAVETLER)) if (x.tur === 'veliYenileme' && x.kullaniciAdi === id && !d.davetler[k]) d.davetler[k] = yol === 'baglanti' ? 'kullanilmis' : 'kapali';
  });
  return { kullaniciAdi: id, rol: HESAPLAR[id].rol, surum: guveni(id).surum };
}
const HITAP: Record<string, string> = { 'sevgi.v27': 'Sevgi Hanım' };
const hitapla = (id: string) => HITAP[id] ?? HESAPLAR[id].ad.split(' ')[0];
function veliHesabiVer({ kullaniciAdi: id, surum = 0 }: Hesap): VeliHesapSonucu {
  const g = guveni(id);
  if (surum !== g.surum) return { tur: 'cikis', an: g.degisti!.an, yol: g.degisti!.yol, islem: id };
  return { tur: 'tamam', hesap: { hitap: hitapla(id), kisitli: g.kisitli, sayi: g.arama?.neden === 'dogrula' ? g.arama.sayi : undefined, bildirdi: g.arama?.neden === 'bildirim', istek: g.istek, yedek: g.yedek, acildi: g.acildi } };
}
function izinleriVer({ kullaniciAdi }: Hesap): VeliIzni[] {
  return (HESAPLAR[kullaniciAdi].cocuklar ?? []).map((id) => {
    const y = oku().izinsiz?.[id];
    return { id, ad: PROGRAMLAR[id].ogrenci.ad, hesap: !y?.hesap, kapali: !!y?.hesap, yoklama: !y?.yoklama, yoklamaHazir: true };
  });
}
const ORNEK_METIN: Record<MetinTuru, string> = {
  aydinlatma: 'Bu, deneme sayfasının örnek metnidir.\n\n## Biz kimiz?\nÖrnek Kurum, Örnek Sokak 1\n\n## Neyi, neden kullanıyoruz?\n- Çocuğunuzun adı ve sınıfı: hesabını açmak için.\n- Programı ve denemeleri: çalışmasını planlamak için.',
  aydinlatma_ogrenci: 'Bu, deneme sayfasının örnek metnidir.\n\n## Neyi tutuyoruz?\nAdını, sınıfını, programını ve denemelerini.\n\n## Neden?\nKoçun sana uygun program hazırlasın diye.',
  hesap_acma: 'Adı yukarıda yazan öğrencinin velisiyim. Hesabının açılmasına izin veriyorum. Bu izni dilediğim zaman geri alabilirim.',
  yoklama: 'Rıza vermezsem hesap yine açılır. Rızamı dilediğim zaman geri alabilirim.',
};
function talepleriVer({ kullaniciAdi }: Hesap): VeriTaleplerim {
  const { rol, cocuklar } = HESAPLAR[kullaniciAdi];
  const ids = rol === 'veli' ? cocuklar ?? [] : [kullaniciAdi];
  return { kisitli: !!guveni(kullaniciAdi).kisitli, kisiler: ids.map((id) => ({ id, ad: HESAPLAR[id].ad.split(' ')[0] })), talepler: oku().veriTalepleri?.[kullaniciAdi] ?? [] };
}
const kendiIzniVer = ({ kullaniciAdi: id }: Hesap): KendiIzinleri | null => {
  const { yetiskin, izinsiz } = oku();
  return yetiskin?.id === id ? { id, yoklama: !izinsiz?.[id]?.yoklama, yoklamaHazir: true, veliler: [{ id: 'derya.v27', ad: 'Derya', gorur: yetiskin.gorur }] } : null;
};
/** Kısıtlı veliye yazışma ve randevu hiç gönderilmez. */
const kisitli = (h: Hesap) => h.rol === 'veli' && !!guveni(h.kullaniciAdi).kisitli;

/** Velinin bağlantı isteği koçun listesinde. Başka yolla yenilediyse de bir kez haber verilir. */
function baglantiIstekleri(): KocSatiri[] {
  return Object.entries(oku().guven ?? {}).flatMap(([id, g]): KocSatiri[] => {
    const istek = g.gecmis[0];
    const yenilendi = g.degisti && istek && g.degisti.an > istek.an && g.degisti.yol !== 'baglanti' ? saati(g.degisti.an) : undefined;
    if (!istek || (!g.istek && !yenilendi)) return [];
    const ogrenci = HESAPLAR[id].cocuklar![0];
    const o = PROGRAMLAR[ogrenci].ogrenci;
    return [{
      id: 'baglanti-' + id + '-' + istek.an, ogrenciId: ogrenci, ad: o.ad, sinif: o.sinif.split(' · ')[0], grup: 'sira', sure: 'Bugün', gun: 0,
      neden: yenilendi ? 'Velisi şifresini yeniledi, bağlantı gerekmiyor' : 'Velisi yeni giriş bağlantısı istedi',
      is: { tur: 'baglanti', hesapId: id, hitap: hitapla(id), saat: saati(istek.an), yenilendi, gecmis: g.gecmis.filter((x) => !x.kurum).map((x) => `${saati(x.an)} ${x.yazi}`) },
    }];
  });
}

const yeniDefter = (): HaftaDefteri => ({ haftalar: {} });

function kampKurVerisi(): KampVerisi {
  const d = oku();
  const tarih = bugunTarihi();
  const hafta = programHaftasi(tarih);
  const sayi = (l: (typeof LISTELER)['mat']) => l.videolar.length + l.konusuz.length;
  return {
    alindi: new Date().toISOString(),
    tarih,
    ayar: KAMP_AYARI,
    ogrenciler: KAMP_OGRENCILERI.map((o) => ({ ...o, ilkHafta: d.programlar[programAnahtari(o.id, hafta)]?.gonderildi ? gunEkle(hafta, 7) : hafta })),
    kamplar: d.kamplar ?? ornekKamplar(hafta),
    kayitli: (['mat', 'fen'] as const).map((id) => ({ id, ad: LISTELER[id].ad, kanal: LISTELER[id].kanal, sayi: sayi(LISTELER[id]) })),
  };
}

const kamplariDegistir = (f: (l: Kamp[]) => Kamp[]) => {
  const l = f(kampKurVerisi().kamplar);
  degistir((d) => (d.kamplar = l));
  return kampKurVerisi();
};

function topluVer(): TopluVerisi {
  const tarih = bugunTarihi();
  return {
    tarih,
    tatiller: kapaliGunler(),
    ...topluKur(tarih, oku().toplu ?? bosToplu()),
    kitaplar: kitapKaydi().ogrenciler.flatMap((o) => (o.onay.length ? [{ ogrenciId: o.id, ad: o.ad, sinif: o.sinif, sayi: o.onay.length }] : [])),
    kamplar: kayanKamplar(kampKurVerisi()),
  };
}

/** Koçun Bugün ekranındaki sayılar, Toplu işler ekranıyla aynı yerden çıkar. */
function topluSayilari(): Pick<KocVerisi, 'toplu' | 'topluEnEski'> {
  const v = topluVer();
  const isler = v.ogrenciler.flatMap((o) => o.isler);
  const kac = (eksik: string) => isler.filter((g) => g.eksik === eksik).length;
  const enEski = isler.map((g) => g.gun).sort()[0];
  return {
    toplu: topluOzeti({ isaretsiz: kac('isaret'), sonucsuz: kac('sonuc'), aciklama: v.aciklamalar.length, kitap: v.kitaplar.reduce((n, k) => n + k.sayi, 0), kamp: v.kamplar.length }),
    topluEnEski: enEski ? `${Math.max(1, isGunuFarki(enEski, v.tarih, v.tatiller))} iş günü` : '',
  };
}

const kitapKaydi = (): KitapKaydi => oku().kitap ?? { ogrenciler: ornekOgrenciler(bugunTarihi()), raf: ORNEK_RAF };

function kocKitapVer(): KocKitapVerisi {
  return { alindi: new Date().toISOString(), tarih: bugunTarihi(), ayar: KITAP_AYARI, toplam: 34, konular: KITAP_KONULARI, ...kitapKaydi() };
}

function kitaplarVer(id: string): KitaplarBilgisi {
  const { ogrenciler, raf } = kitapKaydi();
  const o = ogrenciler.find((x) => x.id === id);
  const program = (bugunKur(id).program?.gorevler ?? []).flatMap((g) => g.test ?? []);
  return { tarih: bugunTarihi(), kitaplar: o?.kitaplar ?? [], onay: o?.onay ?? [], sor: o?.sor ?? [], program, raf: o ? raf.filter((r) => o.sinif.startsWith(r.sinif[0])) : [] };
}

/** Öğrencinin kitap kaydını değiştirir. Kaydı yoksa boş açılır. */
function kitapDegistir(id: string, f: (v: KitaplarBilgisi) => KitaplarBilgisi) {
  const v = f(kitaplarVer(id));
  degistir((d) => {
    const k = (d.kitap ??= kitapKaydi());
    const yeni = { kitaplar: v.kitaplar, onay: v.onay, sor: v.sor };
    if (k.ogrenciler.some((o) => o.id === id)) k.ogrenciler = k.ogrenciler.map((o) => (o.id === id ? { ...o, ...yeni } : o));
    else k.ogrenciler.push({ id, ad: HESAPLAR[id].ad.split(' ')[0], sinif: '', eksik: [], denemeler: {}, kapananFark: [], ilkKayit: bugunTarihi(), ...yeni });
  });
}

/** Bugün ekranındaki işaret kitaba da işlenir. */
function isaretiKitabaYaz(id: string, tarih: string, g: Gorev | undefined, isaret: Isaret | null) {
  if (!g?.test) return;
  const { konu, no } = g.test;
  kitapDegistir(id, (v) => {
    const k = v.kitaplar.find((x) => x.tur === 'ana' && x.konular.some((c) => c.ad === konu));
    if (!k) return v;
    if (isaret?.durum === 'yarim')
      return { ...v, kitaplar: v.kitaplar.map((x) => (x !== k ? x : { ...x, konular: x.konular.map((c) => (c.ad !== konu ? c : { ...c, testler: c.testler.map((t): KitapTesti => (t.no === no && !t.bakildi ? { no, plan: t.plan, durum: 'yarim', tarih, kalan: isaret.kac ? g.soru! - isaret.kac : undefined } : t)) })) })) };
    const sonuc = isaret?.durum !== 'yapildi' ? { durum: 'cozmedi' as const } : isaret.yanlis === undefined ? { durum: 'bekliyor' as const } : { durum: 'cozuldu' as const, dogru: g.soru! - isaret.yanlis - isaret.bos!, yanlis: isaret.yanlis };
    return uygula(v, { tur: 'test', kitap: k.id, konu, no, sonuc, tarih });
  });
}

/** Öneri ve "sıradaki test" ana kitaptaki yerden başlar. Yedek ve onaysız kitaptan test önerilmez. */
function kitaptanSirala(id: string, b: ProgramBilgisi) {
  const ana = (kitapKaydi().ogrenciler.find((o) => o.id === id)?.kitaplar ?? []).filter((k) => k.tur === 'ana');
  const kayma: Record<string, number | null> = {};
  b.konular = Object.fromEntries(
    Object.entries(b.konular).map(([ders, l]) => [
      ders,
      l.map((k) => {
        const kitap = ana.find((x) => x.konular.some((c) => c.ad === k.ad && c.testler.some((t) => t.plan)));
        const konu = kitap?.konular.find((c) => c.ad === k.ad);
        if (!kitap || !konu) return k;
        const no = siradaki(konu, false)?.no;
        kayma[k.ad] = no === undefined ? null : no - k.siradakiTest;
        return { ...k, kitap: kitap.ad, siradakiTest: no ?? konu.testler.length + 1, soru: konu.soru, sonTest: konu.testler.length };
      }),
    ]),
  );
  const son = (a: ProgramGorevi) => b.konular[a.ders]?.find((k) => k.ad === a.konu)?.sonTest ?? Infinity;
  b.adaylar = b.adaylar
    .map((a) => (a.is === 'test' && kayma[a.konu] ? { ...a, no: a.no! + kayma[a.konu]! } : a))
    .filter((a) => a.is !== 'test' || (kayma[a.konu] !== null && a.no! <= son(a)));
}

/** Süren kampların o haftaki videoları ve testleri, öneride en önde. */
function kampAdaylari(id: string, b: ProgramBilgisi) {
  const v = kampKurVerisi();
  // Hafta gönderildiyse kampın sırası sonraki haftadan başlar, eski öneri değişmez.
  if (v.ogrenciler.find((o) => o.id === id)?.ilkHafta !== b.hafta) return;
  const kamplar = v.kamplar.filter((k) => k.ogrenciId === id && suruyor(k));
  const kampIsi = (a: ProgramGorevi) => a.is === 'video' || a.neden === 'Videonun testi';
  const adaylar = kamplar.flatMap((k) =>
    haftaSatirlari(kampDurumu(v, k).buHafta.filter((p) => p.hafta === b.hafta)).map(({ gun, video: x, test }): ProgramGorevi => {
      const konu = ((b.konular = { ...b.konular })[k.ders] ??= []).find((y) => y.ad === x.konu);
      if (!konu) b.konular[k.ders] = [...b.konular[k.ders], { ad: x.konu, kitap: `Örnek ${k.ders} Soru Bankası`, siradakiTest: 1, soru: 12 }];
      const ortak = { gun, ders: k.ders, konu: x.konu, neden: test ? 'Videonun testi' : 'Takvimde sıradaki konu' };
      return test ? { ...ortak, id: `kt-${k.id}-${x.id}`, is: 'test', no: x.no, soru: 12, once: x.bitti ? undefined : `kv-${k.id}-${x.id}` } : { ...ortak, id: `kv-${k.id}-${x.id}`, is: 'video', no: x.no };
    }),
  );
  b.adaylar = [...adaylar, ...b.adaylar.filter((a) => !kampIsi(a))];
}

// --- Denemeler ve karneler

const alani = (kayit: string): Alan | undefined => oku().alanlar?.[sinavOgrencisi(kayit)] ?? (kayit.startsWith('irmak') ? 'sayisal' : undefined);
const kayitAdi = ({ kullaniciAdi }: Hesap, tur?: SinavTuru) => (tur === 'AYT' && yksMi(kullaniciAdi) ? aytKaydi(kullaniciAdi) : kullaniciAdi);

function sinavKaydi(id: string, ornek = false): SinavKaydi {
  const tarih = bugunTarihi();
  return (ornek ? undefined : oku().sinav[id]) ?? { sinavlar: ornekSinavlar(id, gunEkle(tarih, -haftaninGunu(tarih))), islendi: [] };
}

const sinavYaz = (id: string, k: SinavKaydi) => degistir((d) => (d.sinav[id] = k));

/** Yüklenen dosya sunucuda okunur. Burada dosyanın yerine uydurma karne geçer, kurallar gerçektir. */
function okumaVer(id: string, k: SinavKaydi, v: DenemelerBilgisi): KarneOkuma | undefined {
  if (!k.okuma) return undefined;
  if (Date.now() < k.okuma.bitis) return { durum: 'okunuyor' };
  const c = karneCoz(v, ornekKarne(id, k.okuma.dosya));
  if (/duzen|düzen/i.test(k.okuma.dosya)) return { durum: 'taninmadi' };
  if (!c) return { durum: 'karneDegil' };
  if (!Object.keys(c.karne.dersler).length) return { durum: 'okunamadi' };
  if (!adUyar(c.kisi.ad, HESAPLAR[sinavOgrencisi(id)].ad)) return { durum: 'baskasi' };
  return { durum: 'okundu', karne: kazanimBagla(v, oku().karne.baglar, c.karne) };
}

function denemelerVer(id: string): DenemelerBilgisi {
  const k = sinavKaydi(id);
  const v = sinavTemeli(id, bugunTarihi(), k.sinavlar, alani(id));
  v.biten = [...new Set([...v.biten, ...k.islendi])];
  // Karne kendi bölümünde bekler, öbür bölüm yalnız haber verir.
  const oteki = v.tur === 'AYT' ? sinavOgrencisi(id) : aytKaydi(id);
  return { ...v, okuma: okumaVer(id, k, v), otekiKarne: (v.tur && !!oku().sinav[oteki]?.okuma) || undefined };
}

function sinavIsle(id: string, is: SinavIsi) {
  const k = sinavKaydi(id);
  const v = sinavUygula(denemelerVer(id), is);
  // Kaydedilen karnenin dosyası silinir.
  sinavYaz(id, { sinavlar: v.sinavlar, islendi: is.tur === 'islendi' ? [...new Set([...k.islendi, is.konu])] : k.islendi, okuma: is.tur === 'kaydet' && is.karne ? undefined : k.okuma });
}

const kisiAdi = (id: string) => KARNE_KISILERI.find((x) => x.id === id)?.ad ?? HESAPLAR[sinavOgrencisi(id)].ad;

function denemeNotlari(): DenemeNotu[] {
  const { sinav, karne } = oku();
  return Object.entries(sinav).flatMap(([ogrenci, k]) => {
    const ortak = { ogrenci, ad: kisiAdi(ogrenci) };
    return [
      ...k.sinavlar.flatMap((x): DenemeNotu[] => [
        ...(x.itiraz && !x.silindi ? [{ ...ortak, id: `i-${x.id}`, metin: x.itiraz.neden === 'benimDegil' ? 'Bu karne benim değil, dedi' : `Bir sayı yanlış, dedi${x.itiraz.ders ? `: ${x.itiraz.ders}` : ''}`, itiraz: { sinav: x, ...(yksMi(ogrenci) && { sablon: { dersler: dersleri(ogrenci, alani(ogrenci)), goturme: 4 } }) } }] : []),
        ...(x.boyle && !x.itiraz ? [{ ...ortak, id: `b-${x.id}`, metin: `${x.ad}: bir ders karnedeki netle tutmuyor, karnede böyle yazıyor dedi` }] : []),
        ...x.bilinmeyen.map((d) => ({ ...ortak, id: `k-${x.id}-${d}`, metin: `${x.ad}: ${d} yanlışlarının konusunu bilmiyor` })),
        ...(x.silindi ? [{ ...ortak, id: `s-${x.id}-${x.silinmeAni}`, metin: `${x.ad} denemesini sildi` }] : []),
      ]),
      ...k.islendi.map((konu) => ({ ...ortak, id: `d-${ogrenci}-${konu}`, metin: `${konu} konusunu işledim, dedi` })),
    ];
  }).filter((n) => !karne.bakilan.includes(n.id));
}

const OKUMA_MS = 90;
function karneVer(): KocKarneVerisi {
  const { karne } = oku();
  const v: KocKarneVerisi = { alindi: new Date().toISOString(), tarih: bugunTarihi(), dersler: DERSLER, goturme: SINAV_AYARI.goturme, veliBekleme: SINAV_AYARI.veliBekleme, dosyaGun: 7, ogrenciler: KARNE_KISILERI, okunamadi: karne.okunamadi, dosya: karne.dosya, baglar: karne.baglar, notlar: denemeNotlari() };
  if (!karne.okuma) return v;
  const sayfalar = ornekSayfalar();
  const okunan = Math.floor((Date.now() - karne.okuma.basla) / OKUMA_MS);
  if (okunan < sayfalar.length) return { ...v, okuma: { toplam: sayfalar.length, okunan } };
  const bozuk = /hata/i.test(karne.okuma.dosya);
  degistir((d) => Object.assign(d.karne, { okuma: undefined, okunamadi: bozuk || undefined, dosya: bozuk ? undefined : dosyaKur(v, sayfalar, KARNE_KISILERI, new Date().toISOString()) }));
  return karneVer();
}

/** Kaydedilen karne öğrencide "Karnen geldi" diye görünür. Öğrenci de girdiyse birleşir. */
function koctanEkle(id: string, l: Sinav[], karne: KarneKaydi, s: KarneSayfasi, an: string): Sinav[] {
  const yeni = sayfadanSinav({ dersler: DERSLER, goturme: SINAV_AYARI.goturme }, karne.baglar, s, 'koc-' + s.okunan.tarih);
  const eski = birlesecek(l, yeni);
  const v = sinavUygula(sinavTemeli(id, bugunTarihi(), l), { tur: 'kaydet', an, karne: true, sinav: yeni });
  return v.sinavlar.map((x) => (x.id === (eski?.id ?? yeni.id) ? { ...x, koctan: true, gelen: x.secili ? undefined : true } : x));
}

/** Koçun kaydı değişince öğrencinin denemesi de değişir. Yalnız hesabı olan örnek öğrencide görünür. */
function karneIsle(is: KocKarneIsi) {
  const an = new Date().toISOString();
  const v = karneVer();
  if (is.tur === 'kapat') return degistir((d) => Object.assign(d.karne, { dosya: undefined, okunamadi: undefined, okuma: undefined, onceki: {} }));
  if (is.tur === 'not') return degistir((d) => void d.karne.bakilan.push(is.id));
  if (is.tur === 'itiraz') {
    const k = sinavKaydi(is.ogrenci);
    const x = k.sinavlar.find((y) => y.id === is.sinav)!;
    const kapali = itirazKapat(SINAV_AYARI, x, an);
    let sinavlar = k.sinavlar.map((y) => (y.id === x.id ? kapali : y));
    if (is.karar === 'duzelt') sinavlar = sinavUygula(sinavTemeli(is.ogrenci, v.tarih, sinavlar, alani(is.ogrenci)), { tur: 'kaydet', an, sinav: { ...kapali, dersler: is.dersler! } }).sinavlar;
    if (is.karar !== 'kaldir') return sinavYaz(is.ogrenci, { ...k, sinavlar: sinavlar.map((y) => (y.id === x.id && !y.secili ? { ...y, gelen: true } : y)) });
    const sayfa = v.dosya?.sayfalar.find((s) => s.kisi === is.ogrenci);
    if (sayfa) return karneIsle({ tur: 'ayir', sayfa: sayfa.id });
    return sinavYaz(is.ogrenci, { ...k, sinavlar: k.sinavlar.filter((y) => y.id !== x.id) });
  }
  if (is.tur === 'kazanim') {
    const bagla = (yayin: string, l: KarneKazanimi[]) => l.map((k) => (kazanimAnahtari(yayin, k) === is.anahtar ? { ...k, konu: is.konu ?? undefined } : k));
    return degistir((d) => {
      d.karne.baglar[is.anahtar] = is.konu;
      // Seçilmiş 3 konu değişmez, yalnız işaretler yenilenir.
      for (const k of Object.values(d.sinav))
        k.sinavlar = k.sinavlar.map((x) => {
          if (!x.kazanimlar?.some((y) => kazanimAnahtari(x.yayin, y) === is.anahtar)) return x;
          const kazanimlar = bagla(x.yayin, x.kazanimlar);
          return { ...x, kazanimlar, isaret: kazanimKonulari(kazanimlar) };
        });
    });
  }
  if (!v.dosya) return;
  const yeni = dosyaUygula(v, v.dosya, is, an);
  const kayitli = (dosya: KarneDosyasi) => dosya.sayfalar.filter((s) => s.kisi && HESAPLAR[s.kisi] && kayitliMi(dosya, s.id));
  const once = kayitli(v.dosya);
  const sonra = kayitli(yeni);
  for (const s of once.filter((x) => !sonra.some((y) => y.id === x.id))) {
    const { karne } = oku();
    const k = sinavKaydi(s.kisi!);
    const eski = karne.onceki[s.kisi!];
    sinavYaz(s.kisi!, { ...k, sinavlar: eski ? k.sinavlar.map((x) => (x.id === eski.id ? eski : x)) : k.sinavlar.filter((x) => x.id !== 'koc-' + s.okunan.tarih) });
  }
  for (const s of sonra.filter((x) => !once.some((y) => y.id === x.id))) {
    const k = sinavKaydi(s.kisi!);
    const eski = birlesecek(k.sinavlar, { id: '', yayin: s.okunan.yayin, ad: s.okunan.ad, tarih: s.okunan.tarih });
    const sinavlar = koctanEkle(s.kisi!, k.sinavlar, oku().karne, s, an);
    degistir((d) => {
      d.karne.onceki[s.kisi!] = eski ?? null;
      d.sinav[s.kisi!] = { ...k, sinavlar };
    });
  }
  degistir((d) => (d.karne.dosya = yeni));
}

const PROGRAM_DERSI: Record<string, string> = { İnkılap: 'İnkılap Tarihi', Din: 'Din Kültürü' };
/** Denemede seçilen konular taslakta eski eksiklerin yerini alır. Öğrenci 2 günde seçmezse öneri girer. */
function denemeAdaylari(id: string, b: ProgramBilgisi) {
  if (!oku().sinav[id]) return;
  const v = denemelerVer(id);
  const son = sirali(v.sinavlar).filter((x) => !x.itiraz).at(-1);
  if (!son || ornekSinavlar(id, gunEkle(v.tarih, -haftaninGunu(v.tarih))).some((x) => x.id === son.id)) return;
  const konular = son.secili ?? (Date.now() - Date.parse(son.kayit) > 2 * GUN ? konuOner(v, son) : undefined);
  if (!konular) return;
  const NEDEN = 'Son denemede eksik çıktı';
  const yeni = konular.map((secilen, i): ProgramGorevi => {
    const ders = konuDersi(v, secilen);
    const konu = secilen === 'Parçada Anlam' ? 'Paragraf' : secilen;
    const programDersi = PROGRAM_DERSI[ders] ?? ders;
    const ortak = { id: 'dn-' + konu, gun: i * 2, ders: programDersi, konu, neden: NEDEN };
    const k = b.konular[programDersi]?.find((x) => x.ad === konu);
    if (!v.biten.includes(secilen)) return { ...ortak, is: 'ogren' };
    return k && k.siradakiTest <= (k.sonTest ?? Infinity) ? { ...ortak, is: 'test', no: k.siradakiTest, soru: k.soru } : { ...ortak, is: 'not' };
  });
  const kalan = b.adaylar.filter((a) => a.neden !== NEDEN && !yeni.some((y) => y.konu === a.konu && y.is === a.is && y.no === a.no));
  const yer = kalan.findIndex((a) => a.dersGunu === undefined);
  b.adaylar = [...kalan.slice(0, yer < 0 ? kalan.length : yer), ...yeni, ...(yer < 0 ? [] : kalan.slice(yer))];
}

/** Bugün ekranında Denemelerim'den gelen tek satır. */
function bugunDenemesi(id: string): BugunVerisi['deneme'] {
  if (!oku().sinav[id]) return undefined;
  const { okuma, sinavlar, dersler } = denemelerVer(id);
  if (okuma?.durum === 'okundu') return 'okundu';
  const l = sirali(sinavlar).filter((x) => !x.itiraz && !x.secili);
  if (l.some((x) => x.gelen)) return 'geldi';
  return l.some((x) => dersler.some((d) => kacan(x.dersler, d.ad)) && Date.now() - Date.parse(x.kayit) < 3 * GUN) ? 'konular' : undefined;
}

function programKur(id: string) {
  const b = programTemeli(id, bugunTarihi());
  const d = oku();
  if (b.durum === 'hazir') {
    kitaptanSirala(id, b);
    denemeAdaylari(id, b);
    kampAdaylari(id, b);
  }
  const defter = d.hafta[id];
  const h = haftaKur(id, b.hafta);
  b.gunler = h.gunler;
  if (defter?.ilkKez) {
    // İlk program: geçmiş kayıt yok.
    Object.assign(b, { son2Hafta: { verilen: 0, yapilan: 0 }, bekleyen: undefined, satirlar: [] });
    if (!h.yanit) b.durum = 'gunlerYok';
    b.ilkHafta = { sinif: PROFILLER[id].sinif, sinifYanlis: !!defter.sinifYanlis, bekliyor: !defter.okundu };
    // Elinde olmayan kitaptan test verilmez, ders notu gelir.
    const kitaplar = kitapKaydi().ogrenciler.find((o) => o.id === id)?.kitaplar ?? [];
    b.adaylar = b.adaylar
      .map((a): ProgramGorevi => (a.is !== 'test' || kitaplar.some((k) => k.tur === 'ana' && k.ders === a.ders) ? a : { ...a, is: 'not', no: undefined, soru: undefined, aralik: undefined }))
      .filter((a, n, l) => a.is !== 'not' || l.findIndex((x) => x.is === 'not' && x.konu === a.konu && x.ders === a.ders) === n);
  } else b.satirlar = [...b.satirlar, ...haftaSatiri(id, b.hafta, h)];
  const kayit = d.programlar[programAnahtari(id, b.hafta)];
  const isaretli = [0, 1, 2, 3, 4, 5, 6].flatMap((g) => Object.keys(d.isaretler[`${id}|${gunEkle(b.hafta, g)}`] ?? {}));
  b.taslak = kayit?.taslak;
  b.baslayan = kayit?.gonderildi ? [...(kayit.baslayan ?? []), ...isaretli.filter((x) => kayit.taslak.gorevler.some((t) => t.id === x))] : [];
  if (kayit?.gonderildi) b.gonderim = { zaman: kayit.gonderildi, geriAlinir: !b.baslayan.length };
  // Öğrenci gününü değiştirdiyse taslaktaki öneri yeniden kurulur.
  else if (b.taslak && !ayniGunler(b.taslak.gunler, b.gunler)) {
    const t = { ...b.taslak, gunler: b.gunler };
    b.taslak = { ...t, gorevler: oneriKur(b, t) };
  }
  return b;
}

/** Öğrencinin haftası için koça yazılanlar. */
function haftaSatiri(id: string, hafta: string, h: OgrenciHaftasi) {
  const d = oku();
  const once = gunEkle(hafta, -7);
  const sigmayan = (d.programlar[programAnahtari(id, once)]?.taslak ?? d.hafta[id]?.haftalar[once])?.sigmayan ?? [];
  const beklenir = hafta > bugunTarihi() && !!PROGRAMLAR[id].dersler && kartCikar(6, dersGunleri(id).length > 0, haftaKur(id, once).gunler, {});
  return [
    h.yanit === 'bilmiyor' ? 'Gelecek haftasını henüz bilmiyor, günleri değişebilir.' : !h.yanit && beklenir && !d.hafta[id]?.takvim ? 'Haftasını yanıtlamadı, geçen haftanın günleri kullanıldı.' : '',
    d.hafta[id]?.takvim ? 'Dershaneye ara verdi, konu takvimiyle ilerliyor.' : '',
    sigmayan.length ? `Geçen haftadan sığmayan ${sigmayan.length} görev: ${sigmayan.map((x) => x.konu).join(', ')}.` : '',
  ].filter(Boolean);
}

const programYaz = (id: string, hafta: string, f: (k: KayitliProgram | undefined) => KayitliProgram) =>
  degistir((d) => {
    const a = programAnahtari(id, hafta);
    d.programlar[a] = f(d.programlar[a]);
  });

const dersGunleri = (id: string) => Object.keys(PROGRAMLAR[id]?.dersler ?? {}).map(Number);

/** Süren haftanın gönderilmiş programı yoksa örnek görevler. Bugünün görevleri Bugün ekranıyla aynıdır. */
function ornekGorevler(id: string, hafta: string): ProgramGorevi[] {
  const bugun = haftaninGunu(bugunTarihi());
  const t = yeniTaslak(programTemeli(id, hafta));
  return [...t.gorevler.filter((x) => x.gun !== bugun), ...HESAPLAR[id].program!.gorevler.map((g): ProgramGorevi => ({ id: g.id, gun: bugun, ders: g.ders, konu: g.gorev, is: 'test' }))];
}

function haftaKur(id: string, hafta: string): OgrenciHaftasi {
  const d = oku();
  const defter = d.hafta[id];
  const k = defter?.haftalar[hafta];
  const onceki = Object.keys(defter?.haftalar ?? {}).filter((x) => x < hafta).sort().at(-1);
  const tarih = bugunTarihi();
  const suren = hafta === haftasi(tarih);
  const program = d.programlar[programAnahtari(id, hafta)];
  const giden = program?.gonderildi ? program : undefined;
  const isaretli = [0, 1, 2, 3, 4, 5, 6].flatMap((g) => Object.keys(d.isaretler[`${id}|${gunEkle(hafta, g)}`] ?? {}));
  return {
    hafta,
    gunler: k?.gunler ?? (onceki ? kendiGunleri(defter.haftalar[onceki]) : hazirGunler(dersGunleri(id))),
    kocunGunleri: Object.keys(k?.kocOncesi ?? {}).map(Number),
    tatiller: tatiller(hafta),
    ilkGun: suren ? haftaninGunu(tarih) + (defter?.ilkKez && !giden ? 0 : 1) : 0,
    yanit: k?.yanit,
    tasinan: k?.tasinan,
    once: k?.once,
    gorevler: giden?.taslak.gorevler ?? k?.gorevler ?? (suren && HESAPLAR[id]?.program && !defter?.ilkKez ? ornekGorevler(id, hafta) : undefined),
    sigmayan: giden?.taslak.sigmayan ?? k?.sigmayan ?? [],
    baslayan: [...(giden?.baslayan ?? []), ...isaretli],
  };
}

function haftamKur(id: string): HaftamBilgisi {
  const d = oku();
  const tarih = bugunTarihi();
  const defter = d.hafta[id];
  const ilkKez = !!defter?.ilkKez && !d.programlar[programAnahtari(id, haftasi(tarih))]?.gonderildi;
  const ilk = ilkKez ? programHaftasi(tarih) : haftasi(tarih);
  const [bu, gelecek] = [haftaKur(id, ilk), haftaKur(id, gunEkle(ilk, 7))];
  const dersProgrami = dersGunleri(id).length > 0;
  return {
    ...PROFILLER[id],
    tarih,
    sinifYanlis: !!defter?.sinifYanlis,
    ilkKez,
    dersProgrami,
    bu,
    gelecek,
    kart: !ilkKez && !defter?.takvim && kartCikar(d.haftaKarti ? 6 : haftaninGunu(tarih), dersProgrami, bu.gunler, gelecek),
    kitapYok: defter?.kitapYok ?? [],
  };
}

function haftaYaz(id: string, h: OgrenciHaftasi, kocOncesi?: HaftaKaydi['kocOncesi']) {
  const { hafta, gunler, yanit, tasinan, once, gorevler, sigmayan } = h;
  degistir((d) => {
    const program = d.programlar[programAnahtari(id, hafta)];
    const giden = !!program?.gonderildi;
    if (giden) program.taslak = { ...program.taslak, gunler, gorevler: gorevler!, sigmayan };
    const eski = d.hafta[id]?.haftalar[hafta]?.kocOncesi ?? {};
    const kalan = kocOncesi ?? Object.fromEntries(Object.entries(eski).filter(([g]) => h.kocunGunleri.includes(Number(g))));
    (d.hafta[id] ??= yeniDefter()).haftalar[hafta] = { gunler, yanit, tasinan, once, kocOncesi: Object.keys(kalan).length ? kalan : undefined, ...(!giden && { gorevler, sigmayan }) };
  });
}

/**
 * Koçun kaydı öğrencinin haftasına işlenir. Yalnız koçun değiştirdiği gün yazılır ki
 * öğrencinin bu arada yaptığı değişiklik eski ekrandan silinmesin.
 */
function kocunHaftasi(id: string, hafta: string, t: ProgramTaslagi): ProgramTaslagi {
  const h = haftaKur(id, hafta);
  const temel = oku().programlar[programAnahtari(id, hafta)]?.taslak.gunler ?? h.gunler;
  const degisen = t.gunler.flatMap((x, g) => (x !== temel[g] && x !== h.gunler[g] ? [g] : []));
  const gunler = h.gunler.map((x, g) => (degisen.includes(g) ? t.gunler[g] : x));
  if (degisen.length) {
    const eski = oku().hafta[id]?.haftalar[hafta]?.kocOncesi ?? {};
    const once: Record<number, GunHali> = Object.fromEntries(Object.entries<GunHali>({ ...Object.fromEntries(degisen.map((g) => [g, h.gunler[g]])), ...eski }).filter(([g, x]) => x !== gunler[Number(g)]));
    haftaYaz(id, { ...h, gunler, tasinan: undefined, once: undefined }, once);
  }
  return { ...t, gunler };
}

/** Ders notunda bir kez kitap sorulur. */
function kitapSor(id: string, l: Gorev[]): Gorev[] {
  const kitaplar = kitapKaydi().ogrenciler.find((o) => o.id === id)?.kitaplar ?? [];
  const yok = oku().hafta[id]?.kitapYok ?? [];
  return l.map((g) => (g.tur === 'not' && g.ders !== 'Dershane' && !yok.includes(g.ders) && !kitaplar.some((k) => k.ders === g.ders) ? { ...g, kitapSor: true } : g));
}

/** Dershanesiz iki hafta ya da çok “Çalışamam” koça düşer. */
function haftaIsleri(isaretler: Record<string, KocIsareti>): KocSatiri[] {
  const d = oku();
  const pazartesi = haftasi(bugunTarihi());
  return Object.entries(d.hafta).flatMap(([id, defter]): KocSatiri[] => {
    const o = PROGRAMLAR[id]?.ogrenci;
    if (!o) return [];
    const ortak = { ogrenciId: id, ad: o.ad, sinif: o.sinif.split(' · ')[0], grup: 'sira' as const, sure: 'Bugün', gun: 0 };
    if (defter.ilkKez) return haftaKur(id, programHaftasi(bugunTarihi())).yanit && !defter.okundu ? [{ ...ortak, id: 'ilk-' + id, neden: 'Günlerini gönderdi, ilk programını bekliyor', is: { tur: 'ilkHafta' } }] : [];
    const son = haftaKur(id, gunEkle(pazartesi, 7)).yanit ? 7 : 0;
    const [a, b] = [son - 7, son].map((n) => haftaKur(id, gunEkle(pazartesi, n)).gunler);
    const tur = kocaDusen(defter.takvim ? [] : dersGunleri(id), a, b);
    // Bugün karar verilen iş, geri alınabilsin diye listede durur.
    return (tur ? [tur] : []).concat(isaretler[`gun-${id}-dershane-${gunEkle(pazartesi, son)}`] && tur !== 'dershane' ? ['dershane'] : []).flatMap((t) => {
      const isId = `gun-${id}-${t}-${gunEkle(pazartesi, son)}`;
      if (defter.bakilan?.includes(isId) && !isaretler[isId]) return [];
      const { neden, ...is } = HAFTA_ISI[t](o.ad);
      return [{ ...ortak, id: isId, neden, is: { tur: 'hafta', ...is } }];
    });
  });
}

function veliVer({ kullaniciAdi, rol }: Hesap, cocuk?: string) {
  const h = HESAPLAR[kullaniciAdi];
  const kisiler = rol === 'veli' ? h.cocuklar! : [kullaniciAdi];
  const id = kisiler.includes(cocuk ?? '') ? cocuk! : kisiler[0];
  const { hal, programlar, hafta } = oku();
  return { kocIzinli: izin(), ...veliKur({
    id,
    kisiler,
    onizleme: rol === 'ogrenci',
    bugun: bugunTarihi(),
    hal,
    sinavlar: sinavKaydi(id).sinavlar,
    aytler: sinavKaydi(aytKaydi(id)).sinavlar,
    alan: alani(id),
    an: Date.now(),
    ilkHaftada: !!hafta[id]?.ilkKez,
    kamplar: kampKurVerisi().kamplar.filter((k) => k.ogrenciId === id && suruyor(k) && !k.yeni).map((k) => {
      const { hesap, kayma } = kampDurumu(kampKurVerisi(), k);
      return { ad: k.ad, bitis: hesap.bitis, ilk: kayma > 0 ? k.ilk : undefined, neden: kayma > 0 ? k.neden : undefined };
    }),
    gorusmeler: kisiler.flatMap((cocuk) => {
      const g = bugunkuGorusme(RANDEVU_AYARI, randevuKaydi().randevular, cocuk, Date.now());
      return g ? [{ cocuk, saat: g.saat }] : [];
    }),
    program: (hafta) => {
      const k = programlar[programAnahtari(id, hafta)];
      return k?.gonderildi ? k.taslak : undefined;
    },
  }) };
}

const haftasi = (tarih: string) => gunEkle(tarih, -haftaninGunu(tarih));
/** Koçun izni süresi bitince kendiliğinden kalkar. */
function izin(): KocIzni | undefined {
  const { izin: i } = oku();
  const tarih = bugunTarihi();
  return i && (i.sure === 'bugun' ? i.tarih === tarih : haftasi(i.tarih) === haftasi(tarih)) ? i.sure : undefined;
}
/** Tatiller ve koçun izinli günleri. */
function kapaliGunler() {
  const tarih = bugunTarihi();
  const i = izin();
  const n = i === 'hafta' ? 5 - haftaninGunu(tarih) : 1;
  return [...MESAJ_AYARI.tatiller, ...(i ? Array.from({ length: Math.max(1, n) }, (_, g) => gunEkle(tarih, g)) : [])];
}
const ONCEKI_YOKLAMA: Record<string, number[]> = { 'kerem.a27': [6, 5, 6, 6], 'elif.n27': [7, 4, 6, 6] };
function yoklamaKaydi(id: string): YoklamaKaydi | undefined {
  const hafta = haftasi(bugunTarihi());
  const k = oku().yoklama?.[id];
  if (k?.hafta === hafta) return k;
  // Elif Naz dersi olmayan gün yanıtladı, koçu okudu.
  return id === 'elif.n27' ? { hafta, yanit: [7, 5, 6, 6], an: Date.parse(hafta), okundu: true } : undefined;
}
function yoklamaDurumu(id: string): BugunVerisi['yoklama'] {
  if (oku().izinsiz?.[id]?.yoklama) return undefined;
  const tarih = bugunTarihi();
  const dersler = Object.keys(PROGRAMLAR[id]?.dersler ?? {}).map(Number);
  // Örnekte Kerem'in haftalık görüşmesi hep bugündür.
  const tercih = tercihGunu(dersler.length ? dersler : null, id === 'kerem.a27' ? haftaninGunu(tarih) : undefined);
  const kapanis = kartAcik(tarih, Number(saatYaz().replace('.', '')) / 100, tercih, kapaliGunler()) ?? (oku().yoklamaAcik ? tarih : null);
  const k = yoklamaKaydi(id);
  if (!kapanis && !(k && izin())) return undefined;
  return { durum: !k ? 'acik' : k.okundu ? 'okundu' : 'gonderildi', kapanis: kapanis ?? tarih };
}
/** İzin başlayınca o süredeki görüşmeler iptal olur. */
function izinKur(sure: KocIzni | null) {
  const tarih = bugunTarihi();
  degistir((d) => (d.izin = sure ? { tarih, sure } : undefined));
  if (!sure) return;
  const son = sure === 'hafta' ? gunEkle(haftasi(tarih), 6) : tarih;
  for (const r of randevuKaydi().randevular)
    if (r.tarih >= tarih && r.tarih <= son && (r.durum === 'var' || r.durum === 'davet') && !r.not && !r.gorusuldu && baslangic(r) > Date.now()) randevuYaz(KOC, { tur: 'iptal', id: r.id });
}
/** Koçun okuyacağı yanıtlar, okuma sırasıyla. */
function gelenYoklamalar() {
  const gelen = Object.entries(oku().yoklama ?? {}).flatMap(([id, k]) => {
    if (k.hafta !== haftasi(bugunTarihi())) return [];
    const o = PROGRAMLAR[id].ogrenci;
    const saat = saatYaz(new Date(k.an));
    return [{ id: `yoklama-${id}-${k.an}`, ogrenciId: id, ad: o.ad, sinif: o.sinif.split(' · ')[0], telefon: TELEFON, gelis: `${k.degisti ? 'değiştirildi, ' : ''}bugün ${saat}`, an: Number(saat.replace('.', '')), gorusme: bugunkuGorusme(RANDEVU_AYARI, randevuKaydi().randevular, id, Date.now())?.saat }];
  });
  return okumaSirasi<(typeof gelen)[number]>([...gelen, ...YOKLAMALAR.map((y) => ({ ...y, gorusme: undefined }))]);
}

function yonetimKaydi(): YonetimVerisi {
  const { yonetim, hal, guven } = oku();
  const v = yonetim?.veri.tarih === bugunTarihi() ? yonetim.veri : yonetimOrnegi(bugunTarihi(), hal === 'bos');
  // Velinin şifre durumu kendi kaydından gelir. Okuyacağı sayı yöneticiye gönderilmez.
  const son = izin() === 'hafta' ? gunEkle(haftasi(bugunTarihi()), 4) : bugunTarihi();
  const bakilan = oku().koc[bugunTarihi()] ?? {};
  const bekleyen = gelenYoklamalar().filter((y) => (bakilan[y.id]?.is ?? 'gorusecek') === 'gorusecek' && !bakilan['gorus-' + y.id]).map((y) => y.ad);
  return { ...v, tatilListesi: v.tatilListesi ?? [], izinliler: izin() ? [{ id: 'deniz', bitis: son, bekleyen }] : [], hesaplar: v.hesaplar.map((h) => {
    const g = h.tur === 'veli' && h.kul ? guven?.[h.kul] : undefined;
    return h.tur === 'veli' ? { ...h, arama: g?.arama?.neden ?? (g?.istenmedi ? 'istemedim' : undefined), korundu: g?.iptal } : h;
  }) };
}
const yonetimYaz = (veri: YonetimVerisi, once?: YonetimVerisi) => degistir((d) => (d.yonetim = { veri, once }));
const altiHane = () => String(100000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900000));
const rastgele = () => Array.from(crypto.getRandomValues(new Uint8Array(10)), (x) => 'abcdefghjkmnpqrstuvwxyz23456789abc'[x % 31]).join('');
/** Kod en son ne zaman girildi. Sayfa yenilenince yeniden sorulur. */
let kodAni = 0;

function randevuKaydi(): RandevuKaydi {
  const { randevu } = oku();
  const eski = randevu?.gun === bugunTarihi() ? randevu : ornekRandevular(Date.now());
  const yeni = guncelle(eski, Date.now());
  if (yeni !== randevu) degistir((d) => (d.randevu = yeni));
  return yeni;
}
function randevuYaz(h: Hesap, is: RandevuIsi) {
  const yeni = randevuUygula(randevuKaydi(), is, h, Date.now(), HESAPLAR[h.kullaniciAdi]?.cocuklar);
  if (yeni) degistir((d) => (d.randevu = yeni));
  return !!yeni;
}
const kisininRandevulari = (h: Hesap) =>
  randevuVer(randevuKaydi(), h, Date.now(), (HESAPLAR[h.kullaniciAdi]?.cocuklar ?? []).map((id) => ({ id, ad: PROGRAMLAR[id].ogrenci.ad, sinif: PROGRAMLAR[id].ogrenci.sinif.split(' · ')[0] })), TELEFON);
const kocYerleri = () => kisininRandevulari(KOC).yerler.filter((y) => y.kime === 'koc');
/** Koçun Bugün ekranındaki görüşmeler. */
const mesajKur = (hal?: MesajHali): MesajKaydi => ({ yazismalar: ornekYazismalar(Date.now(), hal), duyurular: [{ id: 'd0', kime: 'veli', grup: 'hepsi', yazi: '1 Ocak Cuma tatil.' }, { id: 'd1', kime: 'ogrenci', grup: 'hepsi', yazi: '1 Ocak Cuma tatil.' }], kapanan: {} });
function mesajKaydi(): MesajKaydi {
  const { mesaj } = oku();
  if (mesaj) return mesaj;
  const yeni = mesajKur();
  degistir((d) => (d.mesaj = yeni));
  return yeni;
}

function yazismalari({ kullaniciAdi, rol }: Hesap): Yazisma[] {
  const { yazismalar: l } = mesajKaydi();
  if (rol === 'koc') return l;
  const h = HESAPLAR[kullaniciAdi];
  if (rol === 'ogrenci') return [l.find((y) => y.id === kullaniciAdi) ?? { id: kullaniciAdi, ogrenciId: kullaniciAdi, ogrenci: PROGRAMLAR[kullaniciAdi]?.ogrenci.ad ?? h.ad, sinif: PROGRAMLAR[kullaniciAdi]?.ogrenci.sinif.split(' · ')[0] ?? '', mesajlar: [] }];
  return (h.cocuklar ?? []).map((id) => l.find((y) => y.id === `${kullaniciAdi}_${id}`) ?? velininYazismasi(kullaniciAdi, h.ad, id, cocukAdi(id), PROGRAMLAR[id]?.ogrenci.sinif.split(' · ')[0] ?? 'Mezun'));
}

function mesajVer(h: Hesap): MesajVerisi {
  const koc = h.rol === 'koc';
  const l = yazismalari(h);
  const dershaneli = l.some((y) => y.sinif.includes('/'));
  const duyuru = koc ? undefined : mesajKaydi().duyurular.findLast((d) => d.kime === h.rol && (d.grup === 'hepsi' || (d.grup === 'dershaneli') === dershaneli))?.yazi;
  return { koc: 'Deniz Hoca', kocIzinli: izin(), ayar: { ...MESAJ_AYARI, tatiller: kapaliGunler() }, yazismalar: l.map((y) => ({ ...y, gorusme: y.veli ? undefined : bugunkuGorusme(RANDEVU_AYARI, randevuKaydi().randevular, y.ogrenciId, Date.now())?.saat, telefon: koc ? TELEFON : undefined, mesajlar: y.mesajlar.map((m) => (m.geri ? { ...m, yazi: '', ilk: undefined, ekler: undefined } : m)) })), duyuru, alicilar: koc ? ALICILAR : undefined };
}

function mesajIsle(h: Hesap, is: MesajIsi) {
  const ben = h.rol === 'koc' ? 'koc' : 'karsi';
  const k = mesajKaydi();
  if (is.tur === 'duyuru') {
    if (ben === 'koc' && !k.duyurular.some((d) => d.id === is.id)) degistir((d) => void d.mesaj!.duyurular.push(is));
    return;
  }
  const y = yazismalari(h).find((x) => x.id === is.yazisma);
  if (!y) return;
  // Süre, mesaj sunucuya ulaşınca başlar.
  const simdi = 'an' in is ? { ...is, an: Date.now() } : is;
  const l = k.yazismalar.some((x) => x.id === y.id) ? k.yazismalar : [...k.yazismalar, y];
  const { yazismalar } = mesajUygula({ koc: '', ayar: MESAJ_AYARI, yazismalar: l }, simdi, ben);
  degistir((d) => {
    d.mesaj!.yazismalar = yazismalar;
    if (is.tur === 'gorustu') d.mesaj!.kapanan[y.id] = { konus: y.konus, gorus: y.gorus, ulasilamadi: y.ulasilamadi };
  });
}
const KOC: Hesap = { kullaniciAdi: 'deniz.koc', rol: 'koc' };

/** Mesaj kutusundan koçun listesine düşenler. */
const kocunMesajSatirlari = () =>
  mesajSatirlari(MESAJ_AYARI, mesajKaydi().yazismalar.map((y) => ({ ...y, telefon: TELEFON })), Date.now(), (id) => oku().koc[bugunTarihi()]?.['konus-' + id]?.is === 'gorustu');

function bugunKur(kullaniciAdi: string): BugunVerisi {
  const d = oku();
  const h = HESAPLAR[kullaniciAdi];
  const tarih = bugunTarihi();
  const ortak = { tarih, kocIzinli: izin(), kendiIzni: d.yetiskin?.id === kullaniciAdi || undefined, yoklama: yoklamaDurumu(kullaniciAdi), gorusme: bugunkuGorusme(RANDEVU_AYARI, randevuKaydi().randevular, kullaniciAdi, Date.now()), randevuHaberi: randevuHaberi(randevuKaydi().randevular, kullaniciAdi, Date.now()), isaretler: d.isaretler[kullaniciAdi + '|' + tarih] ?? {}, ozetHazir: d.hal === 'erken' ? '18.00' : undefined, deneme: bugunDenemesi(kullaniciAdi) };
  if (d.onayBekleyen.includes(kullaniciAdi)) return { ...ortak, durum: 'onayBekliyor' };
  const pazartesi = gunEkle(tarih, -haftaninGunu(tarih));
  if (d.hafta[kullaniciAdi]?.ilkKez && !d.programlar[programAnahtari(kullaniciAdi, pazartesi)]?.gonderildi) return { ...ortak, durum: 'ilkHafta' };
  if (!h.program) return { ...ortak, durum: 'programYok' };
  if (d.hal === 'dinlenme' || d.hal === 'programYok') return { ...ortak, durum: d.hal };
  const g = haftaninGunu(tarih);
  const kayit = d.programlar[programAnahtari(kullaniciAdi, pazartesi)];
  if (kayit?.gonderildi) {
    // Koç bu haftanın programını gönderdiyse öğrenci onu görür.
    const b = programTemeli(kullaniciAdi, tarih);
    const gorevler = kitapSor(kullaniciAdi, gununGorevleri(b, kayit.taslak, g));
    if (!gorevler.length) return { ...ortak, durum: 'dinlenme' };
    const ders = dersVar(b, kayit.taslak, g) ? b.dersler[g] : undefined;
    return { ...ortak, durum: 'hazir', program: { ...h.program, gorevler, satir: ders ? ['Bugün derste:', ders.join(', ')] : ['Bu hafta:', b.haftaninKonusu] } };
  }
  return { ...ortak, durum: 'hazir', program: h.program };
}

export const denemeServisi: Servis = {
  async girisYap(ad, sifre) {
    await yol(900);
    const kullaniciAdi = kullaniciAdiDuzelt(ad);
    const hesap = HESAPLAR[kullaniciAdi];
    const g = guveni(kullaniciAdi);
    return sinirla('sifre', !!hesap && [...sifre].length >= 15 && !g.iptal, (): GirisSonucu => {
      if (/^eski/i.test(sifre) && (g.degisti || hesap.rol === 'ogrenci')) return { tur: 'eski', an: g.degisti?.an ?? new Date(Date.now() - GUN).toISOString(), islem: kullaniciAdi };
      return hesap.rol === 'koc' || hesap.rol === 'yonetici' ? { tur: 'kod', islem: kullaniciAdi } : { tur: 'tamam', hesap: { kullaniciAdi, rol: hesap.rol, surum: g.surum } };
    });
  },

  async kodDogrula(islem, kod) {
    await yol();
    return sinirla('kod', /^\d{6}$/.test(kod) && kod !== '000000', () => ({
      tur: 'tamam' as const,
      hesap: { kullaniciAdi: islem, rol: HESAPLAR[islem].rol },
    }));
  },

  async yeniBaglantiIste(ad) {
    await yol(900);
    const id = kullaniciAdiDuzelt(ad);
    if (HESAPLAR[id]?.rol !== 'veli') return;
    guvenYaz(id, baglantiIste(guveni(id), simdiki()));
    degistir((d) => {
      delete d.davetler['veli-yenileme'];
      delete d.davetYanlis['veli-yenileme'];
    });
  },

  async yedekKodGir(ad, kod) {
    await yol(900);
    const islem = kullaniciAdiDuzelt(ad);
    return sinirla('yedek', HESAPLAR[islem]?.rol === 'veli' && kod.length === YEDEK_BOY, () => ({ tur: 'tamam' as const, islem }));
  },

  async sifreYenile(kimden) {
    await yol(900);
    return 'islem' in kimden ? guvenleYenile(kimden.islem, 'kod') : guvenleYenile(kimden.hesap.kullaniciAdi, 'cihaz');
  },

  async sifreBildir(kimden) {
    await yol(600);
    const id = 'islem' in kimden ? kimden.islem : DAVETLER[kimden.davet].kullaniciAdi;
    guvenYaz(id, degistirmedim(guveni(id), simdiki()));
  },

  async veliHesabi(hesap) {
    await yol(300);
    return veliHesabiVer(hesap);
  },

  async veliHesapYaz(hesap, is) {
    await yol(400);
    const id = hesap.kullaniciAdi;
    const g = guveni(id);
    if ((hesap.surum ?? 0) !== g.surum) return veliHesabiVer(hesap);
    if (is === 'aramaIste') guvenYaz(id, aramaIste(g, String(1000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 9000))));
    else if (is === 'acildiGordum') guvenYaz(id, { ...g, acildi: undefined });
    else {
      guvenYaz(id, istemedim(g, simdiki()));
      degistir((d) => (d.davetler['veli-yenileme'] = 'kapali'));
    }
    return veliHesabiVer(hesap);
  },

  async veliIzinleri(hesap) {
    await yol(300);
    return izinleriVer(hesap);
  },

  async veliIzniYaz(hesap, cocuk, tur, ver) {
    await yol(400);
    if (HESAPLAR[hesap.kullaniciAdi].cocuklar?.includes(cocuk))
      degistir((d) => (d.izinsiz = { ...d.izinsiz, [cocuk]: { ...d.izinsiz?.[cocuk], [tur]: !ver } }));
    return izinleriVer(hesap);
  },

  async kendiIzinleri(hesap) {
    await yol(300);
    return kendiIzniVer(hesap);
  },

  async kendiIzniYaz(hesap, is) {
    await yol(400);
    const id = hesap.kullaniciAdi;
    degistir((d) => {
      if (d.yetiskin?.id !== id) return;
      if (is.tur === 'veli') d.yetiskin = { id, gorur: is.ver };
      else d.izinsiz = { ...d.izinsiz, [id]: { ...d.izinsiz?.[id], yoklama: !is.ver } };
    });
    return kendiIzniVer(hesap);
  },

  bildirimAnahtari: async () => null,

  async hatirlatmaOku({ kullaniciAdi }) {
    await yol(300);
    return oku().hatirlatma?.[kullaniciAdi] ?? { gorev: true, saat: 17, gorusme: true, mesaj: true, ozet: true };
  },

  async hatirlatmaYaz({ kullaniciAdi }, ayar) {
    await yol(250);
    degistir((d) => (d.hatirlatma = { ...d.hatirlatma, [kullaniciAdi]: ayar }));
    return ayar;
  },

  /** Deneme sürümünde telefon kaydolmaz, bildirim gitmez. */
  async hatirlatmaCihazi() {},

  async yedekKodAl({ kullaniciAdi: id }, sifre) {
    await yol(700);
    return sinirla('sifre', [...sifre].length >= 15 && !guveni(id).kisitli, () => {
      guvenYaz(id, { ...guveni(id), yedek: true });
      const kod = Array.from(crypto.getRandomValues(new Uint8Array(12)), (x) => YEDEK_HARF[x % YEDEK_HARF.length]).join('');
      return { tur: 'tamam' as const, kod: yedekYaz(kod) };
    });
  },

  async cikisYap() {},

  async metinOku(tur) {
    await yol(200);
    return { govde: ORNEK_METIN[tur], gun: bugunTarihi() };
  },

  async veriTaleplerim(hesap) {
    await yol(300);
    return talepleriVer(hesap);
  },

  async veriIste(hesap, kisi, tur) {
    await yol(400);
    const eski = oku().veriTalepleri?.[hesap.kullaniciAdi] ?? [];
    const gun = bugunTarihi();
    if (!eski.some((t) => t.kisi === kisi && t.tur === tur))
      degistir((d) => (d.veriTalepleri = { ...d.veriTalepleri, [hesap.kullaniciAdi]: [{ id: crypto.randomUUID(), kisi, tur, gun, son: gunEkle(gun, 30), bitti: null }, ...eski] }));
    return talepleriVer(hesap);
  },

  async davetOku(davet) {
    await yol();
    const d = DAVETLER[davet];
    // Bozuk bağlantı da "süresi dolmuş" görünür: ikisinde de yapılacak iş aynı.
    if (!d) return { durum: 'dolmus', tur: 'ogrenci' };
    return { durum: d.durum ?? oku().davetler[davet] ?? 'gecerli', tur: d.tur };
  },

  async davetDogrula(davet, yazilan) {
    await yol(400);
    const d = gecerliDavet(davet);
    const kod = oku().kodlar?.[d.kullaniciAdi];
    if (davet === 'ogrenci-kod' && !kod) return { tur: 'kodBekliyor' };
    const uydu = d.tur === 'veliYenileme' ? kullaniciAdiDuzelt(yazilan) === d.kullaniciAdi : davet === 'ogrenci-kod' ? yazilan === kod : /^\d{6}$/.test(yazilan) && yazilan !== '000000';
    if (uydu) {
      degistir((s) => delete s.davetYanlis[davet]);
      return { tur: 'tamam', kullaniciAdi: d.kullaniciAdi, ogrenciAdi: 'Elif Naz', hitap: d.tur !== 'ogrenci' && d.tur !== 'yenileme' ? 'Sevgi Hanım' : '' };
    }
    const yanlis = (oku().davetYanlis[davet] ?? 0) + 1;
    const enCok = 5;
    const kapandi = yanlis >= enCok;
    degistir((s) => {
      s.davetYanlis[davet] = yanlis;
      if (kapandi) s.davetler[davet] = 'kapali';
    });
    return kapandi ? { tur: 'kapandi' } : { tur: 'uymadi', kalan: enCok - yanlis };
  },

  async davetKapat(davet) {
    await yol(300);
    degistir((d) => (d.davetler[davet] = 'kapali'));
  },

  async veliOnayla(davet, yoklama) {
    await yol(400);
    const { kullaniciAdi } = gecerliDavet(davet);
    degistir((d) => (d.izinsiz = { ...d.izinsiz, ...Object.fromEntries((HESAPLAR[kullaniciAdi].cocuklar ?? []).map((id) => [id, { yoklama: !yoklama }])) }));
  },

  async sifreBelirle(davet) {
    await yol(900);
    const { tur, kullaniciAdi } = gecerliDavet(davet);
    if (tur === 'veliYenileme') return guvenleYenile(kullaniciAdi, 'baglanti');
    degistir((d) => {
      d.davetler[davet] = 'kullanilmis';
      if (tur === 'ogrenci') d.hafta[kullaniciAdi] = { ...yeniDefter(), ilkKez: true };
      if (tur === 'ogrenci') d.onayBekleyen = [...new Set([...d.onayBekleyen, kullaniciAdi])];
    });
    return { kullaniciAdi, rol: HESAPLAR[kullaniciAdi].rol, surum: guveni(kullaniciAdi).surum };
  },

  async bugunuGetir({ kullaniciAdi }) {
    await gunlukOku();
    return bugunKur(kullaniciAdi);
  },

  async isaretGonder({ kullaniciAdi }, tarih, gorevId, isaret) {
    await yol(250);
    isaretiKitabaYaz(kullaniciAdi, tarih, bugunKur(kullaniciAdi).program?.gorevler.find((g) => g.id === gorevId), isaret);
    degistir((d) => {
      const anahtar = kullaniciAdi + '|' + tarih;
      const gun = { ...d.isaretler[anahtar] };
      if (isaret) gun[gorevId] = isaret;
      else delete gun[gorevId];
      d.isaretler[anahtar] = gun;
    });
  },

  async kocVerisi() {
    const d = await gunlukOku();
    const tarih = bugunTarihi();
    const isaretler = d.koc[tarih] ?? {};
    const gelen = kocunMesajSatirlari();
    let liste = [...gelen.filter((s) => s.grup === 'once'), ...gelen.filter((s) => s.grup !== 'once'), ...satirlar(tarih, kocYerleri())];
    if (d.onayBekleyen.includes('elif.n27') || isaretler[elifOnayi.id]) liste.splice(liste.findIndex((s) => s.id === 'mert'), 0, elifOnayi);
    // İlk programını bekleyen öğrencinin daha ödevi yoktur.
    liste = liste.filter((s) => s.is.tur !== 'plan' || !d.hafta[s.ogrenciId]?.ilkKez);
    liste.splice(liste.findIndex((s) => s.id === 'mert'), 0, ...baglantiIstekleri(), ...haftaIsleri(isaretler));
    liste.splice(liste.findIndex((s) => s.id === 'mert'), 0, ...kampSatirlari(kampKurVerisi()));
    // İtiraz edilen karne öğrencide de velide de bekler.
    for (const n of denemeNotlari())
      if (n.itiraz)
        liste.splice(liste.findIndex((s) => s.id === 'mert'), 0, { id: 'karne-' + n.id, ogrenciId: n.ogrenci, ad: n.ad, sinif: KARNE_KISILERI.find((x) => x.id === n.ogrenci)?.sinif ?? '', grup: 'sira', neden: `Karnesi için: ${n.metin}`, sure: 'Bugün', gun: 0, is: { tur: 'karne' } });
    if (d.hal === 'bos') liste = liste.filter((s) => s.grup === 'uzun' || s.grup === 'bekleyen');
    if (d.hal === 'mesajsiz') degistir((s) => (s.hal = 'normal'));
    return {
      tarih,
      saat: saatYaz(),
      satirlar: liste.map((s) => (d.hal === 'mesajsiz' && s.is.tur === 'yanit' ? { ...s, sure: 'Son bilgi ' + saatYaz(new Date(Date.now() - 20 * 60_000)) } : s)),
      gorusmeler: kocunGorusmeleri(RANDEVU_AYARI, kisininRandevulari(KOC).randevular, tarih, Date.now()),
      yoklamalar: d.hal === 'bos' ? [] : gelenYoklamalar(),
      izin: izin(),
      sorumlu: yonetimKaydi().hesaplar.find((h) => h.id === yonetimKaydi().sorumlu)?.ad,
      ...(d.hal === 'bos' ? { toplu: [], topluEnEski: '' } : topluSayilari()),
      uzunKalan: 4,
      mesajlarEksik: d.hal === 'mesajsiz',
      ayar: { enCokOgrenci: 5 },
      isaretler: { ...isaretler, ...Object.fromEntries(kisininRandevulari(KOC).randevular.flatMap((r) => (r.tarih === tarih && r.not ? [[r.id, { is: 'not' as const, notlar: [r.not.karar, r.not.odev, r.not.sonraki] }]] : []))) },
    };
  },

  async kocIsaretGonder(_, tarih, satirId, isaret) {
    await yol(250);
    degistir((d) => {
      const gun = { ...d.koc[tarih] };
      if (isaret) gun[satirId] = isaret;
      else delete gun[satirId];
      d.koc[tarih] = gun;
      const y = satirId.startsWith('konus-') && d.mesaj?.yazismalar.find((x) => 'konus-' + x.id === satirId);
      if (y && !isaret) Object.assign(y, d.mesaj!.kapanan[y.id]);
      if (satirId === elifOnayi.id) d.onayBekleyen = isaret?.is === 'onayla' ? [] : ['elif.n27'];
    });
    const gunIsi = /^gun-([\w.]+)-(dershane|calisamaz)-/.exec(satirId);
    if (gunIsi) degistir((d) => {
      const k = d.hafta[gunIsi[1]];
      if (!k) return;
      k.bakilan = [...(k.bakilan ?? []).filter((x) => x !== satirId), ...(isaret && isaret.is !== 'yarin' ? [satirId] : [])];
      if (gunIsi[2] === 'dershane') k.takvim = isaret?.is === 'secim' && isaret.secim === 'Takvimden devam et';
    });
    const istek = /^baglanti-([\w.]+)-/.exec(satirId)?.[1];
    if (istek && isaret?.is === 'secim' && isaret.secim === 'gonder') {
      const g = guveni(istek);
      guvenYaz(istek, { ...g, gecmis: [...g.gecmis, { an: simdiki(), yazi: 'Bağlantıyı koç hazırladı.' }] });
    }
    const id = `b-${tarih}-${satirId}`;
    const satir = satirlar(tarih, kocYerleri()).find((s) => s.id === satirId);
    const yoklama = /^yoklama-(.+)-(\d+)$/.exec(satirId);
    // Öğrenci bu arada yanıtını değiştirdiyse yenisi okunmuş sayılmaz.
    if (yoklama && isaret) degistir((x) => {
      const k = x.yoklama?.[yoklama[1]];
      if (k?.an === Number(yoklama[2])) k.okundu = true;
    });
    if (isaret?.is === 'not') randevuYaz(KOC, { tur: 'not', id: satirId, not: { karar: isaret.notlar[0], odev: isaret.notlar[1], sonraki: isaret.notlar[2] } });
    if (satir?.is.tur === 'incele') {
      const yer = isaret?.is === 'secim' && isaret.kod;
      if (yer) randevuYaz(KOC, { tur: 'davet', id: 'incele-' + satirId, yer, ogrenciId: satir.ogrenciId, konu: 'Denemelerin' });
      else if (!isaret) randevuYaz(KOC, { tur: 'iptal', id: 'incele-' + satirId });
    }
    if (isaret?.is === 'mesaj' && satir) mesajIsle(KOC, { tur: 'gonder', yazisma: satir.ogrenciId, id, an: 0, yazi: isaret.mesaj });
    if (satirId.startsWith('konus-')) {
      const yazisma = satirId.slice(6);
      if (isaret?.is === 'gorustu') mesajIsle(KOC, { tur: 'gorustu', yazisma, an: 0 });
      if (isaret?.is === 'ulasilamadi') mesajIsle(KOC, { tur: 'ulasilamadi', yazisma, id: `${id}-${isaret.saat}`, an: 0 });
    }
  },

  /** Deneme sürümünde WhatsApp açılmaz. */
  baglantiHazirla: async () => '',

  async veliOku(hesap, cocuk) {
    await gunlukOku();
    return veliVer(hesap, cocuk);
  },

  async denemePaylas(hesap, sinavId) {
    await yol(400);
    const ayt = aytKaydi(hesap.kullaniciAdi);
    sinavIsle(sinavKaydi(ayt).sinavlar.some((x) => x.id === sinavId) ? ayt : hesap.kullaniciAdi, { tur: 'paylas', id: sinavId, an: new Date().toISOString() });
    return veliVer(hesap);
  },

  async denemeleriOku(hesap, tur) {
    await gunlukOku();
    return denemelerVer(kayitAdi(hesap, tur));
  },

  async denemeYaz(hesap, is, tur) {
    await yol(250);
    const kayit = kayitAdi(hesap, tur);
    sinavIsle(kayit, is);
    return denemelerVer(kayit);
  },

  async alanSec(hesap, alan) {
    await yol(250);
    const kayit = kayitAdi(hesap, 'AYT');
    if (sinavKaydi(kayit).sinavlar.some((x) => !x.silindi)) throw new KuralHatasi('AYT denemen varken alan değişmez. Koçuna yaz.');
    degistir((d) => (d.alanlar = { ...d.alanlar, [hesap.kullaniciAdi]: alan }));
    return denemelerVer(kayit);
  },

  async karneYukle(hesap, dosya, tur) {
    await yol(300);
    const kayit = kayitAdi(hesap, tur);
    sinavYaz(kayit, { ...sinavKaydi(kayit), okuma: { bitis: Date.now() + 1800, dosya: dosya.name } });
    return denemelerVer(kayit);
  },

  async karneSil(hesap, tur) {
    await yol(200);
    const kayit = kayitAdi(hesap, tur);
    sinavYaz(kayit, { ...sinavKaydi(kayit), okuma: undefined });
    return denemelerVer(kayit);
  },

  async kocKarneleri() {
    await gunlukOku();
    return karneVer();
  },

  async karneleriYukle(_, dosyalar) {
    await yol(300);
    degistir((d) => Object.assign(d.karne, { dosya: undefined, okunamadi: undefined, onceki: {}, okuma: { basla: Date.now(), dosya: dosyalar.map((f) => f.name).join() } }));
    return karneVer();
  },

  async kocKarneYaz(_, is) {
    await yol(300);
    karneIsle(is);
    return karneVer();
  },

  async randevulariOku(hesap) {
    await gunlukOku();
    if (kisitli(hesap)) throw new UlasilamadiHatasi('sunucu');
    return kisininRandevulari(hesap);
  },

  async randevuYap(hesap, is) {
    await yol(400);
    if (kisitli(hesap)) throw new UlasilamadiHatasi('sunucu');
    const oldu = randevuYaz(hesap, is);
    return { ...kisininRandevulari(hesap), ...(!oldu && { kapildi: true }) };
  },

  async mesajlariOku(hesap) {
    await gunlukOku();
    return kisitli(hesap) ? { ...mesajVer(hesap), yazismalar: [] } : mesajVer(hesap);
  },

  async mesajYaz(hesap, is) {
    await yol(250);
    if (kisitli(hesap)) return { ...mesajVer(hesap), yazismalar: [] };
    mesajIsle(hesap, is);
    return mesajVer(hesap);
  },

  async mesajEkiYukle(_, dosya) {
    await yol(500);
    if (/hata/i.test(dosya.name)) throw new UlasilamadiHatasi('sunucu');
    return { id: 'ek-' + Date.now().toString(36), ad: dosya.name, boyut: dosya.size, foto: !/\.pdf$/i.test(dosya.name) };
  },

  mesajEkiAc: async () => null,

  async haftamOku({ kullaniciAdi }) {
    await gunlukOku();
    return haftamKur(kullaniciAdi);
  },

  async haftamYaz({ kullaniciAdi }, is) {
    await yol(250);
    const once = haftamKur(kullaniciAdi);
    const v = haftayaUygula(once, is);
    for (const yer of ['bu', 'gelecek'] as const) if (v[yer] !== once[yer]) haftaYaz(kullaniciAdi, v[yer]);
    degistir((d) => Object.assign((d.hafta[kullaniciAdi] ??= yeniDefter()), { sinifYanlis: v.sinifYanlis, kitapYok: v.kitapYok }));
    return haftamKur(kullaniciAdi);
  },

  async ilkHaftaKarari(_, id, karar) {
    await yol(300);
    degistir((d) => {
      const k = d.hafta[id];
      if (karar === 'sinifKalsin') k.sinifYanlis = false;
      else if (!k.sinifYanlis) k.okundu = true;
    });
    return programKur(id);
  },

  async programListesi() {
    const d = await gunlukOku();
    const hafta = programHaftasi(bugunTarihi());
    const kayit = (id: string) => d.programlar[programAnahtari(id, hafta)];
    const kisiler = PROGRAM_KISILERI.filter((k) => !kayit(k.id)?.gonderildi).map((k) => {
      const defter = d.hafta[k.id];
      if (defter?.ilkKez && !defter.okundu) return { ...k, not: haftaKur(k.id, hafta).yanit ? 'Günlerini gönderdi' : 'Günlerini bekliyor' };
      return kayit(k.id) ? { ...k, not: 'Taslağın duruyor' } : k;
    });
    return { hafta, toplam: 34 - PROGRAM_KISILERI.length + kisiler.length, kisiler };
  },

  async programOku(_, id) {
    await gunlukOku();
    return programKur(id);
  },

  async programKaydet(_, id, hafta, taslak) {
    await yol(250);
    let t = kocunHaftasi(id, hafta, taslak);
    const b = programKur(id);
    if (b.gonderim && b.hafta === hafta && !ayniGunler(t.gunler, taslak.gunler)) t = gunlereUydur(b, t).taslak;
    // Taslakta eski günler kalır, okununca öneri yeni günlere göre kurulur.
    programYaz(id, hafta, (k) => ({ ...k, taslak: b.gonderim ? t : taslak }));
  },

  async programGonder(_, id, hafta, taslak) {
    await yol(500);
    const b = programKur(id);
    if (b.ilkHafta?.bekliyor || b.durum !== 'hazir' || gonderEngeli(b, taslak)) throw new UlasilamadiHatasi('sunucu');
    // Öğrenci bu arada gününü değiştirdiyse görevler yeni günlere yerleşerek gider.
    const t = kocunHaftasi(id, hafta, taslak);
    programYaz(id, hafta, () => ({ taslak: ayniGunler(t.gunler, taslak.gunler) ? t : gunlereUydur(b, t).taslak, gonderildi: new Date().toISOString() }));
    if (oku().kamplar) kamplariDegistir((l) => l.map((k) => (k.ogrenciId === id ? { ...k, yeni: undefined } : k)));
    return programKur(id);
  },

  async programGeriCek(_, id, hafta) {
    await yol(400);
    if (programKur(id).gonderim?.geriAlinir) programYaz(id, hafta, (k) => ({ taslak: k!.taslak }));
    return programKur(id);
  },

  async kampVerisi() {
    await gunlukOku();
    return kampKurVerisi();
  },

  async videolariGetir(_, nereden) {
    await yol(900);
    if ('kayitli' in nereden) return LISTELER[nereden.kayitli as 'mat'];
    if (/gizli/i.test(nereden.baglanti)) return null;
    if (/hata/i.test(nereden.baglanti)) throw new UlasilamadiHatasi('sunucu');
    return LISTELER[baglantiTuru(nereden.baglanti) === 'liste' ? 'fen' : 'tek'];
  },

  async kampKur(_, yeni) {
    await yol(500);
    const v = kampKurVerisi();
    const o = v.ogrenciler.find((x) => x.id === yeni.ogrenciId)!;
    const h = hesapla(v.ayar, o, yeni.videolar, { basla: o.ilkHafta, tempo: yeni.tempo, hiz: yeni.hiz, oburleri: oburleri(v, o.id) });
    if (!h || h.enGec >= v.ayar.sinav) throw new UlasilamadiHatasi('sunucu');
    const id = 'k' + Date.now();
    return { id, veri: kamplariDegistir((l) => [...l, { ...yeni, id, basla: o.ilkHafta, ilk: h.bitis, enGec: h.enGec, neden: 'Program yenilendi', yeni: true }]) };
  },

  async kampSil(_, id) {
    await yol(300);
    return kamplariDegistir((l) => l.filter((k) => k.id !== id || !k.yeni));
  },

  async kampYaz(_, kamp, mesaj) {
    await yol(300);
    if (mesaj) mesajIsle(KOC, { tur: 'gonder', yazisma: kamp.ogrenciId, id: `k-${kamp.id}-${kamp.soruldu}`, an: 0, yazi: mesaj });
    return kamplariDegistir((l) => l.map((k) => (k.id === kamp.id ? { ...kamp, ilk: k.ilk } : k)));
  },

  async kitaplarOku({ kullaniciAdi }) {
    await gunlukOku();
    return kitaplarVer(kullaniciAdi);
  },

  async kitapYaz({ kullaniciAdi }, is) {
    await yol(250);
    kitapDegistir(kullaniciAdi, (v) => uygula(v, is));
    // Programdaki testse o günün görevi de işaretlenir.
    if (is.tur !== 'test' && is.tur !== 'geri') return kitaplarVer(kullaniciAdi);
    const konu = is.tur === 'test' ? is.konu : is.konu.ad;
    const gorev = bugunKur(kullaniciAdi).program?.gorevler.find((g) => g.test?.konu === konu && (is.tur === 'geri' || g.test.no === is.no));
    const kitap = kitaplarVer(kullaniciAdi).kitaplar.find((k) => k.id === is.kitap);
    if (gorev && kitap?.tur === 'ana') {
      const t = kitap.konular.find((c) => c.ad === konu)?.testler.find((x) => x.no === gorev.test!.no);
      degistir((d) => {
        const anahtar = kullaniciAdi + '|' + bugunTarihi();
        const gun = { ...d.isaretler[anahtar] };
        if (t?.durum === 'cozuldu') gun[gorev.id] = { durum: 'yapildi', yanlis: t.yanlis, bos: gorev.soru! - t.dogru! - t.yanlis! };
        else if (t?.durum === 'bekliyor' || t?.durum === 'once') gun[gorev.id] = { durum: 'yapildi' };
        else if (t?.durum !== 'yarim') delete gun[gorev.id];
        d.isaretler[anahtar] = gun;
      });
    }
    return kitaplarVer(kullaniciAdi);
  },

  async topluIsler() {
    await gunlukOku();
    return topluVer();
  },

  async topluYaz(_, is) {
    await yol(250);
    if (is.tur === 'sor')
      for (const m of is.mesajlar) {
        const y = mesajKaydi().yazismalar.find((x) => x.ogrenciId === m.ogrenciId && !x.veli);
        if (y) mesajIsle(KOC, { tur: 'gonder', yazisma: y.id, id: m.id, an: Date.now(), yazi: m.yazi });
      }
    degistir((d) => topluUygula((d.toplu ??= bosToplu()), is, bugunTarihi()));
    return topluVer();
  },

  async kocKitaplari() {
    await gunlukOku();
    return kocKitapVer();
  },

  async kocKitapYaz(_, is) {
    await yol(300);
    const id = 'g' + Date.now();
    const { ogrenciler, raf } = kocUygula(kocKitapVer(), is, 'r' + Date.now());
    const kitap = { ogrenciler, raf };
    degistir((d) => {
      d.kitapGeri = { id, onceki: d.kitap, sonraki: JSON.stringify(kitap) };
      d.kitap = kitap;
    });
    return { veri: kocKitapVer(), geri: id };
  },

  async kitapGeriAl(_, geri) {
    await yol(300);
    const { kitapGeri, kitap } = oku();
    // Bu arada öğrenci yazdıysa geri alma onun yazdığını silerdi.
    if (kitapGeri?.id !== geri || JSON.stringify(kitap) !== kitapGeri.sonraki) throw new UlasilamadiHatasi('sunucu');
    degistir((d) => {
      d.kitap = kitapGeri.onceki;
      d.kitapGeri = undefined;
    });
    return kocKitapVer();
  },

  async excelOku(_, dosya, { ders }) {
    await yol(900);
    return /hata/i.test(dosya.name) ? null : ornekExcel(ders);
  },

  async yenidenDogrula() {
    await yol(300);
    return true;
  },

  async yoklamaOku() {
    await yol(300);
    if (oku().hal === 'kilithata') {
      degistir((d) => (d.hal = 'normal'));
      throw new UlasilamadiHatasi('sunucu');
    }
    return [...Object.entries(oku().yoklama ?? {}).map(([id, k]) => yanitKur(`yoklama-${id}-${k.an}`, ONCEKI_YOKLAMA[id] ?? [], k.yanit)), ...YOKLAMA_YANITLARI];
  },

  async yoklamaYanitim({ kullaniciAdi }) {
    await yol(250);
    return yoklamaKaydi(kullaniciAdi)?.yanit ?? null;
  },

  async yoklamaGonder({ kullaniciAdi }, yanit) {
    await yol(400);
    if (oku().hal === 'yoklamahata') {
      degistir((d) => (d.hal = 'normal'));
      throw new UlasilamadiHatasi('sunucu');
    }
    const eski = yoklamaKaydi(kullaniciAdi);
    if (eski?.okundu) return false;
    degistir((d) => (d.yoklama = { ...d.yoklama, [kullaniciAdi]: { hafta: haftasi(bugunTarihi()), yanit, an: Date.now(), degisti: !!eski } }));
    return true;
  },

  async yonetimVerisi() {
    await gunlukOku();
    return yonetimKaydi();
  },

  async yonetimIsi(_, is, kod) {
    await yol(300);
    const veri = yonetimKaydi();
    const gerek = kodGerekir(veri, is);
    if (kod !== undefined) {
      if (!/^\d{6}$/.test(kod) || kod === '000000') return { hal: 'kod', her: gerek === 'her', uymadi: true };
      kodAni = Date.now();
    }
    try {
      if (is.tur === 'geriAl') {
        const once = oku().yonetim?.once;
        if (!once) return { hal: 'red', neden: 'Artık geri alınamıyor.' };
        const geri = geriAl(veri, once, saatYaz());
        yonetimYaz(geri);
        return { hal: 'tamam', sonuc: { mesaj: 'Geri alındı.' }, veri: geri };
      }
      if (is.tur === 'veliArama') {
        const id = veri.hesaplar.find((h) => h.id === is.id)!.kul!;
        const s = aramaIsle(guveni(id), is.ne, simdiki(), is.sayi);
        guvenYaz(id, s.guven);
        if (s.kayit) yonetimYaz(kayitEkle(veri, saatYaz(), is.id, s.kayit));
        return { hal: 'tamam', sonuc: { mesaj: s.mesaj, arama: s.hal }, veri: yonetimKaydi() };
      }
      // Eksik iş için kod sorulmaz.
      const s = yonet(veri, is, { saat: saatYaz(), rastgele, kod: altiHane });
      if (kod === undefined && (gerek === 'her' || (gerek === 'on' && Date.now() - kodAni > 600_000))) return { hal: 'kod', her: gerek === 'her' };
      yonetimYaz(s.veri, s.sonuc.geriAlinir ? veri : undefined);
      const ogr = 'id' in is ? veri.hesaplar.find((h) => h.id === is.id && h.tur === 'ogrenci')?.kul : undefined;
      if (ogr && s.sonuc.kod) degistir((d) => (d.kodlar = { ...d.kodlar, [ogr]: s.sonuc.kod! }));
      if (ogr === DAVETLER['ogrenci-kod'].kullaniciAdi && is.tur === 'baglanti') {
        // Yeni bağlantıda eski kod işlemez.
        degistir((d) => { delete d.kodlar?.[ogr]; delete d.davetler['ogrenci-kod']; });
        s.sonuc.link = 'davet/ogrenci-kod';
      }
      const kul = is.tur === 'baglanti' && veri.hesaplar.find((h) => h.id === is.id && h.tur === 'veli')?.kul;
      if (kul === DAVETLER['veli-yenileme'].kullaniciAdi) {
        degistir((d) => delete d.davetler['veli-yenileme']);
        s.sonuc.link = 'davet/veli-yenileme';
      }
      return { hal: 'tamam', ...s };
    } catch (e) {
      if (e instanceof KuralHatasi) return { hal: 'red', neden: e.message };
      throw e;
    }
  },

  async paketleriGor(link) {
    await yol(250);
    const v = yonetimKaydi();
    return { paketler: acikPaketler(v.paketler, link), donusGunu: donusGunu(v, { ...v.istekler[0], geldi: v.tarih }) };
  },

  async bilgiIste(f) {
    await yol(400);
    const v = yonetimKaydi();
    if (formEksigi(f)) throw new Error(formEksigi(f));
    const silKodu = rastgele();
    const sinif = f.sinif === 'Mezun' ? 'Mezun' : `${f.sinif}. sınıf`;
    yonetimYaz({ ...v, istekler: [...v.istekler, { id: rastgele(), ad: f.ad.trim(), kim: f.kim, sinif, ...iletisim(f.iletisim)!, geldi: v.tarih, durum: 'Yeni', tanitim: f.tanitim, silKodu }] });
    return silKodu;
  },

  async bilgiSil(kod) {
    await yol(300);
    const v = yonetimKaydi();
    yonetimYaz({ ...v, istekler: v.istekler.filter((i) => i.silKodu !== kod) });
  },

  async onaySayfasi(link) {
    await yol(250);
    const u = yonetimKaydi().uniteler.find((x) => x.gonder?.link === link);
    return u ? { kim: u.gonder!.kim, unite: { ad: u.ad, ders: u.ders, kaynak: u.kaynak, esleme: u.esleme, kalkan: u.kalkan, konular: u.konular.map(({ ad, eski }) => ({ ad, eski })) } } : null;
  },

  async onayGonder(link, yanit) {
    await yol(400);
    try {
      yonetimYaz(ogretmenOnayi(yonetimKaydi(), link, yanit, saatYaz()));
      return true;
    } catch (e) {
      if (e instanceof KuralHatasi) return false;
      throw e;
    }
  },

  async izinYaz(_, sure) {
    await yol(300);
    izinKur(sure);
  },
};

/** Yalnızca deneme sayfasının düğmeleri. */
export const denemeAyari = {
  halSec: (hal: DenemeHali) => degistir((d) => (d.hal = hal)),
  /** O haftanın programı gönderilmiş ve ilk gününe başlanmış olsun. */
  haftaBasladi(id: string, basladi = true) {
    const b = programTemeli(id, bugunTarihi());
    const t = yeniTaslak(b);
    const taslak = { ...t, kararVerildi: true, gorevler: b.bekleyen ? [...t.gorevler, b.bekleyen.gorev] : t.gorevler };
    const ilk = Math.min(...taslak.gorevler.map((x) => x.gun));
    programYaz(id, b.hafta, () => ({ taslak, gonderildi: new Date().toISOString(), baslayan: basladi ? taslak.gorevler.filter((x) => x.gun === ilk).map((x) => x.id) : [] }));
  },
  /** Program ve başlangıç yanıtları silinir, öğrenci alışılmış hâline döner. */
  /** bos: hiç kamp yok. */
  kampSifirla: (bos = false) => degistir((d) => (d.kamplar = bos ? [] : undefined)),
  /** bos: öğrencilerin kitabı ve kütüphane yok. */
  kitapSifirla: (bos = false) => degistir((d) => {
    d.kitap = bos ? { ogrenciler: ornekOgrenciler(bugunTarihi()).map((o) => ({ ...o, kitaplar: [], onay: [], sor: [], eskiKitap: undefined })), raf: [] } : undefined;
    d.isaretler = {};
  }),
  /** yeni: Elif Naz'ın velisine daha açılmamış yeni denemesi de olsun. koctan: onu koçu yüklemiş olsun. */
  sinavSifirla: (hal?: 'yeni' | 'bos' | 'koctan') => degistir((d) => {
    d.karne = bos().karne;
    d.alanlar = undefined;
    d.sinav = hal === 'bos' ? { 'elif.n27': { sinavlar: [], islendi: [] } } : {};
    if (hal === 'yeni') d.sinav['elif.n27'] = { islendi: [], sinavlar: [...sinavKaydi('elif.n27', true).sinavlar, yeniSinav(bugunTarihi(), new Date().toISOString())] };
    if (hal === 'koctan') {
      const an = new Date().toISOString();
      const v = { dersler: DERSLER, goturme: SINAV_AYARI.goturme };
      d.karne.dosya = dosyaUygula(v, dosyaKur(v, ornekSayfalar(), KARNE_KISILERI, an), { tur: 'kaydet' }, an);
      d.sinav['elif.n27'] = { islendi: [], sinavlar: koctanEkle('elif.n27', sinavKaydi('elif.n27', true).sinavlar, d.karne, d.karne.dosya.sayfalar[0], an) };
      d.karne.onceki['elif.n27'] = null;
    }
  }),
  /** gonderildi: Kerem yanıtladı, koçu daha okumadı. */
  yoklamaSifirla: (hal?: 'gonderildi' | KocIzni) => {
    const yanit = hal === 'gonderildi' || hal === 'bugun';
    degistir((d) => (d.yoklama = yanit ? { 'kerem.a27': { hafta: haftasi(bugunTarihi()), yanit: [4, 7, 5, null], an: Date.now() - 600_000 } } : {}));
    izinKur(hal === 'bugun' || hal === 'hafta' ? hal : null);
  },
  /** Kart her gün açık, koç izinli değil. Gönderilmiş yanıt kalır ki koçta görülebilsin. */
  yoklamaAc: () => degistir((d) => {
    d.yoklamaAcik = true;
    d.izin = undefined;
  }),
  yonetimSifirla: () => degistir((d) => (d.yonetim = undefined)),
  /** Sevgi Hanım'ın şifre yenilemesinin hâlleri. */
  guvenKur(hal?: 'istek' | 'kisitli' | 'aranacak' | 'acildi' | 'bildirdi' | 'degisti' | 'istemedi' | 'cihaz') {
    const once = (dk: number) => new Date(Date.now() - dk * 60_000).toISOString();
    const istekli = baglantiIste(yeniGuven(), once(90));
    const yeni = sifreYenilendi(istekli, hal === 'degisti' || hal === 'cihaz' ? 'cihaz' : 'baglanti', once(40));
    const g = { istek: istekli, kisitli: yeni, degisti: yeni, cihaz: yeni, aranacak: aramaIste(yeni, '4821'), acildi: aramaIsle(aramaIste(yeni, '4821'), 'dogrula', once(5), '4821').guven, bildirdi: degistirmedim(yeni, once(20)), istemedi: istemedim(istekli, once(20)) };
    degistir((d) => {
      d.guven = hal ? { 'sevgi.v27': g[hal] } : undefined;
      delete d.sayaclar.yedek;
      d.izinsiz = undefined;
      d.yetiskin = undefined;
      for (const k of ['veli-yenileme', 'veli-kullanilmis']) {
        delete d.davetler[k];
        delete d.davetYanlis[k];
      }
      d.koc = {};
    });
    return hal && hal !== 'degisti' ? g[hal].surum : 0;
  },
  /** Öğretmenin onay bağlantısı hazır. */
  ogretmenBaglantisi() {
    const { veri } = yonet(yonetimOrnegi(bugunTarihi()), { tur: 'uniteGonder', id: 'fen7', kim: 'Ayla Öğretmen' }, { saat: saatYaz(), rastgele, kod: altiHane });
    yonetimYaz(veri);
    return veri.uniteler[0].gonder!.link;
  },
  randevuSifirla: (hal?: RandevuHali) => degistir((d) => (d.randevu = ornekRandevular(Date.now(), hal))),
  mesajSifirla: (hal?: MesajHali) => degistir((d) => (d.mesaj = mesajKur(hal))),
  topluSifirla: () => degistir((d) => delete d.toplu),
  programSil: () => degistir((d) => Object.assign(d, { programlar: {}, hafta: {} })),
  /** Öğrenci alışılmış haftasına döner. */
  /** Bu öğrenci 18 yaşını doldurmuş, yoklamaya daha izin vermemiş. */
  yetiskinKur: (id: string) => degistir((d) => { d.yetiskin = { id, gorur: false }; d.izinsiz = { [id]: { yoklama: true } }; }),
  haftaSil: (id: string) => degistir((d) => {
    if (d.hafta[id]?.ilkKez) d.kitap = undefined;
    delete d.hafta[id];
  }),
  /** İlk kez giriyor, kitabı da yok. gonderdi: günlerini göndermiş olsun. */
  ilkHaftaAc(id: string, gonderdi?: { gunler?: GunHali[]; sinifYanlis?: boolean }) {
    kitapDegistir(id, (v) => ({ ...v, kitaplar: [], onay: [], sor: [] }));
    degistir((d) => {
      d.programlar = {};
      d.hafta[id] = { ...yeniDefter(), ilkKez: true, sinifYanlis: gonderdi?.sinifYanlis };
    });
    if (gonderdi) haftaYaz(id, { ...haftaKur(id, programHaftasi(bugunTarihi())), yanit: 'boyle', ...(gonderdi.gunler && { gunler: gonderdi.gunler }) });
  },
  /** Kart bugün de açık. */
  haftaKartiAc(id: string, gunler?: GunHali[]) {
    denemeAyari.haftaSil(id);
    degistir((d) => {
      d.haftaKarti = true;
      d.programlar = {};
      if (gunler) d.hafta[id] = { haftalar: { [haftasi(bugunTarihi())]: { gunler } } };
    });
  },
  /** Bu haftası ve geçen haftası verilen günlerle geçmiş olsun. */
  ikiHafta: (id: string, gunler: GunHali[]) => degistir((d) => {
    const pazartesi = haftasi(bugunTarihi());
    d.programlar = {};
    d.hafta = { [id]: { haftalar: { [gunEkle(pazartesi, -7)]: { gunler }, [pazartesi]: { gunler } } } };
  }),
  kocOnayla: (kullaniciAdi: string) => degistir((d) => (d.onayBekleyen = d.onayBekleyen.filter((k) => k !== kullaniciAdi))),
};
