import { kisaTarih, uzunTarih } from '../ortak/tarih';
import { iyelik, saate, saatte, yonelme } from '../ortak/metin';
import type { Mesaj, MesajAyari, MesajIsi, MesajVerisi, Yazisma } from '../servis';

// Yanıt ve arama sözü, yazışma sırası. İstanbul yıl boyu UTC+3'tür; günler bu saatle sayılır.

const SAAT = 3_600_000;
const GUN = 24 * SAAT;
const KAYMA = 3 * SAAT;

/** İstanbul saatini UTC gibi okunan sayıya çevirir. */
const yerel = (an: number) => an + KAYMA;
const gercek = (y: number) => y - KAYMA;
const gunBasi = (y: number) => y - (y % GUN);
const gunAdi = (y: number) => new Date(y).toISOString().slice(0, 10);
const haftaGunu = (y: number) => new Date(y).getUTCDay();
const kapali = (a: MesajAyari, y: number) => haftaGunu(y) % 6 === 0 || a.tatiller.includes(gunAdi(y));

export function calisiyor(a: MesajAyari, an: number) {
  const y = yerel(an);
  return !kapali(a, y) && y % GUN >= a.acilis * SAAT && y % GUN < a.kapanis * SAAT;
}

/**
 * Yanıtın en geç anı. 24 saat yalnız iş günlerinde işler; çalışma saati dışına
 * düşerse önceki çalışma saatinin sonuna çekilir. Söz uzamaz.
 */
export function enGec(a: MesajAyari, an: number) {
  let y = yerel(an);
  while (kapali(a, y)) y = gunBasi(y) + GUN;
  do y += GUN;
  while (kapali(a, y));
  if (y % GUN > a.kapanis * SAAT) y = gunBasi(y) + a.kapanis * SAAT;
  else if (y % GUN < a.acilis * SAAT) {
    y = gunBasi(y);
    do y -= GUN;
    while (kapali(a, y));
    y += a.kapanis * SAAT;
  }
  return gercek(y);
}

/** Konuşmak isteyen öğrencinin en geç aranacağı an. */
export function aramaSozu(a: MesajAyari, an: number) {
  let y = yerel(an);
  if (!kapali(a, y) && y % GUN < a.aramaSiniri * SAAT) return gercek(gunBasi(y) + a.kapanis * SAAT);
  y = gunBasi(y);
  do y += GUN;
  while (kapali(a, y));
  return gercek(y + a.aramaSaati * SAAT);
}

/** Yanıt süresinin atladığı tatiller: "1 Ocak resmî tatil." */
export function atlananTatil(a: MesajAyari, an: number, son: number) {
  for (let y = gunBasi(yerel(an)) + GUN; y < yerel(son); y += GUN) if (a.tatiller.includes(gunAdi(y))) return `${kisaTarih(gunAdi(y))} resmî tatil.`;
  return '';
}

const HAFTA = ['pazar', 'pazartesi', 'salı', 'çarşamba', 'perşembe', 'cuma', 'cumartesi'];
export const saatYazisi = (an: number) => new Date(yerel(an)).toISOString().slice(11, 16).replace(':', '.');
/** "bugün", "yarın", "dün", bu ay içinde bir haftadan yakınsa "cuma", değilse "4 Ocak Pazartesi" */
export function gunYazisi(an: number, simdi: number) {
  const [y, s] = [yerel(an), yerel(simdi)];
  const fark = (gunBasi(y) - gunBasi(s)) / GUN;
  if (Math.abs(fark) <= 1) return ['dün', 'bugün', 'yarın'][fark + 1];
  return Math.abs(fark) < 7 && gunAdi(y).slice(0, 7) === gunAdi(s).slice(0, 7) ? HAFTA[haftaGunu(y)] : uzunTarih(gunAdi(y));
}
export const anYazisi = (an: number, simdi: number) => `${gunYazisi(an, simdi)} ${saatYazisi(an)}`;
export const buyukBas = (s: string) => s[0].toLocaleUpperCase('tr') + s.slice(1);
/** Yazışmadaki gün ayracı. */
export const gunBasligi = (an: number, simdi: number) => {
  const g = gunYazisi(an, simdi);
  return g === 'bugün' || g === 'dün' ? buyukBas(g) : uzunTarih(gunAdi(yerel(an)));
};
export const ayniGun = (a: number, b: number) => gunBasi(yerel(a)) === gunBasi(yerel(b));

