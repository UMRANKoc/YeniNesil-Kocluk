import type { SinavBilgisi, SinavSonucu } from '../servis';

// Net ve eğilim kuralları. Veli ve öğrenci ekranı aynı kuralı kullanır.

type B = Pick<SinavBilgisi, 'dersler' | 'goturme'>;
const ders = (b: B, ad: string) => b.dersler.find((d) => d.ad === ad)!;

/** "12,33". Eksi netler de olur. */
export const netYaz = (n: number) => (Math.round(n * 100) / 100).toFixed(2).replace('.', ',').replace('-', '−');

/** Kesirsiz toplanır, yuvarlama yalnız ekranda yapılır. */
const pay = (b: B, ad: string, [y, bos]: [number, number]) => (ders(b, ad).soru - y - bos) * b.goturme - y;
export const dersNeti = (b: B, ad: string, v: [number, number]) => pay(b, ad, v) / b.goturme;
export const toplamNet = (b: B, d: SinavSonucu['dersler']) => Object.entries(d).reduce((t, [ad, v]) => t + pay(b, ad, v), 0) / b.goturme;

export function sayimlar(b: B, d: SinavSonucu['dersler']) {
  const soru = Object.keys(d).reduce((t, ad) => t + ders(b, ad).soru, 0);
  const [yanlis, bos] = Object.values(d).reduce(([y, x], v) => [y + v[0], x + v[1]], [0, 0]);
  return { soru, yanlis, bos, dogru: soru - yanlis - bos };
}

export const tamMi = (b: B, x: SinavSonucu) => x.kapsam === 'tam' && b.dersler.every((d) => x.dersler[d.ad]);

/** "Yalnız sayısal", bir dersi çözülmediyse "5 ders". */
export function kapsamYazisi(b: B, x: SinavSonucu) {
  const adlar = Object.keys(x.dersler);
  if (x.kapsam === 'tek') return `Yalnız ${adlar[0]}`;
  const olmasiGereken = b.dersler.filter((d) => x.kapsam === 'tam' || d.bolum === x.kapsam).length;
  if (adlar.length < olmasiGereken) return `${adlar.length} ders`;
  return { tam: 'Tam deneme', sozel: 'Yalnız sözel', sayisal: 'Yalnız sayısal' }[x.kapsam];
}

export interface Egilim {
  /** eksik: aynı yayından 3 tam deneme yok. */
  tur: 'eksik' | 'belirsiz' | 'artti' | 'azaldi' | 'dalgali';
  /** Aynı yayından kaç tam deneme var. */
  kac: number;
  yayin?: string;
}

/** Aynı yayının son 3 tam denemesi. Eşikten küçük fark belirgin sayılmaz, eşit net yönü bozmaz. */
export function egilim(b: SinavBilgisi): Egilim {
  const tam = b.sinavlar.filter((x) => !x.silindi && tamMi(b, x)).sort((x, y) => x.tarih.localeCompare(y.tarih));
  const yayin = tam.at(-1)?.yayin;
  const n = tam.filter((x) => x.yayin === yayin).slice(-3).map((x) => toplamNet(b, x.dersler));
  const ortak = { kac: n.length, yayin };
  if (n.length < 3) return { tur: 'eksik', ...ortak };
  if (Math.max(...n) - Math.min(...n) < b.esik - 1e-9) return { tur: 'belirsiz', ...ortak };
  if (n[0] <= n[1] && n[1] <= n[2]) return { tur: 'artti', ...ortak };
  if (n[0] >= n[1] && n[1] >= n[2]) return { tur: 'azaldi', ...ortak };
  return { tur: 'dalgali', ...ortak };
}
