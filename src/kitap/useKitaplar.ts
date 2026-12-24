import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { kalici } from '../ortak/depo';
import { oturumDeposu, type Oturum } from '../ortak/oturum';
import { useCevrimdisi } from '../ortak/useCevrimdisi';
import { servis, UlasilamadiHatasi, type KitapIsi, type KitaplarBilgisi } from '../servis';
import { uygula } from './mantik';

// Gönderilmeyi bekleyen işler sırayla durur. Çıkış yapılsa da silinmez,
// aynı hesap yeniden girince gönderilir.
const anahtar = (o: Oturum) => 'kitap-kuyrugu.' + o.kullaniciAdi;
const kuyrukOku = (o: Oturum) => kalici.oku<KitapIsi[]>(anahtar(o)) ?? [];

/** Öğrencinin kitapları. Yazdığı hemen görünür, internet gelince sunucuya gider. */
export function useKitaplar(oturum: Oturum) {
  const depo = oturumDeposu(oturum);
  const cevrimdisi = useCevrimdisi();
  const [veri, setVeri] = useState(() => depo.oku<KitaplarBilgisi>('kitaplar'));
  const [kuyruk, setKuyruk] = useState(() => kuyrukOku(oturum));
  const [hata, setHata] = useState(false);
  const [gonderilemedi, setGonderilemedi] = useState(false);
  const acik = useRef(true);
  const gonderiyor = useRef(false);

  const kuyrukYaz = useCallback((l: KitapIsi[]) => {
    if (l.length) kalici.yaz(anahtar(oturum), l);
    else kalici.sil(anahtar(oturum));
    setKuyruk(l);
  }, [oturum]);

  const al = useCallback((v: KitaplarBilgisi) => {
    // Çıkış yapıldıktan sonra gelen yanıt cihaza yazılmaz.
    if (!acik.current) return;
    depo.yaz('kitaplar', v);
    setVeri(v);
  }, [depo]);

  const gonder = useCallback(async () => {
    if (gonderiyor.current) return;
    gonderiyor.current = true;
    try {
      for (let ilk; acik.current && (ilk = kuyrukOku(oturum)[0]); ) {
        const v = await servis.kitapYaz(oturum, ilk);
        kuyrukYaz(kuyrukOku(oturum).slice(1));
        al(v);
      }
      setGonderilemedi(false);
    } catch (e) {
      if (!(e instanceof UlasilamadiHatasi)) console.error(e);
      setGonderilemedi(true);
    } finally {
      gonderiyor.current = false;
    }
  }, [al, kuyrukYaz, oturum]);

  const yenile = useCallback(async () => {
    setHata(false);
    // Önce bekleyenler gider, yoksa sunucudan eski hâl gelir.
    await gonder();
    if (kuyrukOku(oturum).length && depo.oku('kitaplar')) return;
    try {
      const v = await servis.kitaplarOku(oturum);
      // Bu arada yazılan iş, kendi yanıtını getirir.
      if (!gonderiyor.current) al(v);
    } catch (e) {
      if (!(e instanceof UlasilamadiHatasi)) console.error(e);
      if (acik.current) setHata(true);
    }
  }, [al, depo, gonder, oturum]);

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

  const yaz = useCallback((is: KitapIsi) => {
    kuyrukYaz([...kuyrukOku(oturum), is]);
    void gonder();
  }, [gonder, kuyrukYaz, oturum]);

  const gorunen = useMemo(() => veri && kuyruk.reduce(uygula, veri), [veri, kuyruk]);
  return { veri: gorunen, hata: hata && !gorunen, cevrimdisi, yaz, yenile };
}
