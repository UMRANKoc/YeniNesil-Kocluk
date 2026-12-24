import type { YenilemeYolu } from '../servis';

// Velinin şifresi yenilenince ne açık, ne kapalı? Koç köprüdür, anahtar değildir:
// yalnız yedek kod hesabı tümüyle açar. Öbür yollarda kısıtı kurumun araması kaldırır, süre ya da koç kaldırmaz.

export interface Guven {
  /** Şifre her değiştiğinde artar, eski oturumlar kapanır. */
  surum: number;
  kisitli?: boolean;
  /** dogrula: veli ekranındaki sayıyı okur. bildirim: "Ben değiştirmedim" dedi, ekranında sayı yok. */
  arama?: { neden: 'dogrula'; sayi: string; yanlis: number } | { neden: 'bildirim'; once?: Pick<Guven, 'kisitli' | 'arama'> };
  /** Bağlantı isteğinin anı. */
  istek?: string;
  /** "Ben istemedim" dedi, yönetici daha görmedi. */
  istenmedi?: boolean;
  /** Yönetici hesabı korudu, bu şifreyle girilmez. */
  iptal?: boolean;
  degisti?: { an: string; yol: YenilemeYolu };
  /** Yedek kodu var. */
  yedek?: boolean;
  /** Kısıt kalktı, veli daha görmedi. */
  acildi?: boolean;
  /** kurum: koça gösterilmez, yalnız kurum bilir. */
  gecmis: { an: string; yazi: string; kurum?: boolean }[];
}

export const YOL_ADI: Record<YenilemeYolu, string> = { kod: 'yedek kodla', cihaz: 'açık kalan telefondan', baglanti: 'bağlantıyla' };
export const yeniGuven = (): Guven => ({ surum: 0, gecmis: [] });
const yaz = (g: Guven, an: string, yazi: string, f: Partial<Guven>, kurum?: boolean): Guven => ({ ...g, ...f, gecmis: [...g.gecmis, { an, yazi, kurum }] });

export const baglantiIste = (g: Guven, an: string) => (g.istek ? g : yaz(g, an, 'İstek giriş ekranından geldi.', { istek: an, gecmis: [], istenmedi: undefined }));

export const istemedim = (g: Guven, an: string) => yaz(g, an, 'Veli “Ben istemedim” dedi, istek kapandı.', { istek: undefined, istenmedi: true }, true);

export function sifreYenilendi(g: Guven, yol: YenilemeYolu, an: string): Guven {
  // "Ben değiştirmedim" dendiyse yeni bir şifre aramayı kaldırmaz.
  const bildirim = g.arama?.neden === 'bildirim' ? g.arama : undefined;
  return yaz(g, an, `Şifre ${YOL_ADI[yol]} yenilendi.`, {
    surum: g.surum + 1, degisti: { an, yol }, istek: undefined, iptal: undefined, acildi: undefined,
    kisitli: yol !== 'kod' || !!bildirim, arama: bildirim && { neden: 'bildirim', once: { kisitli: yol !== 'kod' } },
    // Kod bir kez kullanılır.
    yedek: yol === 'kod' ? undefined : g.yedek,
  });
}

/** Sayı, veli düğmeye yeniden bassa da değişmez. */
export const aramaIste = (g: Guven, sayi: string): Guven => (g.kisitli && !g.arama ? { ...g, arama: { neden: 'dogrula', sayi, yanlis: 0 } } : g);

export const degistirmedim = (g: Guven, an: string): Guven =>
  g.arama?.neden === 'bildirim' ? g : yaz(g, an, 'Veli “Ben değiştirmedim” dedi.', { kisitli: true, acildi: undefined, arama: { neden: 'bildirim', once: { kisitli: g.kisitli, arama: g.arama } } }, true);

export type AramaIsi = 'dogrula' | 'koru' | 'kendisi' | 'ulasilamadi' | 'gordum';
export type AramaSonucu = { guven: Guven; hal: 'dogrulandi' | 'uymadi' | 'korundu' | 'kapandi' | 'duruyor'; mesaj: string; kayit?: string };

/** Yöneticinin telefonda yaptığı iş. Sayıyı sunucu karşılaştırır, yöneticiye gösterilmez. */
export function aramaIsle(g: Guven, is: AramaIsi, an: string, sayi = ''): AramaSonucu {
  const koru = (kayit: string): AramaSonucu => ({
    guven: yaz(g, an, 'Hesap korumaya alındı.', { surum: g.surum + 1, kisitli: true, iptal: true, istek: undefined, arama: undefined, acildi: undefined, degisti: { an, yol: g.degisti?.yol ?? 'baglanti' } }, true),
    hal: 'korundu', mesaj: 'Hesap korumada.', kayit,
  });
  switch (is) {
    case 'dogrula': {
      if (g.arama?.neden !== 'dogrula') return { guven: g, hal: 'duruyor', mesaj: 'Bu arama artık beklemiyor.' };
      if (g.arama.sayi === sayi) return { guven: yaz(g, an, 'Kurum telefonla doğruladı.', { kisitli: undefined, arama: undefined, acildi: true }), hal: 'dogrulandi', mesaj: 'Doğrulandı.', kayit: 'telefonla doğrulandı' };
      const yanlis = g.arama.yanlis + 1;
      if (yanlis >= 3) return koru('sayı üç kez uymadı, hesap korumaya alındı');
      return { guven: { ...g, arama: { ...g.arama, yanlis } }, hal: 'uymadi', mesaj: '' };
    }
    case 'koru': return koru('hesap korumaya alındı');
    case 'kendisi': {
      if (g.arama?.neden !== 'bildirim') return { guven: g, hal: 'duruyor', mesaj: 'Bu arama artık beklemiyor.' };
      return { guven: yaz(g, an, 'Şifreyi kendisi değiştirmiş, bildirim kapandı.', { kisitli: undefined, arama: undefined, ...g.arama.once }, true), hal: 'kapandi', mesaj: 'Bildirim kapandı. Hesap eski hâline döndü.', kayit: 'şifresini kendisi değiştirmiş, bildirim kapandı' };
    }
    case 'ulasilamadi': return { guven: g, hal: 'duruyor', mesaj: 'Satır listede kalır, ertesi iş günü yeniden ara.', kayit: 'arandı, ulaşılamadı' };
    case 'gordum': return { guven: { ...g, istenmedi: undefined }, hal: 'kapandi', mesaj: 'Satır listenden kalktı.' };
  }
}

/** "km7p4xtr92hb" yazılırken "KM7P 4XTR 92HB" olur. */
export const yedekYaz = (v: string) => (v.toLocaleUpperCase('tr').replace(/İ/g, 'I').replace(/[^A-Z0-9]/g, '').slice(0, 12).match(/.{1,4}/g) ?? []).join(' ');
export const YEDEK_BOY = 14;
/** Okurken karışan harf ve sayılar (0/O, 1/I/L) yoktur. */
export const YEDEK_HARF = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

/** Velinin yoklama izninden önce okuduğu açıklama. */
export const YOKLAMA_IZNI = 'Çocuğunuz haftada bir uykusunu, stresini, odağını ve isteğini 1 ile 10 arasında yazar. Yanıtları yalnız koçu okur, siz görmezsiniz.';
