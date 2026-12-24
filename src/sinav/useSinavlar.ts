import { useCallback, useEffect, useState } from 'react';
import { kalici } from '../ortak/depo';
import type { Oturum } from '../ortak/oturum';
import { useIsKuyrugu, type IsKaynagi } from '../ortak/useIsKuyrugu';
import { servis, type DenemelerBilgisi, type Sinav, type SinavIsi, type SinavTuru } from '../servis';
import { sinavUygula, type Giris, type Kapsam } from './mantik';

/** TYT ile AYT'nin işleri ve yarım girişleri cihazda ayrı durur. */
const kaynak = (ek: string, tur: SinavTuru): IsKaynagi<DenemelerBilgisi, SinavIsi> =>
  ({ ad: 'denemeler' + ek, kuyruk: 'deneme-kuyrugu' + ek, oku: (h) => servis.denemeleriOku(h, tur), yaz: (h, is) => servis.denemeYaz(h, is, tur), uygula: sinavUygula });
const KAYNAK: Record<SinavTuru, IsKaynagi<DenemelerBilgisi, SinavIsi>> = { TYT: kaynak('', 'TYT'), AYT: kaynak('-ayt', 'AYT') };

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
export function useSinavlar(oturum: Oturum, tur: SinavTuru) {
  const b = useIsKuyrugu(oturum, KAYNAK[tur]);
  const { yenile } = b;
  const anahtar = `deneme-taslagi${tur === 'AYT' ? '-ayt' : ''}.` + oturum.kullaniciAdi;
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

  const karneSil = useCallback(() => servis.karneSil(oturum, tur), [oturum, tur]);
  return { ...b, tur, taslak, taslakYaz, karneSil };
}
export type Sinavlar = ReturnType<typeof useSinavlar>;

/** İnternet yokken verilen kimlik sunucuda da geçerlidir. */
export const yeniKimlik = (): Sinav['id'] => crypto.randomUUID();
