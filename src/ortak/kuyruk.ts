import type { Hesap } from '../servis';
import { gecici, kalici } from './depo';

// İnternet yokken yapılanlar burada bekler. Öğrencinin işaretleri çıkış yapılsa da
// silinmez, aynı hesap yeniden girince gönderilir. Koçun mesajları cihazda kalıcı
// durmaz: gönderilmeden çıkılırsa silinir, satır sunucuda açık kaldığı için iş kaybolmaz.

export interface Kayit<T> {
  tarih: string;
  /** Görevin veya koç satırının kimliği. */
  id: string;
  /** null: işaret geri alındı. */
  isaret: T | null;
}

const anahtar = (h: Hesap) => 'kuyruk.' + h.kullaniciAdi;
const depo = (h: Hesap) => (h.rol === 'ogrenci' ? kalici : gecici);
const ayni = (a: Kayit<unknown>, b: Kayit<unknown>) => a.tarih === b.tarih && a.id === b.id;

export const kuyrukOku = <T>(h: Hesap) => depo(h).oku<Kayit<T>[]>(anahtar(h)) ?? [];

/** Aynı satırın yalnız son işareti kalır. */
export function kuyrugaEkle<T>(h: Hesap, kayit: Kayit<T>) {
  depo(h).yaz(anahtar(h), [...kuyrukOku<T>(h).filter((x) => !ayni(x, kayit)), kayit]);
}

/** Gönderim sürerken işaret değiştiyse yenisi kuyrukta kalır. */
export function kuyruktanCikar<T>(h: Hesap, kayit: Kayit<T>) {
  const kalan = kuyrukOku<T>(h).filter((x) => !(ayni(x, kayit) && JSON.stringify(x.isaret) === JSON.stringify(kayit.isaret)));
  if (kalan.length) depo(h).yaz(anahtar(h), kalan);
  else depo(h).sil(anahtar(h));
}

/** Sunucudaki işaretlerin üstüne bekleyenleri koyar. */
export function kuyrukUygula<T>(isaretler: Record<string, T>, kuyruk: Kayit<T>[], tarih: string): Record<string, T> {
  const son = { ...isaretler };
  for (const x of kuyruk) {
    if (x.tarih !== tarih) continue;
    if (x.isaret) son[x.id] = x.isaret;
    else delete son[x.id];
  }
  return son;
}
