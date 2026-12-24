import type { GunHali, GunSiniri, GunSinirlari, HaftamBilgisi, OgrenciHaftasi } from './tipler';

// Bütün kişiler ve sayılar uydurmadır.

const s = (ders: number, okul: number, haftasonu: number): GunSiniri => ({ ders, okul, haftasonu });
const orta: { sinir: GunSinirlari } = { sinir: { dershaneli: s(2, 3, 3), dershanesiz: s(2, 3, 3) } };

/** Koçun hesabı açarken girdikleri. Ders günleri PROGRAMLAR'dadır. */
export const PROFILLER: Record<string, Pick<HaftamBilgisi, 'sinif' | 'sinir' | 'gorevDakika'>> = {
  'elif.n27': { ...orta, sinif: '8. sınıf, 2027 LGS' },
  'kerem.a27': { ...orta, sinif: '8. sınıf, 2027 LGS' },
  'ada.m28': { ...orta, sinif: '7. sınıf, 2028 LGS' },
  'toprak.s27': { sinif: '12. sınıf, 2027 YKS', sinir: { dershaneli: s(2, 3, 4), dershanesiz: s(2, 4, 5) }, gorevDakika: 40 },
  'irmak.y27': { sinif: 'Mezun, 2027 YKS', sinir: { dershaneli: s(3, 6, 6), dershanesiz: s(3, 6, 6) }, gorevDakika: 40 },
};

export interface HaftaKaydi extends Partial<Pick<OgrenciHaftasi, 'yanit' | 'tasinan' | 'once' | 'gorevler' | 'sigmayan'>> {
  gunler: GunHali[];
  /** Koçun değiştirdiği günlerin önceki hâli. Sonraki haftaya öğrencinin kendi günü geçer. */
  kocOncesi?: Record<number, GunHali>;
}

export interface HaftaDefteri {
  /** Hesabı yeni açıldı, ilk programını bekliyor. */
  ilkKez?: boolean;
  /** Koç ilk haftanın günlerine baktı. */
  okundu?: boolean;
  sinifYanlis?: boolean;
  /** Koç: dershaneye ara verdi, konu takvimiyle ilerlesin. Haftalık kart da durur. */
  takvim?: boolean;
  kitapYok?: string[];
  /** Koçun bitirdiği işler. */
  bakilan?: string[];
  haftalar: Record<string, HaftaKaydi>;
}

/** Sonraki haftaya geçen günler. */
export const kendiGunleri = (k: HaftaKaydi) => k.gunler.map((x, g) => k.kocOncesi?.[g] ?? x);
