import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { UlasilamadiHatasi, type Hesap } from '../servis';
import { kalici } from './depo';
import { oturumDeposu, type Oturum } from './oturum';
import { useCevrimdisi } from './useCevrimdisi';

export interface IsKaynagi<V, I> {
  /** Cihazdaki son hâlin adı. */
  ad: string;
  kuyruk: string;
  oku: (h: Hesap) => Promise<V>;
  yaz: (h: Hesap, is: I) => Promise<V>;
  /** Sunucuyla aynı kural. */
  uygula: (v: V, is: I) => V;
}

/** Öğrencinin yazdığı hemen görünür, internet gelince sunucuya gider. kaynak bileşen dışında tanımlanır. */
export function useIsKuyrugu<V, I>(oturum: Oturum, kaynak: IsKaynagi<V, I>) {
  // Gönderilmeyi bekleyen işler sırayla durur. Çıkış yapılsa da silinmez,
  // aynı hesap yeniden girince gönderilir.
  const anahtar = kaynak.kuyruk + '.' + oturum.kullaniciAdi;
  const kuyrukOku = useCallback(() => kalici.oku<I[]>(anahtar) ?? [], [anahtar]);
  const depo = oturumDeposu(oturum);
  const cevrimdisi = useCevrimdisi();
  const [veri, setVeri] = useState(() => depo.oku<V>(kaynak.ad));
  const [kuyruk, setKuyruk] = useState(kuyrukOku);
  const [hata, setHata] = useState(false);
  const [gonderilemedi, setGonderilemedi] = useState(false);
  const acik = useRef(true);
  const gonderiyor = useRef(false);

  const kuyrukYaz = useCallback((l: I[]) => {
    if (l.length) kalici.yaz(anahtar, l);
    else kalici.sil(anahtar);
    setKuyruk(l);
  }, [anahtar]);

  const al = useCallback((v: V) => {
    // Çıkış yapıldıktan sonra gelen yanıt cihaza yazılmaz.
    if (!acik.current) return;
    depo.yaz(kaynak.ad, v);
    setVeri(v);
  }, [depo, kaynak]);

  const gonder = useCallback(async () => {
    if (gonderiyor.current) return;
    gonderiyor.current = true;
    try {
      for (let ilk; acik.current && (ilk = kuyrukOku()[0]); ) {
        const v = await kaynak.yaz(oturum, ilk);
        kuyrukYaz(kuyrukOku().slice(1));
        al(v);
      }
      setGonderilemedi(false);
    } catch (e) {
      if (!(e instanceof UlasilamadiHatasi)) console.error(e);
      setGonderilemedi(true);
    } finally {
      gonderiyor.current = false;
    }
  }, [al, kaynak, kuyrukOku, kuyrukYaz, oturum]);

  const yenile = useCallback(async () => {
    setHata(false);
    // Önce bekleyenler gider, yoksa sunucudan eski hâl gelir.
    await gonder();
    if (kuyrukOku().length && depo.oku(kaynak.ad)) return;
    try {
      const v = await kaynak.oku(oturum);
      // Bu arada yazılan iş, kendi yanıtını getirir.
      if (!gonderiyor.current) al(v);
    } catch (e) {
      if (!(e instanceof UlasilamadiHatasi)) console.error(e);
      if (acik.current) setHata(true);
    }
  }, [al, depo, gonder, kaynak, kuyrukOku, oturum]);

  useEffect(() => {
    acik.current = true;
    void yenile();
    const gorundu = () => document.visibilityState === 'visible' && void yenile();
    document.addEventListener('visibilitychange', gorundu);
    return () => {
      acik.current = false;
      document.removeEventListener('visibilitychange', gorundu);
    };
  }, [yenile, cevrimdisi]);

  useEffect(() => {
    if (!gonderilemedi || cevrimdisi) return;
    const t = setInterval(gonder, 20_000);
    return () => clearInterval(t);
  }, [gonderilemedi, cevrimdisi, gonder]);

  const yaz = useCallback((is: I) => {
    kuyrukYaz([...kuyrukOku(), is]);
    void gonder();
  }, [gonder, kuyrukOku, kuyrukYaz]);

  const gorunen = useMemo(() => veri && kuyruk.reduce(kaynak.uygula, veri), [veri, kuyruk, kaynak]);
  return { veri: gorunen, hata: hata && !gorunen, cevrimdisi, yaz, yenile, al, bekleyen: kuyruk.length > 0 };
}
