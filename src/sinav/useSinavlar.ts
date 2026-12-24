import { useCallback, useEffect, useState } from 'react';
import { kalici } from '../ortak/depo';
import type { Oturum } from '../ortak/oturum';
import { useIsKuyrugu, type IsKaynagi } from '../ortak/useIsKuyrugu';
import { servis, type DenemelerBilgisi, type Sinav, type SinavIsi } from '../servis';
import { sinavUygula, type Giris, type Kapsam } from './mantik';

const KAYNAK: IsKaynagi<DenemelerBilgisi, SinavIsi> = { ad: 'denemeler', kuyruk: 'deneme-kuyrugu', oku: servis.denemeleriOku, yaz: servis.denemeYaz, uygula: sinavUygula };

/** Yarım kalan giriş. Karneden gelirse karne: true, düzeltmede id eski kaydındır. */
export interface Taslak {
  id: string;
  duzelt?: boolean;
  karne?: boolean;
  yayin: string;
  ad: string;
  /** Adını öğrenci yazdı, site değiştirmez. */
  adElle?: boolean;
  tarih: string;
  kapsam: Kapsam;
  tek: string;
  g: Giris;
  /** Düzeltme açılınca kenara konan yarım giriş. */
  saklanan?: Taslak;
}

/** Öğrencinin denemeleri ve telefonda duran yarım girişi. */
export function useSinavlar(oturum: Oturum) {
  const b = useIsKuyrugu(oturum, KAYNAK);
  const { yenile } = b;
  const anahtar = 'deneme-taslagi.' + oturum.kullaniciAdi;
  const [taslak, setTaslak] = useState(() => kalici.oku<Taslak>(anahtar));
  const taslakYaz = useCallback((t: Taslak | null) => {
    if (t) kalici.yaz(anahtar, t);
    else kalici.sil(anahtar);
    setTaslak(t);
  }, [anahtar]);

  // Okuma sunucuda sürer, bitene dek arada sorulur.
  const okunuyor = b.veri?.okuma?.durum === 'okunuyor' && !b.cevrimdisi;
  useEffect(() => {
    if (!okunuyor) return;
    const t = setInterval(yenile, 1000);
    return () => clearInterval(t);
  }, [okunuyor, yenile]);

  const karneSil = useCallback(() => servis.karneSil(oturum), [oturum]);
  return { ...b, taslak, taslakYaz, karneSil };
}
export type Sinavlar = ReturnType<typeof useSinavlar>;

/** İnternet yokken verilen kimlik sunucuda da geçerlidir. */
export const yeniKimlik = (): Sinav['id'] => 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
