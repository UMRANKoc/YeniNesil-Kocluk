import { useCallback, useEffect, useRef, useState } from 'react';
import { oturumDeposu, type Oturum } from '../ortak/oturum';
import { useCevrimdisi } from '../ortak/useCevrimdisi';
import { KuralHatasi, servis, UlasilamadiHatasi, type KampVerisi } from '../servis';

/** Koçun kampları. İnternet yokken son hâl okunur ama değiştirilemez. */
export function useKamplar(oturum: Oturum, bildir: (m: string) => void) {
  const depo = oturumDeposu(oturum);
  const cevrimdisi = useCevrimdisi();
  const [veri, setVeri] = useState(() => depo.oku<KampVerisi>('kamplar'));
  const [hata, setHata] = useState(false);
  const [mesgul, setMesgul] = useState(false);
  const istek = useRef(0);
  const kaydediyor = useRef(false);

  const al = useCallback((v: KampVerisi) => {
    depo.yaz('kamplar', v);
    setVeri(v);
  }, [depo]);

  const yenile = useCallback(async () => {
    if (kaydediyor.current) return;
    const benim = ++istek.current;
    setHata(false);
    try {
      const v = await servis.kampVerisi(oturum);
      if (benim === istek.current) al(v);
    } catch (e) {
      if (!(e instanceof UlasilamadiHatasi)) console.error(e);
      if (benim === istek.current) setHata(true);
    }
  }, [al, oturum]);

  useEffect(() => {
    void yenile();
    const gorundu = () => document.visibilityState === 'visible' && void yenile();
    document.addEventListener('visibilitychange', gorundu);
    return () => {
      // Çıkıştan sonra gelen yanıt cihaza yazılmaz.
      istek.current++;
      document.removeEventListener('visibilitychange', gorundu);
    };
  }, [yenile, cevrimdisi]);

  /** Değişiklik sunucuya ulaşmadan ekranda olmuş gibi görünmez. */
  const kaydet = async <T>(is: () => Promise<T>, sonuc: (t: T) => KampVerisi, sonra: (t: T) => void) => {
    if (kaydediyor.current) return;
    if (cevrimdisi) return bildir('İnternet yok. Bağlanınca kaydedebilirsin.');
    kaydediyor.current = true;
    setMesgul(true);
    const benim = ++istek.current;
    try {
      const t = await is();
      if (benim !== istek.current) return;
      al(sonuc(t));
      sonra(t);
    } catch (e) {
      if (!(e instanceof UlasilamadiHatasi || e instanceof KuralHatasi)) console.error(e);
      if (benim === istek.current) bildir(e instanceof KuralHatasi ? e.message : 'Kaydedilemedi. Biraz sonra yeniden dene.');
    } finally {
      kaydediyor.current = false;
      setMesgul(false);
    }
  };

  return { veri, hata, mesgul, cevrimdisi, yenile, kaydet };
}
