import { gunEkle, gunFarki, haftaninGunu, uzunTarih } from '../ortak/tarih';

/** Son 7 gün için dört soru. null: geçti. */
export type Yanit = (number | null)[];

export const SORULAR = [
  { ad: 'Uyku', metin: 'Uykun nasıldı?', az: 'çok kötü', cok: 'çok iyi', on: 'çok iyi' },
  { ad: 'Stres', metin: 'Ne kadar stresliydin?', az: 'hiç', cok: 'çok', on: 'çok stresli' },
  { ad: 'Odak', metin: 'Dikkatini ne kadar toplayabildin?', az: 'hiç', cok: 'çok iyi', on: 'çok iyi' },
  { ad: 'Motivasyon', metin: 'Çalışma isteğin nasıldı?', az: 'hiç yoktu', cok: 'çok vardı', on: 'çok istekli' },
];

export const KAPANIS_SAATI = 15;

const calisir = (tarih: string, kapali: string[]) => haftaninGunu(tarih) < 5 && !kapali.includes(tarih);

/**
 * Kartın çıkacağı gün. Koç o gün ve ertesi gün çalışmalı ki yanıt okunsun;
 * değilse önceki uygun güne alınır. Uygun gün yoksa o hafta yoklama açılmaz.
 */
export function kartGunu(hafta: string, tercih: number, kapali: string[]) {
  for (let g = Math.min(tercih, 3); g >= 0; g--) if (calisir(gunEkle(hafta, g), kapali) && calisir(gunEkle(hafta, g + 1), kapali)) return gunEkle(hafta, g);
  return null;
}

/** Tercih edilen gün: dershaneliye dersi olmayan gün, dershanesize salı-perşembe arası ya da o aralıktaki sabit görüşme günü. */
export function tercihGunu(dersGunleri: number[] | null, gorusmeGunu?: number) {
  if (dersGunleri) return [3, 2, 1, 0].find((g) => !dersGunleri.includes(g)) ?? 3;
  return gorusmeGunu !== undefined && gorusmeGunu >= 1 && gorusmeGunu <= 3 ? gorusmeGunu : 2;
}

/** Kart, koçun haftadaki son iş gününde kalkar. */
export function kapanisGunu(hafta: string, kapali: string[]) {
  for (let g = 4; g >= 0; g--) if (calisir(gunEkle(hafta, g), kapali)) return gunEkle(hafta, g);
  return null;
}

/** saat: İstanbul saati, 0-24. */
export function kartAcik(tarih: string, saat: number, tercih: number, kapali: string[]) {
  const hafta = gunEkle(tarih, -haftaninGunu(tarih));
  const ilk = kartGunu(hafta, tercih, kapali);
  const son = kapanisGunu(hafta, kapali);
  return !!ilk && !!son && tarih >= ilk && (tarih < son || (tarih === son && saat < KAPANIS_SAATI)) ? son : null;
}

/** "Yarın 15.00'e kadar burada" */
export function kalanYazisi(son: string, tarih: string) {
  const fark = gunFarki(tarih, son);
  return `${fark === 0 ? 'Bugün' : fark === 1 ? 'Yarın' : uzunTarih(son)} ${KAPANIS_SAATI}.00'e kadar burada`;
}

export const hepsiGecildi = (y: (number | null | undefined)[]) => !y.some(Boolean);
export const ayni = (x: (number | null | undefined)[], y: (number | null | undefined)[]) => SORULAR.every((_, i) => (x[i] ?? null) === (y[i] ?? null));

/** Koçun okuma sırası. Sayılara bakmaz: bugün görüşmesi olan, dershanesiz, sonra geliş anı. */
export const okumaSirasi = <T extends { gorusme?: string; sinif: string; an: number }>(l: T[]) =>
  [...l].sort((x, y) => Number(!!y.gorusme) - Number(!!x.gorusme) || Number(x.sinif.includes('/')) - Number(y.sinif.includes('/')) || x.an - y.an);