export function kalanYazisi(son: number, simdi: number) {
  const dk = Math.floor((son - simdi) / 60_000);
  if (dk < 0) return `Süresi geçti, ${anYazisi(son, simdi)}`;
  if (!ayniGun(son, simdi)) return `En geç ${anYazisi(son, simdi)}`;
  return dk < 60 ? `Yanıt için ${dk} dakika kaldı` : `Yanıt için ${Math.floor(dk / 60)} saat kaldı`;
}

/** Yanıt bekleyen mesajlar. Gitmemiş yanıt, "görüşeceğim" ve "aradım" yazıları soruyu kapatmaz. */
export function bekleyenler(y: Yazisma): Mesaj[] {
  const son = y.mesajlar.findLastIndex((m) => m.kim === 'koc' && !m.geri && !m.gidiyor && !m.gorusme && !m.aradi);
  return y.mesajlar.filter((m, i) => m.kim === 'karsi' && i > son && !m.kapandi && !m.gidiyor && !m.gorusme);
}
/** Yazışmada yanıtın en geç anı. Bekleyen yoksa undefined. */
export function sonAn(a: MesajAyari, y: Yazisma) {
  const l = bekleyenler(y);
  return l.length ? Math.min(...l.map((m) => enGec(a, m.an))) : undefined;
}
export const gorusmeIster = (y: Yazisma) => !!(y.konus || y.gorus);
export const isVar = (y: Yazisma) => gorusmeIster(y) || bekleyenler(y).length > 0;

/** Konuşmak isteyen, süresi geçen, süresi yakın, yanıtlanmış. Eşitlikte eski önce. */
export function sirala(a: MesajAyari, l: Yazisma[]) {
  const deger = (y: Yazisma) => (gorusmeIster(y) ? [0, y.konus ?? y.gorus!] : sonAn(a, y) ? [1, sonAn(a, y)!] : [y.mesajlar.length ? 2 : 3, -(y.mesajlar.at(-1)?.an ?? 0)]);
  return [...l].sort((p, q) => deger(p)[0] - deger(q)[0] || deger(p)[1] - deger(q)[1]);
}

export function aramaYazisi(a: MesajAyari, konus: number, simdi: number) {
  const son = aramaSozu(a, konus);
  return son < simdi ? `Süresi geçti, ${anYazisi(son, simdi)}` : `En geç ${gunYazisi(son, simdi)} ${saate(saatYazisi(son))} kadar ara`;
}
export function gorusmeYazisi(a: MesajAyari, y: Yazisma, simdi: number) {
  const ne = y.ulasilamadi ? `Ulaşılamadı, ${saatYazisi(y.ulasilamadi)}. Yeniden ara.` : y.konus ? 'Seninle konuşmak istiyor' : 'Bugün görüşeceğim dedin';
  return ne + (y.konus ? ` · ${aramaYazisi(a, y.konus, simdi)}` : '');
}

/** Koçun gördüğü ad: "Elif Naz" ya da "Elif Naz'ın velisi". */
export const kisi = (y: Yazisma) => (y.veli ? `${iyelik(y.ogrenci)} velisi` : y.ogrenci);
export const kisiye = (y: Yazisma) => (y.veli ? `${iyelik(y.ogrenci)} velisine` : yonelme(y.ogrenci));

