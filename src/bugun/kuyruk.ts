import { kalici } from '../ortak/depo';
import type { Isaret, Isaretler } from '../servis';

// İnternet yokken işaretlenenler burada bekler. Çıkış yapılsa da silinmez,
// aynı hesap yeniden girince gönderilir.

export interface Kayit {
  tarih: string;
  gorevId: string;
  /** null: işaret geri alındı. */
  isaret: Isaret | null;
}

const anahtar = (kullaniciAdi: string) => 'kuyruk.' + kullaniciAdi;
const ayni = (a: Kayit, b: Kayit) => a.tarih === b.tarih && a.gorevId === b.gorevId;

export const kuyrukOku = (k: string) => kalici.oku<Kayit[]>(anahtar(k)) ?? [];

/** Aynı görevin yalnız son işareti kalır. */
export function kuyrugaEkle(k: string, kayit: Kayit) {
  kalici.yaz(anahtar(k), [...kuyrukOku(k).filter((x) => !ayni(x, kayit)), kayit]);
}

/** Gönderim sürerken işaret değiştiyse yenisi kuyrukta kalır. */
export function kuyruktanCikar(k: string, kayit: Kayit) {
  const kalan = kuyrukOku(k).filter((x) => !(ayni(x, kayit) && JSON.stringify(x.isaret) === JSON.stringify(kayit.isaret)));
  if (kalan.length) kalici.yaz(anahtar(k), kalan);
  else kalici.sil(anahtar(k));
}

/** Sunucudaki işaretlerin üstüne bekleyenleri koyar. */
export function kuyrukUygula(isaretler: Isaretler, kuyruk: Kayit[], tarih: string): Isaretler {
  const son = { ...isaretler };
  for (const x of kuyruk) {
    if (x.tarih !== tarih) continue;
    if (x.isaret) son[x.gorevId] = x.isaret;
    else delete son[x.gorevId];
  }
  return son;
}
