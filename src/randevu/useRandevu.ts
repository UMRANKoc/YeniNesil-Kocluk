import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { oturumDeposu, type Oturum } from '../ortak/oturum';
import { bugunTarihi } from '../ortak/tarih';
import { useCevrimdisi } from '../ortak/useCevrimdisi';
import { servis, UlasilamadiHatasi, type RandevuIsi, type RandevuVerisi } from '../servis';

export type RandevuSonucu = 'oldu' | 'kapildi' | 'gitmedi';

/** Randevu değişiklikleri sıraya girmez: saat başkasına da açık, sonucu hemen bilinmeli. */
export function useRandevu(oturum: Oturum) {
  const depo = useMemo(() => oturumDeposu(oturum), [oturum]);
  const [veri, setVeri] = useState(() => {
    const v = depo.oku<RandevuVerisi>('randevular');
    return v?.tarih === bugunTarihi() ? v : null;
  });
  const [hata, setHata] = useState(false);
  const [mesgul, setMesgul] = useState(false);
  const [simdi, setSimdi] = useState(Date.now);
  const cevrimdisi = useCevrimdisi();
  const acik = useRef(true);
  const istek = useRef(0);

  const al = useCallback((v: RandevuVerisi) => {
    if (!acik.current) return;
    depo.yaz('randevular', { ...v, kapildi: undefined });
    setSimdi(Date.now());
    setVeri(v);
  }, [depo]);

  const yenile = useCallback(async () => {
    // Bu sırada bir değişiklik yapılırsa eski liste onun üstüne yazmaz.
    const benim = istek.current;
    setHata(false);
    try {
      const v = await servis.randevulariOku(oturum);
      if (benim === istek.current) al(v);
    } catch (e) {
      if (!(e instanceof UlasilamadiHatasi)) console.error(e);
      if (acik.current) setHata(true);
    }
  }, [oturum, al]);

  const yap = useCallback(async (is: RandevuIsi): Promise<RandevuSonucu> => {
    if (!navigator.onLine) return 'gitmedi';
    istek.current++;
    setMesgul(true);
    try {
      const v = await servis.randevuYap(oturum, is);
      al(v);
      return v.kapildi ? 'kapildi' : 'oldu';
    } catch (e) {
      if (!(e instanceof UlasilamadiHatasi)) console.error(e);
      return 'gitmedi';
    } finally {
      istek.current++;
      if (acik.current) setMesgul(false);
    }
  }, [oturum, al]);

  useEffect(() => {
    acik.current = true;
    void yenile();
    const gorunur = () => document.visibilityState === 'visible' && void yenile();
    document.addEventListener('visibilitychange', gorunur);
    window.addEventListener('online', yenile);
    const saat = setInterval(() => setSimdi(Date.now()), 10_000);
    // Katılma vakti ve karşı tarafın yanıtı beklenirken sayfa açık kalabilir.
    const liste = setInterval(gorunur, 60_000);
    return () => {
      acik.current = false;
      document.removeEventListener('visibilitychange', gorunur);
      window.removeEventListener('online', yenile);
      clearInterval(saat);
      clearInterval(liste);
    };
  }, [yenile]);

  return { veri, hata, mesgul, simdi, cevrimdisi, yenile, yap };
}
export type RandevuDefteri = ReturnType<typeof useRandevu>;