/** Yazanın kendi mesajının altında gördüğü söz. */
export function durumYazisi(a: MesajAyari, y: Yazisma, m: Mesaj, simdi: number, koc: string): { metin: string; gecikti?: boolean } {
  const siz = !!y.veli;
  if (m.gorusme) return { metin: y.gorus ? 'Koçun bugün seninle görüşecek.' : '' };
  if (m.kapandi) return { metin: siz ? `${koc} okudu. Yanıt bekliyorsanız bildirin.` : 'Koçun okudu. Eklemek istediğin varsa yaz.' };
  const l = bekleyenler(y);
  if (!l.includes(m)) return { metin: '' };
  const son = enGec(a, m.an);
  if (son < simdi) return { metin: siz ? `Yanıt gecikti. ${yonelme(koc)} hatırlattık.` : 'Yanıt gecikti. Koçuna hatırlattık.', gecikti: true };
  const tatil = atlananTatil(a, m.an, son);
  const soz = `${gunYazisi(son, simdi)} ${saatte(saatYazisi(son))} yanıtlar`;
  // Koç o an çalışıyorsa "çalışmıyor" denmez.
  if (!m.okundu && m === l.at(-1) && ayniGun(m.an, simdi) && !calisiyor(a, m.an) && !calisiyor(a, simdi))
    return { metin: [siz ? `Mesajınız ulaştı. ${koc} şu an çalışmıyor.` : 'Mesajın ulaştı. Koçun şu an çalışmıyor.', tatil, `En geç ${soz}.`].filter(Boolean).join(' ') };
  return { metin: `${tatil || (m.okundu ? `Okundu, ${saatYazisi(m.okundu)} ·` : 'Okunmadı ·')} ${siz ? `${koc} en geç` : 'En geç'} ${soz}` };
}

/**
 * "Sorum yanıtlanmadı" nerede çıkar: koçun son yanıtında ya da "Yanıt gerekmiyor" denen mesajda.
 * Her soru için bir kez; sonra yerine görüşme gelir.
 */
export function sorumHali(y: Yazisma, i: number): 'yok' | 'sor' | 'gorusme' {
  const m = y.mesajlar[i];
  const benim = m.kim === 'karsi';
  if (m.geri || m.gidiyor || m.gorusme || m.aradi) return 'yok';
  if (benim ? !m.kapandi : i !== y.mesajlar.length - 1) return 'yok';
  // Bu yanıttan önceki soru öbeği.
  let j = benim ? i : i - 1;
  while (j >= 0 && y.mesajlar[j].kim === 'koc') j--;
  if (j < 0) return 'yok';
  let once = !!m.soruldu;
  for (; j >= 0 && y.mesajlar[j].kim === 'karsi'; j--) once ||= !!y.mesajlar[j].sorum;
  return once ? 'gorusme' : 'sor';
}

export const duzeltilir = (a: MesajAyari, m: Mesaj, simdi: number) => !m.geri && !m.gidiyor && !m.gorusme && !m.aradi && !!m.yazi && simdi - m.an < a.duzeltDakika * 60_000;

// --- Şablonlar

export const SABLONLAR = {
  ogrenci: {
    'Haftalık özet': 'Haftalık özetin hazır. Bu hafta en iyi giden: [Konu]. Önce sen bak, sonra konuşalım.',
    'Görüşme daveti': '[Gün] [Saat] için görüşelim mi? Uymazsa başka bir saat yaz.',
    'Ödev uyarısı': '[Ders] dersinden [Sayı] ödevin kaldı, yeni günü [Gün]. Velinle de paylaşacağım. Eklemek istediğin var mı?',
    Kutlama: '[Konu] için verdiğin emeği gördüm. Eline sağlık.',
  },
  veli: {
    'Haftalık özet': 'Haftalık özet açıldı. Bu hafta üzerinde durduğumuz konu: [Konu]. Sorunuz olursa buradan yazın.',
    'Görüşme daveti': '[Gün] [Saat] için görüşme öneriyorum. Uymazsa size uygun saati yazın.',
    'Ödev uyarısı': '[Ders] dersinden [Sayı] ödev kaldı, yeni günü [Gün]. Sizden bir şey beklemiyoruz; isterseniz buradan sorun.',
    Kutlama: '[Konu] konusunda güzel bir emek var. Bilmenizi istedim.',
  },
} as const;
export type SablonAdi = keyof typeof SABLONLAR.veli;
export const SABLON_ADLARI = Object.keys(SABLONLAR.veli) as SablonAdi[];

export const alanlar = (metin: string) => [...new Set([...metin.matchAll(/\[([^\]]+)\]/g)].map((m) => m[1]))];
export const doldur = (metin: string, d: Record<string, string | undefined>) => metin.replace(/\[([^\]]+)\]/g, (h, a: string) => d[a]?.trim() || h);

