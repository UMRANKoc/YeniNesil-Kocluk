import { adUyar, kucuk, kullaniciAdiDuzelt, soruEki } from '../ortak/metin';
import { dersNeti, netYaz, toplamNet } from '../ortak/net';
import type { KarneDosyasi, KarneKazanimi, KarneKisisi, KarneSayfasi, KocKarneIsi, KocKarneVerisi, OkunanKarne, OkunanSayilar, Sinav } from '../servis';
import { dersi, kacan, type B } from './mantik';

// Karne okuma kuralları: metinden sayı çıkarma, denetim, öğrenci eşleştirme, kazanım bağlama.

/** Karnede yazan kişi. Okul numarası yalnız eşleştirmede kullanılır, kaydedilmez. */
export interface OkunanKisi {
  ad: string;
  sinif?: string;
  okulNo?: string;
}

const sayi = (s: string | undefined) => (s && /^-?\d+([.,]\d+)?$/.test(s) ? Number(s.replace(',', '.')) : undefined);

/**
 * PDF'ten çıkan yazıyı okur. Yalnız aranan satırlar alınır: TC kimlik no ve sıralama
 * satırları hiçbir alana girmez. Okunamayan sayı boş kalır.
 * null: yazıda deneme sonucu yok.
 */
export function karneCoz(b: B, metin: string): { karne: OkunanKarne; kisi: OkunanKisi } | null {
  const satirlar = metin.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
  const alan = (ad: RegExp) => satirlar.map((s) => ad.exec(s)?.[1]?.trim()).find(Boolean);
  const [g, a, y] = (alan(/^tarih\s*:\s*(\d{1,2}\.\d{1,2}\.\d{4})/i) ?? '').split('.');
  const dersler: Record<string, OkunanSayilar> = {};
  for (const d of b.dersler) {
    const satir = satirlar.find((s) => kucuk(s).startsWith(kucuk(d.ad) + ' ') && !s.includes('|'));
    const h = satir?.slice(d.ad.length).trim().split(/\s+/);
    // Soru, doğru, yanlış, boş, net
    if (h?.length === 5) dersler[d.ad] = { dogru: sayi(h[1]), yanlis: sayi(h[2]), bos: sayi(h[3]), net: sayi(h[4]) };
  }
  const kisi: OkunanKisi = { ad: alan(/^ad soyad\s*:\s*(.+)$/i) ?? '', sinif: alan(/^sınıf\s*:\s*(\S+)$/i), okulNo: alan(/^okul no\s*:\s*(\d+)$/i) };
  if (!Object.keys(dersler).length && !kisi.ad) return null;
  const kazanimlar = satirlar.flatMap((s): KarneKazanimi[] => {
    const [ders, cumle, kac] = s.split('|').map((x) => x.trim());
    const [yanlis, bos] = (kac ?? '').split(/\s+/).map(sayi);
    return cumle && yanlis !== undefined && bos !== undefined && b.dersler.some((d) => d.ad === ders) ? [{ ders, cumle, yanlis, bos }] : [];
  });
  return {
    kisi,
    karne: {
      yayin: alan(/^yayın\s*:\s*(.+)$/i) ?? '',
      ad: alan(/^deneme\s*:\s*(.+)$/i) ?? '',
      tarih: y ? `${y}-${a.padStart(2, '0')}-${g.padStart(2, '0')}` : '',
      dersler,
      toplam: sayi(satirlar.find((s) => /^toplam\s/i.test(s))?.split(/\s+/).at(-1)),
      kazanimlar,
    },
  };
}

// --- Sayılar

/** eksik: okunamadı. fazla: soru sayısını aşıyor. tutmuyor: karnedeki doğru ya da net farklı. */
export type SayiSorunu = '' | 'eksik' | 'fazla' | 'tutmuyor';

