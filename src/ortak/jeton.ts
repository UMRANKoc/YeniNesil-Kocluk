// Sunucunun verdiği giriş jetonu. Oturumla aynı depoda durur: ortak cihazda sekme kapanınca silinir.

import { gecici, kalici, type Depo } from './depo';

export interface Jeton {
  erisim: string;
  yenileme: string;
  /** Bu andan sonra yenilenir (ms). */
  bitis: number;
  /** Oturum kapandıktan sonra nedenini sormak için. */
  iz: string;
}

const ANAHTAR = 'jeton';
/** Giriş yapıldı, cihaz sorusunun yanıtı daha işlenmedi. */
let bekleyen: Jeton | null = null;
let sonSilinen: Jeton | null = null;

export const jetonOku = () => kalici.oku<Jeton>(ANAHTAR) ?? gecici.oku<Jeton>(ANAHTAR) ?? bekleyen;
export const jetonBekle = (j: Jeton) => void (bekleyen = j);
export function jetonYerlestir(depo: Depo) {
  if (bekleyen) depo.yaz(ANAHTAR, bekleyen);
  bekleyen = null;
}
/** Yenilenen jeton, eskisinin durduğu yere yazılır. */
export function jetonDegistir(j: Jeton) {
  if (kalici.oku(ANAHTAR)) kalici.yaz(ANAHTAR, j);
  else if (gecici.oku(ANAHTAR)) gecici.yaz(ANAHTAR, j);
  else bekleyen = j;
}
export function jetonSil() {
  sonSilinen = kalici.oku<Jeton>(ANAHTAR) ?? gecici.oku<Jeton>(ANAHTAR);
  kalici.sil(ANAHTAR);
  gecici.sil(ANAHTAR);
}
/** Çıkış yapılırken sunucudaki oturum da kapatılsın diye. */
export function silineniAl() {
  const j = sonSilinen;
  sonSilinen = null;
  return j;
}

/** neden: şifre başka yerden değiştiyse. */
export type BitisNedeni = { an: string; yol: 'kod' | 'cihaz' | 'baglanti'; islem: string } | undefined;
let bitince: (n: BitisNedeni) => void = () => {};
export const oturumBitince = (f: typeof bitince) => void (bitince = f);
export const oturumBitti = (n?: BitisNedeni) => bitince(n);
