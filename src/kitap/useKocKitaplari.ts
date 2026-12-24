import { useCallback, useEffect, useRef, useState } from 'react';
import { oturumDeposu, type Oturum } from '../ortak/oturum';
import { useCevrimdisi } from '../ortak/useCevrimdisi';
import { KuralHatasi, servis, UlasilamadiHatasi, type KocKitapIsi, type KocKitapVerisi } from '../servis';

/** Koçun kitapları. İnternet yokken son hâl okunur ama değiştirilemez. */
export function useKocKitaplari(oturum: Oturum, bildir: (m: string, geri?: () => void) => void) {
  const depo = oturumDeposu(oturum);
  const cevrimdisi = useCevrimdisi();
  const [veri, setVeri] = useState(() => depo.oku<KocKitapVerisi>('koc-kitaplari'));
  const [hata, setHata] = useState(false);
  const [mesgul, setMesgul] = useState(false);
  const istek = useRef(0);
  const kaydediyor = useRef(false);

  const al = useCallback((v: KocKitapVerisi) => {
    depo.yaz('koc-kitaplari', v);
    setVeri(v);
  }, [depo]);

  const yenile = useCallback(async () => {
    if (kaydediyor.current) return;
    const benim = ++istek.current;
    setHata(false);
    try {
      const v = await servis.kocKitaplari(oturum);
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

  const calistir = async <T,>(is: () => Promise<T>, sonra: (t: T) => void, olmadi: string) => {
    if (kaydediyor.current) return;
    if (cevrimdisi) return bildir('İnternet yok. Bağlanınca yapabilirsin.');
    kaydediyor.current = true;
    setMesgul(true);
    const benim = ++istek.current;
    try {
      const t = await is();
      if (benim === istek.current) sonra(t);
    } catch (e) {
      if (!(e instanceof UlasilamadiHatasi || e instanceof KuralHatasi)) console.error(e);
      if (benim === istek.current) bildir(e instanceof KuralHatasi ? e.message : olmadi);
    } finally {
      kaydediyor.current = false;
      setMesgul(false);
    }
  };

  /** Değişiklik sunucuya ulaşmadan ekranda olmuş gibi görünmez. geriAlinmaz: mesaj gitti. */
  const yaz = (is: KocKitapIsi, mesaj: string, sonra?: () => void, geriAlinmaz?: boolean) =>
    void calistir(
      () => servis.kocKitapYaz(oturum, is),
      ({ veri: v, geri }) => {
        al(v);
        sonra?.();
        const geriAl = () => void calistir(() => servis.kitapGeriAl(oturum, geri), (x) => { al(x); bildir('Geri alındı.'); }, 'Geri alınamadı. Bu arada başka bir değişiklik oldu.');
        bildir(mesaj, geriAlinmaz ? undefined : geriAl);
      },
      'Kaydedilemedi. Biraz sonra yeniden dene.',
    );

  return { veri, hata, mesgul, cevrimdisi, yenile, yaz };
}