const OGRENCIYE = 'Velinle de paylaşacağım';
const VELIYE = 'Sizden bir şey beklemiyoruz; isterseniz';
/** Şablondan yazılan ödev uyarısı mı? Sunucu, velinin uyarısından önce öğrencininkini arar. */
export const odevUyarisi = (yazi: string, veliye: boolean) => yazi.includes(veliye ? VELIYE : OGRENCIYE);
/** Velinin ödev uyarısı, öğrencininki gerçekten gidince açılır. Her uyarı bir kez kullanılır. */
export function veliUyarilir(ogrenci: Yazisma | undefined, veli: Yazisma) {
  const son = (y: Yazisma | undefined, iz: string) => y?.mesajlar.findLast((m) => m.kim === 'koc' && !m.geri && !m.gidiyor && m.yazi.includes(iz))?.an ?? 0;
  return son(ogrenci, OGRENCIYE) > son(veli, VELIYE);
}

export const GORUSME_YAZISI = 'Yazdığını okudum. Bugün seninle konuşmak istiyorum. Rahat konuşabilir misin?';

// --- İşler

/** Ekranda ve sunucuda aynı sonuç çıkar. ben: işi yapan taraf. */
export function mesajUygula(v: MesajVerisi, is: MesajIsi, ben: Mesaj['kim'], gidiyor?: boolean): MesajVerisi {
  if (is.tur === 'duyuru') return v;
  const yaz = (f: (y: Yazisma) => Yazisma): MesajVerisi => ({ ...v, yazismalar: v.yazismalar.map((y) => (y.id === is.yazisma ? f(y) : y)) });
  const mesaj = (id: string, f: (m: Mesaj) => Mesaj) => (y: Yazisma) => ({ ...y, mesajlar: y.mesajlar.map((m) => (m.id === id ? f(m) : m)) });
  switch (is.tur) {
    case 'gonder':
      return yaz((y) => {
        if (y.mesajlar.some((m) => m.id === is.id)) return y;
        const { id, an, yazi, ekler, sorum, gorusme } = is;
        const l = y.mesajlar.map((m) => (m.id === sorum ? { ...m, soruldu: true } : m));
        return { ...y, ...(gorusme && (ben === 'koc' ? { gorus: an, gorusYanit: undefined } : { gorusYanit: true })), mesajlar: [...l, { id, kim: ben, an, yazi, ekler, sorum, gorusme, gidiyor }] };
      });
    case 'duzelt':
      return yaz(mesaj(is.id, (m) => (m.kim !== ben || !duzeltilir(v.ayar, m, is.an) || !is.yazi.trim() || is.yazi === m.yazi ? m : { ...m, yazi: is.yazi, ilk: m.ilk ?? m.yazi })));
    case 'geriCek':
      return yaz((y) => ({ ...mesaj(is.id, (m) => (m.kim === 'koc' ? { ...m, geri: true } : m))(y), ...(y.mesajlar.find((m) => m.id === is.id)?.gorusme && { gorus: undefined }) }));
    case 'oku':
      return yaz((y) => ({ ...y, mesajlar: y.mesajlar.map((m) => (m.kim !== ben && !m.okundu ? { ...m, okundu: is.an } : m)) }));
    case 'konus':
      return yaz((y) => ({ ...y, konus: y.konus ?? is.an }));
    case 'gorustu':
      return yaz((y) => ({ ...y, konus: undefined, gorus: undefined, ulasilamadi: undefined, gorusYanit: undefined }));
    case 'ulasilamadi':
      return yaz((y) => (y.mesajlar.some((m) => m.id === is.id) ? y : { ...y, ulasilamadi: is.an, mesajlar: [...y.mesajlar, { id: is.id, kim: 'koc', an: is.an, yazi: 'Seni aradım, ulaşamadım. Yeniden arayacağım.', aradi: true, gidiyor }] }));
    case 'gerekmez':
      return yaz((y) => ({ ...y, mesajlar: y.mesajlar.map((m) => (is.idler.includes(m.id) ? { ...m, kapandi: true } : m)) }));
  }
}
export const okunmamisVar = (y: Yazisma, ben: Mesaj['kim']) => y.mesajlar.some((m) => m.kim !== ben && !m.okundu && !m.geri);
