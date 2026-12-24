import { useCallback, useEffect, useRef, useState } from 'react';
import type { Oturum } from '../ortak/oturum';
import { useCevrimdisi } from '../ortak/useCevrimdisi';
import { KuralHatasi, servis, UlasilamadiHatasi, type KocKarneIsi, type KocKarneVerisi } from '../servis';

/** Koçun yüklediği karneler. Dosya sınıfın verisidir, cihazda saklanmaz. */
export function useKarneler(oturum: Oturum, bildir: (m: string) => void) {
  const cevrimdisi = useCevrimdisi();
  const [veri, setVeri] = useState<KocKarneVerisi | null>(null);
  const [hata, setHata] = useState(false);
  const [mesgul, setMesgul] = useState(false);
  const istek = useRef(0);
  const kaydediyor = useRef(false);

  const yenile = useCallback(async () => {
    if (kaydediyor.current) return;
    const benim = ++istek.current;
    setHata(false);
    try {
      const v = await servis.kocKarneleri(oturum);
      if (benim === istek.current) setVeri(v);
    } catch (e) {
      if (!(e instanceof UlasilamadiHatasi)) console.error(e);
      if (benim === istek.current) setHata(true);
    }
  }, [oturum]);

  useEffect(() => {
    void yenile();
    const gorundu = () => document.visibilityState === 'visible' && void yenile();
    document.addEventListener('visibilitychange', gorundu);
    return () => {
      istek.current++;
      document.removeEventListener('visibilitychange', gorundu);
    };
  }, [yenile, cevrimdisi]);

  // Okuma sunucuda sürer, koç sayfadan çıkabilir.
  const okunuyor = !!veri?.okuma && !cevrimdisi;
  useEffect(() => {
    if (!okunuyor) return;
    const t = setInterval(yenile, 700);
    return () => clearInterval(t);
  }, [okunuyor, yenile]);

  const calistir = async (is: () => Promise<KocKarneVerisi>, sonra: (v: KocKarneVerisi) => void, olmadi: string) => {
    if (kaydediyor.current) return;
    if (cevrimdisi) return bildir('İnternet yok. Bağlanınca yapabilirsin.');
    kaydediyor.current = true;
    setMesgul(true);
    const benim = ++istek.current;
    try {
      const v = await is();
      if (benim !== istek.current) return;
      setVeri(v);
      sonra(v);
    } catch (e) {
      const kural = e instanceof KuralHatasi;
      if (!kural && !(e instanceof UlasilamadiHatasi)) console.error(e);
      if (benim === istek.current) bildir(kural ? e.message : olmadi);
    } finally {
      kaydediyor.current = false;
      setMesgul(false);
    }
  };

  const yaz = (is: KocKarneIsi, sonra: (v: KocKarneVerisi) => void = () => {}) =>
    void calistir(() => servis.kocKarneYaz(oturum, is), sonra, 'Kaydedilemedi. Biraz sonra yeniden dene.');
  const yukle = (dosyalar: File[]) => void calistir(() => servis.karneleriYukle(oturum, dosyalar), () => {}, 'Yüklenemedi. Biraz sonra yeniden dene.');

  return { veri, hata, mesgul, cevrimdisi, yenile, yaz, yukle };
}
export type KarneIsleri = ReturnType<typeof useKarneler>;