/** Yazılan yanlış ve boş, karnedeki doğru ve netle birlikte tutmalı: net tek başına yetmez. */
export function dersSorunu(b: B, ad: string, karne: OkunanSayilar | undefined, yazilan: [number, number] | undefined): SayiSorunu {
  if (!yazilan) return 'eksik';
  const [y, bos] = yazilan;
  const { soru } = dersi(b, ad);
  if (y + bos > soru) return 'fazla';
  if (karne?.dogru !== undefined && karne.dogru !== soru - y - bos) return 'tutmuyor';
  if (karne?.net !== undefined && Math.abs(karne.net - dersNeti(b, ad, yazilan)) > 0.01 + 1e-9) return 'tutmuyor';
  return '';
}
export const toplamTutuyor = (b: B, k: OkunanKarne, d: Sinav['dersler']) => k.toplam === undefined || Math.abs(k.toplam - toplamNet(b, d)) <= 0.05 + 1e-9;

export const okunanSayi = ({ yanlis, bos }: OkunanSayilar = {}): [number, number] | undefined => (yanlis === undefined || bos === undefined ? undefined : [yanlis, bos]);
/** "11 doğru, ? yanlış, 3 boş, 9,00 net" */
export const kesit = ({ dogru, yanlis, bos, net }: OkunanSayilar = {}) =>
  `${dogru ?? '?'} doğru, ${yanlis ?? '?'} yanlış, ${bos ?? '?'} boş, ${net === undefined ? '?' : netYaz(net)} net`;

// --- Kazanımlar

export const kazanimAnahtari = (yayin: string, k: Pick<KarneKazanimi, 'ders' | 'cumle'>) => [yayin, k.ders, k.cumle].map(kucuk).join('|');

const YUMUSAK: Record<string, string> = { ç: 'c', k: 'ğ', p: 'b', t: 'd' };

/** Önce koçun bağı, yoksa cümlede adı geçen tek konu. İkisi de yoksa koç bağlar. */
export function konuBul(b: B, baglar: Record<string, string | null>, yayin: string, k: KarneKazanimi): string | undefined {
  const bag = baglar[kazanimAnahtari(yayin, k)];
  if (bag !== undefined) return bag ?? undefined;
  const cumle = kucuk(k.cumle);
  const gecen = dersi(b, k.ders).konular.filter((ad) => {
    const s = kucuk(ad);
    return cumle.includes(s) || (YUMUSAK[s.at(-1)!] && cumle.includes(s.slice(0, -1) + YUMUSAK[s.at(-1)!]));
  });
  return gecen.length === 1 ? gecen[0] : undefined;
}
export const kazanimBagla = (b: B, baglar: Record<string, string | null>, k: OkunanKarne): OkunanKarne => ({ ...k, kazanimlar: k.kazanimlar.map((x) => ({ ...x, konu: konuBul(b, baglar, k.yayin, x) })) });

// --- Öğrenci eşleştirme

/** "Z. KAYA" hem Zeynep hem Zehra Kaya olabilir. */
function adOlabilir(yazan: string, kayitli: string) {
  const [y, k] = [yazan, kayitli].map((s) => kullaniciAdiDuzelt(s).split(/\s+/));
  if (y.some((p) => p.endsWith('.'))) return y.at(-1) === k.at(-1) && y.slice(0, -1).every((p, i) => k[i]?.startsWith(p.replace('.', '')));
  return adUyar(yazan, kayitli);
}

