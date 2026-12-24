import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist/legacy/build/pdf.mjs';
import PdfOkuyucu from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?worker';

// Karnenin yazısını cihazda çıkarır. Dosya hiçbir yere gönderilmez.

const EN_COK_SAYFA = 400;

interface Parca { yazi: string; x: number; y: number; en: number; boy: number }

/** Aynı hizadaki yazılar bir satırdır. Aralarındaki geniş boşluk (tablo sütunu) sekme olur. */
export function satirlar(parcalar: Parca[]): string[] {
  const l: Parca[][] = [];
  for (const p of [...parcalar].sort((a, b) => b.y - a.y || a.x - b.x)) {
    const son = l.at(-1);
    if (son && Math.abs(son[0].y - p.y) < Math.min(son[0].boy, p.boy) / 2) son.push(p);
    else l.push([p]);
  }
  return l.map((satir) =>
    satir.sort((a, b) => a.x - b.x).reduce((yazi, p, i) => {
      const onceki = satir[i - 1];
      const ara = onceki ? p.x - onceki.x - onceki.en : 0;
      return yazi + (ara > p.boy ? '\t' : ara > p.boy * 0.15 ? ' ' : '') + p.yazi;
    }, ''),
  );
}

/** Sayfa sayfa yazı. Taranmış (resim) PDF'te sayfalar boş gelir. */
export async function pdfYazisi(dosya: File): Promise<string[]> {
  const isci = new PdfOkuyucu();
  GlobalWorkerOptions.workerPort = isci;
  try {
    const pdf = await getDocument({ data: new Uint8Array(await dosya.arrayBuffer()), disableFontFace: true }).promise;
    const sayfalar: string[] = [];
    for (let no = 1; no <= Math.min(pdf.numPages, EN_COK_SAYFA); no++) {
      const sayfa = await pdf.getPage(no);
      const { items } = await sayfa.getTextContent();
      sayfalar.push(satirlar(items.flatMap((x) => ('str' in x && x.str.trim() ? [{ yazi: x.str, x: x.transform[4], y: x.transform[5], en: x.width, boy: x.height || 10 }] : []))).join('\n'));
      sayfa.cleanup();
    }
    return sayfalar;
  } finally {
    isci.terminate();
    GlobalWorkerOptions.workerPort = null;
  }
}
