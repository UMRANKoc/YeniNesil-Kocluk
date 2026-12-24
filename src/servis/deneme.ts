import { kalici } from '../ortak/depo';
import { adUyar, kullaniciAdiDuzelt } from '../ortak/metin';
import { bugunTarihi, saatYaz } from '../ortak/tarih';
import { elifOnayi, GORUSMELER, satirlar, TOPLU, YOKLAMA_YANITLARI, YOKLAMALAR } from './denemeKoc';
import { DAVETLER, HESAPLAR } from './denemeVerisi';
import { UlasilamadiHatasi, type Bekleme, type BugunVerisi, type Isaretler, type KocIsareti, type Servis } from './tipler';

// Uydurma sunucu. Durumu bu tarayıcıda tutar, dışarıya hiçbir şey göndermez.
// Şifre hiçbir yere yazılmaz: 15 karakter ve üstü uyar, kısası uymaz.
// Koç kodu ve veli kodunda 000000 uymaz, diğer 6 haneli kodlar uyar.

export type DenemeHali = 'normal' | 'dinlenme' | 'programYok' | 'yukleniyor' | 'hata' | 'bos' | 'mesajsiz';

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
}

const ANAHTAR = 'deneme-sunucu';
const GUN = 24 * 60 * 60 * 1000;
const BEKLEME_DAKIKA = [1, 5, 15, 30];

const bos = (): Durum => ({ hal: 'normal', sayaclar: {}, davetler: {}, davetYanlis: {}, onayBekleyen: [], isaretler: {}, koc: {} });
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

function sinirla<T>(hangi: 'sifre' | 'kod', dogru: boolean, tamam: () => T) {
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

export const denemeServisi: Servis = {
  async girisYap(ad, sifre) {
    await yol(900);
    const kullaniciAdi = kullaniciAdiDuzelt(ad);
    const hesap = HESAPLAR[kullaniciAdi];
    return sinirla('sifre', !!hesap && [...sifre].length >= 15, () =>
      hesap.rol === 'koc'
        ? { tur: 'kod' as const, islem: kullaniciAdi }
        : { tur: 'tamam' as const, hesap: { kullaniciAdi, rol: hesap.rol } },
    );
  },

  async kodDogrula(islem, kod) {
    await yol();
    return sinirla('kod', /^\d{6}$/.test(kod) && kod !== '000000', () => ({
      tur: 'tamam' as const,
      hesap: { kullaniciAdi: islem, rol: HESAPLAR[islem].rol },
    }));
  },

  async yeniBaglantiIste() {
    await yol(900);
  },

  async cikisYap() {},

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
    const uydu =
      d.tur === 'veli'
        ? /^\d{6}$/.test(yazilan) && yazilan !== '000000'
        : d.tur === 'yenileme'
          ? kullaniciAdiDuzelt(yazilan) === d.kullaniciAdi
          : adUyar(yazilan, HESAPLAR[d.kullaniciAdi].ad);
    if (uydu) {
      degistir((s) => delete s.davetYanlis[davet]);
      return { tur: 'tamam', kullaniciAdi: d.kullaniciAdi, ogrenciAdi: 'Elif Naz', hitap: d.tur === 'veli' ? 'Sevgi Hanım' : '' };
    }
    const yanlis = (oku().davetYanlis[davet] ?? 0) + 1;
    const kapandi = yanlis >= (d.tur === 'veli' ? 5 : 3);
    degistir((s) => {
      s.davetYanlis[davet] = yanlis;
      if (kapandi) s.davetler[davet] = 'kapali';
    });
    return { tur: kapandi ? 'kapandi' : 'uymadi' };
  },

  async davetKapat(davet) {
    await yol(300);
    degistir((d) => (d.davetler[davet] = 'kapali'));
  },

  async veliOnayla(davet) {
    await yol(400);
    gecerliDavet(davet);
  },

  async sifreBelirle(davet) {
    await yol(900);
    const { tur, kullaniciAdi } = gecerliDavet(davet);
    degistir((d) => {
      d.davetler[davet] = 'kullanilmis';
      if (tur === 'ogrenci') d.onayBekleyen = [...new Set([...d.onayBekleyen, kullaniciAdi])];
    });
    return { kullaniciAdi, rol: HESAPLAR[kullaniciAdi].rol };
  },

  async bugunuGetir({ kullaniciAdi }) {
    const d = await gunlukOku();
    const h = HESAPLAR[kullaniciAdi];
    const tarih = bugunTarihi();
    const ortak = { tarih, yeniMesaj: !!h.yeniMesaj, gorusme: h.gorusme, isaretler: d.isaretler[kullaniciAdi + '|' + tarih] ?? {} };
    if (d.onayBekleyen.includes(kullaniciAdi)) return { ...ortak, durum: 'onayBekliyor' };
    if (d.hal === 'dinlenme' || d.hal === 'programYok') return { ...ortak, durum: d.hal };
    return { ...ortak, durum: 'hazir', program: h.program } satisfies BugunVerisi;
  },

  async isaretGonder({ kullaniciAdi }, tarih, gorevId, isaret) {
    await yol(250);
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
    let liste = satirlar(tarih);
    if (d.onayBekleyen.includes('elif.n27') || isaretler[elifOnayi.id]) liste.splice(liste.findIndex((s) => s.id === 'mert'), 0, elifOnayi);
    if (d.hal === 'bos') liste = liste.filter((s) => s.grup === 'uzun' || s.grup === 'bekleyen');
    if (d.hal === 'mesajsiz') degistir((s) => (s.hal = 'normal'));
    return {
      tarih,
      saat: saatYaz(),
      satirlar: liste.map((s) => (d.hal === 'mesajsiz' && s.is.tur === 'yanit' ? { ...s, sure: 'Son bilgi 11.05' } : s)),
      gorusmeler: GORUSMELER,
      yoklamalar: d.hal === 'bos' ? [] : YOKLAMALAR,
      toplu: TOPLU,
      topluEnEski: '3 iş günü',
      uzunKalan: 4,
      mesajlarEksik: d.hal === 'mesajsiz',
      ayar: { enCokOgrenci: 5, kilitDakika: 10 },
      isaretler,
    };
  },

  async kocIsaretGonder(_, tarih, satirId, isaret) {
    await yol(250);
    degistir((d) => {
      const gun = { ...d.koc[tarih] };
      if (isaret) gun[satirId] = isaret;
      else delete gun[satirId];
      d.koc[tarih] = gun;
      if (satirId === elifOnayi.id) d.onayBekleyen = isaret?.is === 'onayla' ? [] : ['elif.n27'];
    });
  },

  async yenidenDogrula() {
    await yol(300);
    return true;
  },

  async yoklamaOku() {
    await yol(300);
    return YOKLAMA_YANITLARI;
  },
};

/** Yalnızca deneme sayfasının düğmeleri. */
export const denemeAyari = {
  halSec: (hal: DenemeHali) => degistir((d) => (d.hal = hal)),
  kocOnayla: (kullaniciAdi: string) => degistir((d) => (d.onayBekleyen = d.onayBekleyen.filter((k) => k !== kullaniciAdi))),
};
