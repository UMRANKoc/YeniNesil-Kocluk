import { useCallback, useEffect, useRef, useState } from 'react';
import { oturumDeposu, type Oturum } from '../ortak/oturum';
import { useCevrimdisi } from '../ortak/useCevrimdisi';
import { servis, UlasilamadiHatasi, type BaslangicBilgisi, type BaslangicYaniti } from '../servis';

interface Yerel {
  bilgi: BaslangicBilgisi;
  yanit: BaslangicYaniti;
  /** Sunucuya henüz ulaşmamış iş. */
  bekleyen?: 'taslak' | 'gonder' | 'kocla';
}

/** Yanıtlar her dokunuşta cihaza yazılır, internet gelince sunucuya gider. */
export function useBaslangic(oturum: Oturum) {
  const depo = oturumDeposu(oturum);
  const cevrimdisi = useCevrimdisi();
  const [yerel, setYerel] = useState(() => depo.oku<Yerel>('baslangic'));
  const [hata, setHata] = useState(false);
  const [gonderilemedi, setGonderilemedi] = useState(false);
  const son = useRef(yerel);
  const acik = useRef(true);
  const gonderiyor = useRef(false);

  const yaz = useCallback((y: Yerel) => {
    son.current = y;
    // Çıkış yapıldıktan sonra gelen yanıt cihaza yazılmaz.
    if (!acik.current) return;
    depo.yaz('baslangic', y);
    setYerel(y);
  }, [depo]);

  const esitle = useCallback(async () => {
    if (gonderiyor.current) return;
    gonderiyor.current = true;
    try {
      for (let y; acik.current && (y = son.current)?.bekleyen; ) {
        const bilgi = await servis.baslangicYaz(oturum, y.yanit, y.bekleyen);
        // Bu arada yeni yanıt verildiyse o da ayrıca gider.
        const simdi: Yerel = son.current!;
        yaz(simdi === y ? { bilgi, yanit: y.yanit } : { ...simdi, bilgi });
      }
      setGonderilemedi(false);
    } catch (e) {
      if (!(e instanceof UlasilamadiHatasi)) console.error(e);
      setGonderilemedi(true);
    } finally {
      gonderiyor.current = false;
    }
  }, [oturum, yaz]);

  const yenile = useCallback(async () => {
    setHata(false);
    await esitle();
    const basta = son.current;
    if (basta?.bekleyen) return;
    try {
      const bilgi = await servis.baslangicOku(oturum);
      if (son.current === basta) yaz({ bilgi, yanit: bilgi.yanit });
    } catch (e) {
      if (!(e instanceof UlasilamadiHatasi)) console.error(e);
      if (acik.current) setHata(!son.current);
    }
  }, [esitle, oturum, yaz]);

  useEffect(() => {
    acik.current = true;
    if (!cevrimdisi || !son.current) void yenile();
    const gorundu = () => document.visibilityState === 'visible' && void yenile();
    document.addEventListener('visibilitychange', gorundu);
    return () => {
      acik.current = false;
      document.removeEventListener('visibilitychange', gorundu);
    };
  }, [yenile, cevrimdisi]);

  useEffect(() => {
    if (!gonderilemedi || cevrimdisi) return;
    const t = setInterval(esitle, 20_000);
    return () => clearInterval(t);
  }, [gonderilemedi, cevrimdisi, esitle]);

  const degistir = useCallback((v: Partial<BaslangicYaniti>, is: 'taslak' | 'gonder' | 'kocla' = 'taslak') => {
    const y = son.current;
    if (!y) return;
    // Gitmeyi bekleyen gönderim, üstüne yazılan yanıtla birlikte gider.
    yaz({ ...y, yanit: { ...y.yanit, ...v }, bekleyen: is === 'taslak' ? y.bekleyen ?? 'taslak' : is });
    void esitle();
  }, [esitle, yaz]);

  return { bilgi: yerel?.bilgi, yanit: yerel?.yanit, bekleyen: yerel?.bekleyen, hata, bekliyor: cevrimdisi || gonderilemedi, cevrimdisi, degistir, yenile };
}
