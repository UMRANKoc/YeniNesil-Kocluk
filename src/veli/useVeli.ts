import { useCallback, useEffect, useRef, useState } from 'react';
import { oturumDeposu, type Oturum } from '../ortak/oturum';
import { useCevrimdisi } from '../ortak/useCevrimdisi';
import { servis, UlasilamadiHatasi, type VeliBilgisi } from '../servis';

interface Yerel {
  /** Son bakılan çocuk. */
  secili: string;
  bilgiler: Record<string, VeliBilgisi>;
}

/** Son görülen özet cihazda durur, internet yokken de açılır. */
export function useVeli(oturum: Oturum) {
  const depo = oturumDeposu(oturum);
  const cevrimdisi = useCevrimdisi();
  const [yerel, setYerel] = useState<Yerel>(() => depo.oku<Yerel>('veli') ?? { secili: '', bilgiler: {} });
  const [hal, setHal] = useState<'yukleniyor' | 'hazir' | 'hata'>('yukleniyor');
  const son = useRef(yerel);
  const istek = useRef(0);
  const veri = yerel.bilgiler[yerel.secili] as VeliBilgisi | undefined;

  const yaz = useCallback((y: Yerel) => {
    son.current = y;
    depo.yaz('veli', y);
    setYerel(y);
  }, [depo]);

  const al = useCallback((bilgi: VeliBilgisi) => {
    const id = bilgi.cocuk.id;
    yaz({ secili: id, bilgiler: { ...son.current.bilgiler, [id]: bilgi } });
    setHal('hazir');
  }, [yaz]);

  const yenile = useCallback(async () => {
    const benim = ++istek.current;
    const { secili, bilgiler } = son.current;
    setHal(bilgiler[secili] ? 'hazir' : 'yukleniyor');
    try {
      const bilgi = await servis.veliOku(oturum, secili || undefined);
      if (benim === istek.current) al(bilgi);
    } catch (e) {
      if (benim !== istek.current) return;
      if (!(e instanceof UlasilamadiHatasi)) console.error(e);
      setHal(son.current.bilgiler[secili] ? 'hazir' : 'hata');
    }
  }, [al, oturum]);

  useEffect(() => {
    void yenile();
    const gorundu = () => document.visibilityState === 'visible' && void yenile();
    document.addEventListener('visibilitychange', gorundu);
    return () => {
      // Ekran kapandıktan sonra gelen yanıt cihaza yazılmaz.
      istek.current++;
      document.removeEventListener('visibilitychange', gorundu);
    };
  }, [yenile, cevrimdisi]);

  const sec = (secili: string) => {
    yaz({ ...son.current, secili });
    void yenile();
  };

  const paylas = async (sinavId: string) => {
    const benim = ++istek.current;
    const bilgi = await servis.denemePaylas(oturum, sinavId);
    if (benim === istek.current) al(bilgi);
  };

  return { veri, secili: yerel.secili, hal, cevrimdisi, yenile, sec, paylas };
}