/** Ad, soyad ve sınıf birlikte tek öğrenciyi gösterirse eşleşir. Şüphede koça sorulur. */
export function eslestir(o: OkunanKisi, ogrenciler: (KarneKisisi & { okulNo?: string })[]): Pick<KarneSayfasi, 'kisi' | 'adaylar' | 'neden'> {
  const uyan = ogrenciler.filter((x) => adOlabilir(o.ad, x.ad));
  const sinifta = o.sinif ? uyan.filter((x) => x.sinif === o.sinif) : uyan;
  const l = sinifta.length ? sinifta : uyan;
  const adaylar = l.map((x) => x.id);
  if (!l.length) return { adaylar, neden: 'Bu adda öğrencin yok' };
  if (l.length > 1) return { adaylar, neden: o.sinif && new Set(l.map((x) => x.ad)).size > 1 ? l.map((x) => soruEki(x.ad.split(' ')[0])).join(', ') + '?' : `Aynı adda ${l.length === 2 ? 'iki' : l.length} öğrenci var${o.sinif ? '' : ', karnede sınıf yazmıyor'}` };
  if (!o.sinif) return { adaylar, neden: 'Karnede sınıf yazmıyor' };
  if (l[0].sinif !== o.sinif) return { adaylar, neden: `Karnede sınıfı ${o.sinif}, sende ${l[0].sinif}` };
  if (o.okulNo && l[0].okulNo && o.okulNo !== l[0].okulNo) return { adaylar, neden: 'Karnedeki okul numarası farklı' };
  return { kisi: l[0].id, adaylar };
}

/** Dosyadaki sayfalardan karneler. Bir kişiye iki karne düşerse ikisi de sorulur. */
export function dosyaKur(b: B, metinler: string[], ogrenciler: (KarneKisisi & { okulNo?: string })[], an: string): KarneDosyasi {
  const sayfalar = metinler.flatMap((m, i): KarneSayfasi[] => {
    const c = karneCoz(b, m);
    return c ? [{ id: 's' + i, yazan: [c.kisi.ad, c.kisi.sinif].filter(Boolean).join(' · '), okunan: c.karne, ...eslestir(c.kisi, ogrenciler) }] : [];
  });
  return {
    yuklendi: an,
    kayitlar: [],
    sayfalar: sayfalar.map((s) => (s.kisi && sayfalar.filter((x) => x.kisi === s.kisi).length > 1 ? { ...s, kisi: undefined, neden: 'Bu öğrenciye iki karne düştü' } : s)),
  };
}

// --- Koçun kararları

/** kisi ve sayi karar bekler. elle: sayfa okunamadı, sayıları koç yazar. */
export type SayfaDurumu = 'ayrildi' | 'kisi' | 'elle' | 'sayi' | 'hazir';

export function sayfaDersleri(b: B, s: KarneSayfasi): Sinav['dersler'] | undefined {
  if (s.yazilan) return s.yazilan;
  const l = b.dersler.map((d) => [d.ad, okunanSayi(s.okunan.dersler[d.ad])] as const);
  return l.every((x) => x[1]) ? Object.fromEntries(l as [string, [number, number]][]) : undefined;
}
export const sorunluDersler = (b: B, s: KarneSayfasi) =>
  b.dersler.filter((d) => dersSorunu(b, d.ad, s.okunan.dersler[d.ad], s.yazilan?.[d.ad] ?? okunanSayi(s.okunan.dersler[d.ad]))).map((d) => d.ad);

export function sayfaDurumu(b: B, s: KarneSayfasi): SayfaDurumu {
  if (s.ayrildi) return 'ayrildi';
  if (!s.kisi) return 'kisi';
  if (!Object.keys(s.okunan.dersler).length && !s.yazilan) return 'elle';
  const d = sayfaDersleri(b, s);
  if (!d) return 'sayi';
  return s.boyle || (!sorunluDersler(b, s).length && toplamTutuyor(b, s.okunan, d)) ? 'hazir' : 'sayi';
}

export const kayitliMi = (d: KarneDosyasi, sayfa: string) => d.kayitlar.some((k) => k.sayfalar.includes(sayfa));

/** Konusu bulunamayan kazanımlar, kaç karnede geçtiğiyle. */
export function konusuzKazanimlar(v: Pick<KocKarneVerisi, 'dersler' | 'goturme' | 'baglar' | 'dosya'>) {
  const l = new Map<string, { anahtar: string; ders: string; cumle: string; kac: number }>();
  for (const { okunan } of v.dosya?.sayfalar ?? [])
    for (const k of okunan.kazanimlar) {
      const anahtar = kazanimAnahtari(okunan.yayin, k);
      if (v.baglar[anahtar] === undefined && konuBul(v, {}, okunan.yayin, k)) continue;
      const x = l.get(anahtar) ?? { anahtar, ders: k.ders, cumle: k.cumle, kac: 0 };
      l.set(anahtar, { ...x, kac: x.kac + 1 });
    }
  return [...l.values()].sort((a, b) => b.kac - a.kac);
}

