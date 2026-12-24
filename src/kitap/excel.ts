import type { ExcelOnizleme } from '../servis/tipler';
import { rafKonusu, sade } from './mantik';

// Kitabın test listesini koçun telefonunda okur. Dosya hiçbir yere gönderilmez; yalnız konu, test adı ve soru sayısı alınır.

const EN_COK_BAYT = 5_000_000;
const EN_COK_ACIK = 30_000_000;
const EN_COK_TEST = 600;
const EN_COK_SORU = 60;

const cozSimge = (s: string) =>
  s.replace(/&(?:#x([\da-f]+)|#(\d+)|(amp|lt|gt|quot|apos));/gi, (_, h, d, ad) => (ad ? { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }[ad.toLowerCase() as 'amp']! : String.fromCodePoint(h ? parseInt(h, 16) : Number(d))));

/** Zip içindeki istenen dosyaları açar. xlsx bir zip dosyasıdır. */
async function zipAc(b: ArrayBuffer, istenen: RegExp): Promise<Map<string, string>> {
  const v = new DataView(b);
  let son = b.byteLength - 22;
  while (son >= 0 && v.getUint32(son, true) !== 0x06054b50) son--;
  if (son < 0) throw new Error('zip değil');
  const sonuc = new Map<string, string>();
  let p = v.getUint32(son + 16, true);
  let acilan = 0;
  for (let i = v.getUint16(son + 10, true); i > 0; i--) {
    if (v.getUint32(p, true) !== 0x02014b50) throw new Error('zip bozuk');
    const [boy, acikBoy] = [v.getUint32(p + 20, true), v.getUint32(p + 24, true)];
    const adBoyu = v.getUint16(p + 28, true);
    const ad = new TextDecoder().decode(new Uint8Array(b, p + 46, adBoyu));
    const yer = v.getUint32(p + 42, true);
    if (istenen.test(ad)) {
      if ((acilan += acikBoy) > EN_COK_ACIK) throw new Error('çok büyük');
      const bas = yer + 30 + v.getUint16(yer + 26, true) + v.getUint16(yer + 28, true);
      const ham = new Blob([new Uint8Array(b, bas, boy)]);
      const akis = v.getUint16(p + 10, true) === 0 ? ham.stream() : ham.stream().pipeThrough(new DecompressionStream('deflate-raw'));
      sonuc.set(ad, await sinirliOku(akis));
    }
    p += 46 + adBoyu + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  return sonuc;
}

/** Başlığında küçük yazıp açılınca büyüyen dosya telefonu kilitlemesin. */
async function sinirliOku(akis: ReadableStream<Uint8Array>) {
  const okur = akis.getReader();
  const coz = new TextDecoder();
  let s = '';
  for (;;) {
    const { done, value } = await okur.read();
    if (done) return s + coz.decode();
    s += coz.decode(value, { stream: true });
    if (s.length > EN_COK_ACIK) {
      await okur.cancel();
      throw new Error('çok büyük');
    }
  }
}

const yazilar = (xml: string) => [...xml.matchAll(/<(?:\w+:)?t(?:\s[^>]*)?>([^<]*)<\/(?:\w+:)?t>/g)].map((m) => cozSimge(m[1])).join('');
const sutun = (ad: string) => [...ad].reduce((a, h) => a * 26 + h.charCodeAt(0) - 64, 0) - 1;

async function xlsxOku(b: ArrayBuffer): Promise<string[][]> {
  const d = await zipAc(b, /^xl\/(sharedStrings\.xml|worksheets\/[^/]+\.xml)$/);
  const ortak = [...(d.get('xl/sharedStrings.xml') ?? '').matchAll(/<(?:\w+:)?si>([\s\S]*?)<\/(?:\w+:)?si>/g)].map((m) => yazilar(m[1]));
  const sayfalar = [...d.keys()].filter((x) => x.startsWith('xl/worksheets/')).sort((x, y) => x.localeCompare(y, 'en', { numeric: true }));
  const xml = d.get(sayfalar[0]);
  if (!xml) throw new Error('sayfa yok');
  return [...xml.matchAll(/<(?:\w+:)?row\b[^>]*?(?:\/>|>([\s\S]*?)<\/(?:\w+:)?row>)/g)].map((r) => {
    const satir: string[] = [];
    for (const m of (r[1] ?? '').matchAll(/<(?:\w+:)?c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?c>)/g)) {
      const yer = /\br="([A-Z]{1,3})\d+"/.exec(m[1])?.[1];
      const i = yer ? sutun(yer) : satir.length;
      if (i > 20) continue;
      const tur = /\bt="(\w+)"/.exec(m[1])?.[1];
      const deger = /<(?:\w+:)?v>([^<]*)</.exec(m[2] ?? '')?.[1] ?? '';
      satir[i] = tur === 's' ? ortak[Number(deger)] ?? '' : tur === 'inlineStr' ? yazilar(m[2] ?? '') : cozSimge(deger);
    }
    return Array.from(satir, (x) => (x ?? '').trim());
  });
}

function csvOku(b: ArrayBuffer): string[][] {
  let s: string;
  // Türkçe Excel'in "CSV" kaydı UTF-8 olmayabilir.
  try { s = new TextDecoder('utf-8', { fatal: true }).decode(b); } catch { s = new TextDecoder('windows-1254').decode(b); }
  const ilk = s.slice(0, s.indexOf('\n') + 1 || undefined);
  const ayrac = [';', '\t', ','].reduce((a, x) => (ilk.split(x).length > ilk.split(a).length ? x : a));
  const satirlar: string[][] = [['']];
  let tirnak = false;
  for (let i = 0; i < s.length; i++) {
    const h = s[i];
    const satir = satirlar.at(-1)!;
    if (tirnak) {
      if (h !== '"') satir[satir.length - 1] += h;
      else if (s[i + 1] === '"') { satir[satir.length - 1] += '"'; i++; }
      else tirnak = false;
    } else if (h === '"' && !satir.at(-1)) tirnak = true;
    else if (h === ayrac) satir.push('');
    else if (h === '\n') satirlar.push(['']);
    else if (h !== '\r') satir[satir.length - 1] += h;
  }
  return satirlar.map((x) => x.map((y) => y.trim()));
}

/** İki adın ne kadar benzediği, 0-1. Harf ikililerinden bulunur. */
function benzerlik(a: string, b: string) {
  const ikili = (s: string) => { const x = sade(s).replace(/\s+/g, ' '); return Array.from({ length: Math.max(0, x.length - 1) }, (_, i) => x.slice(i, i + 2)); };
  const [x, y] = [ikili(a), ikili(b)];
  const kalan = [...y];
  let ortak = 0;
  for (const i of x) {
    const n = kalan.indexOf(i);
    if (n >= 0) { ortak++; kalan.splice(n, 1); }
  }
  return x.length + y.length ? (2 * ortak) / (x.length + y.length) : 0;
}
/** Yazım yanlışı sayılır, sormadan bağlanır. */
const AYNI_SAYILIR = 0.85;

/** Satırları sitenin konularına bağlar. Anlaşılmayan test koça sorulur, tahmin edilmez. */
export function testleriAyikla(satirlar: string[][], konular: string[]): ExcelOnizleme | null {
  const dolu = satirlar.filter((s) => s.some(Boolean));
  const baslik = dolu[0]?.map(sade) ?? [];
  const bul = (...adlar: string[]) => baslik.findIndex((b) => adlar.some((a) => b.startsWith(a)));
  let [k, t, s] = [bul('konu', 'unite'), bul('test'), bul('soru')];
  const baslikVar = k >= 0 && t >= 0 && s >= 0;
  if (!baslikVar) [k, t, s] = [0, 1, 2];
  const yerler = new Map<string, number[]>();
  const sonuc: ExcelOnizleme = { konular: [], belirsiz: [], tekrar: 0, siraDisi: [] };
  const gorulen = new Set<string>();
  const adlar = new Set<string>();
  let onceki = '';
  let sayi = 0;
  for (const satir of baslikVar ? dolu.slice(1) : dolu) {
    const [konu, test, sorular] = [satir[k] ?? '', satir[t] ?? '', satir[s] ?? ''];
    if (!test && !sorular) continue;
    const testAdi = /^\d+(\.0)?$/.test(test) ? `Test ${parseInt(test)}` : test || 'Adsız test';
    const anahtar = `${sade(konu)}|${sade(testAdi)}`;
    if (gorulen.has(anahtar) && (konu || test)) { sonuc.tekrar++; continue; }
    gorulen.add(anahtar);
    const soru = Number(sorular.replace(',', '.'));
    const tamAd = (konu ? `${konu}, ${testAdi}` : testAdi).slice(0, 70);
    if (!Number.isInteger(soru) || soru < 1 || soru > EN_COK_SORU) {
      sonuc.siraDisi.push({ ad: tamAd, soru: Number.isFinite(soru) ? soru : 0 });
      continue;
    }
    if (++sayi > EN_COK_TEST) return null;
    const yakin = konular.map((ad) => ({ ad, b: sade(ad) === sade(konu) ? 1 : benzerlik(ad, konu) })).sort((a, b) => b.b - a.b);
    if (konu && yakin[0]?.b >= AYNI_SAYILIR) {
      onceki = yakin[0].ad;
      yerler.set(onceki, [...(yerler.get(onceki) ?? []), soru]);
      continue;
    }
    let ad = tamAd;
    for (let n = 2; adlar.has(ad); n++) ad = `${tamAd} (${n})`;
    adlar.add(ad);
    const secenekler = konu ? yakin.filter((x) => x.b > 0.2).slice(0, 4).map((x) => x.ad) : onceki ? [onceki, ...konular.filter((x) => x !== onceki)] : [];
    sonuc.belirsiz.push({ ad, soru, secenekler: secenekler.length ? secenekler : konular });
  }
  sonuc.konular = [...yerler].map(([ad, l]) => rafKonusu(ad, l));
  return sayi ? sonuc : null;
}

export async function excelOku(dosya: File, konular: string[]): Promise<ExcelOnizleme | null> {
  if (dosya.size > EN_COK_BAYT || !konular.length) return null;
  try {
    const b = await dosya.arrayBuffer();
    const zip = new Uint8Array(b.slice(0, 2)).join() === '80,75';
    // Eski .xls ikili bir dosyadır, okunmaz.
    if (!zip && new Uint8Array(b).includes(0)) return null;
    return testleriAyikla(zip ? await xlsxOku(b) : csvOku(b), konular);
  } catch {
    return null;
  }
}