/** Bekleyen kalmayıp hepsi kaydedilince dosya silinir. */
export const dosyaBitti = (b: B, d: KarneDosyasi) => d.sayfalar.every((s) => sayfaDurumu(b, s) === 'hazir' && kayitliMi(d, s.id));

/** Koçun dosyadaki kararı. İtiraz ve notlar sunucuda öğrencinin kaydına işlenir. */
export function dosyaUygula(b: B, d: KarneDosyasi, is: KocKarneIsi, an: string): KarneDosyasi {
  const degis = (id: string, f: (s: KarneSayfasi) => KarneSayfasi) => ({ ...d, sayfalar: d.sayfalar.map((s) => (s.id === id ? f(s) : s)) });
  const cikar = (kayitlar: KarneDosyasi['kayitlar'], id: string) => kayitlar.map((k) => ({ ...k, sayfalar: k.sayfalar.filter((x) => x !== id) })).filter((k) => k.sayfalar.length);
  switch (is.tur) {
    case 'kisi':
      // Başka karnesi olan öğrenciye ikinci karne yazılmaz.
      if (d.sayfalar.some((s) => s.id !== is.sayfa && s.kisi === is.kisi && !s.ayrildi)) return d;
      return degis(is.sayfa, (s) => ({ ...s, kisi: is.kisi, cozuldu: true }));
    case 'sayi':
      if (Object.keys(is.dersler).some((ad) => kacan(is.dersler, ad) > dersi(b, ad).soru)) return d;
      return degis(is.sayfa, (s) => ({ ...s, yazilan: is.dersler, boyle: is.boyle, istendi: undefined, cozuldu: true }));
    case 'iste':
      return degis(is.sayfa, (s) => ({ ...s, istendi: true }));
    case 'ayir': {
      const kalan = { ...d, kayitlar: cikar(d.kayitlar, is.sayfa) };
      return {
        ...kalan,
        sayfalar: d.sayfalar.map((s) => {
          if (s.id !== is.sayfa) return s;
          if (!s.cozuldu) return { ...s, ayrildi: true };
          // Verilen karar kalkar, sorusu yeniden açılır.
          return { ...s, cozuldu: undefined, yazilan: undefined, boyle: undefined, kisi: s.neden ? undefined : s.kisi };
        }),
      };
    }
    case 'geriKoy':
      return degis(is.sayfa, (s) => ({ ...s, ayrildi: undefined }));
    case 'kaydet': {
      const sayfalar = d.sayfalar.filter((s) => sayfaDurumu(b, s) === 'hazir' && !kayitliMi(d, s.id)).map((s) => s.id);
      return sayfalar.length ? { ...d, kayitlar: [...d.kayitlar, { an, sayfalar }] } : d;
    }
    case 'sonKaydiGeri':
      return { ...d, kayitlar: d.kayitlar.slice(0, -1) };
    default:
      return d;
  }
}

/** Kaydedilen karnenin öğrencide görünen hâli. */
export function sayfadanSinav(b: B, baglar: Record<string, string | null>, s: KarneSayfasi, id: string): Pick<Sinav, 'id' | 'yayin' | 'ad' | 'tarih' | 'kapsam' | 'dersler' | 'kazanimlar' | 'boyle'> {
  const { yayin, ad, tarih, kazanimlar } = kazanimBagla(b, baglar, s.okunan);
  return { id, yayin, ad, tarih, kapsam: 'tam', dersler: sayfaDersleri(b, s)!, kazanimlar, boyle: s.boyle };
}
