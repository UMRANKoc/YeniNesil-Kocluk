import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { oturumDeposu, type Oturum } from '../ortak/oturum';
import { bugunTarihi } from '../ortak/tarih';
import { servis, UlasilamadiHatasi, type BugunVerisi, type Isaret } from '../servis';
import { kuyrugaEkle, kuyrukOku, kuyruktanCikar, kuyrukUygula } from './kuyruk';

type Hal = 'yukleniyor' | 'hazir' | 'hata';

/** Günün verisi. Son görülen program cihazda durur, internet yokken de açılır. */
export function useBugun(oturum: Oturum) {
  const depo = oturumDeposu(oturum);
  const [veri, setVeri] = useState(() => {
    const v = depo.oku<BugunVerisi>('bugun');
    return v?.tarih === bugunTarihi() ? v : null;
  });
  const [hal, setHal] = useState<Hal>(veri ? 'hazir' : 'yukleniyor');
  const [cevrimdisi, setCevrimdisi] = useState(!navigator.onLine);
  const [kuyruk, setKuyruk] = useState(() => kuyrukOku(oturum.kullaniciAdi));
  const [gonderilemedi, setGonderilemedi] = useState(false);
  const acik = useRef(true);
  const gonderiyor = useRef(false);
  const istek = useRef(0);
  const gonderilen = useRef(0);
  const veriRef = useRef(veri);

  const veriYaz = useCallback((v: BugunVerisi) => {
    veriRef.current = v;
    // Çıkış yapıldıktan sonra gelen yanıt cihaza yazılmaz.
    if (!acik.current) return;
    depo.yaz('bugun', v);
    setVeri(v);
  }, [depo]);

  const gonder = useCallback(async () => {
    if (gonderiyor.current) return;
    gonderiyor.current = true;
    try {
      for (let ilk; acik.current && (ilk = kuyrukOku(oturum.kullaniciAdi)[0]); ) {
        await servis.isaretGonder(oturum, ilk.tarih, ilk.gorevId, ilk.isaret);
        const v = veriRef.current;
        if (v?.tarih === ilk.tarih) veriYaz({ ...v, isaretler: kuyrukUygula(v.isaretler, [ilk], ilk.tarih) });
        gonderilen.current++;
        kuyruktanCikar(oturum.kullaniciAdi, ilk);
        setKuyruk(kuyrukOku(oturum.kullaniciAdi));
      }
      setGonderilemedi(false);
    } catch (e) {
      if (!(e instanceof UlasilamadiHatasi)) console.error(e);
      setGonderilemedi(true);
    } finally {
      gonderiyor.current = false;
    }
  }, [oturum, veriYaz]);

  const yenile = useCallback(async () => {
    const benim = ++istek.current;
    if (veriRef.current?.tarih !== bugunTarihi()) {
      veriRef.current = null;
      setVeri(null);
    }
    if (!veriRef.current) setHal('yukleniyor');
    // Önce bekleyen işaretler gider, yoksa sunucudan eski hâl gelir.
    await gonder();
    try {
      let v: BugunVerisi;
      let once: number;
      do {
        // Yanıt yoldayken işaret gönderildiyse gelen bilgi eskidir, yeniden istenir.
        once = gonderilen.current;
        v = await servis.bugunuGetir(oturum);
        if (benim !== istek.current) return;
      } while (once !== gonderilen.current);
      veriYaz(v);
      setHal('hazir');
    } catch (e) {
      if (benim !== istek.current) return;
      if (!(e instanceof UlasilamadiHatasi)) console.error(e);
      // Elde bugünün programı varsa öğrenci onunla sürdürür.
      setHal(veriRef.current ? 'hazir' : 'hata');
    }
  }, [gonder, oturum, veriYaz]);

  useEffect(() => {
    acik.current = true;
    void yenile();
    const baglandi = () => {
      setCevrimdisi(false);
      void yenile();
    };
    const koptu = () => setCevrimdisi(true);
    // Uygulama gün değiştikten sonra açılırsa yeni günün programı gelir.
    const gorundu = () => document.visibilityState === 'visible' && void yenile();
    window.addEventListener('online', baglandi);
    window.addEventListener('offline', koptu);
    document.addEventListener('visibilitychange', gorundu);
    return () => {
      acik.current = false;
      istek.current++;
      window.removeEventListener('online', baglandi);
      window.removeEventListener('offline', koptu);
      document.removeEventListener('visibilitychange', gorundu);
    };
  }, [yenile]);

  useEffect(() => {
    if (!gonderilemedi || cevrimdisi) return;
    const t = setInterval(gonder, 20_000);
    return () => clearInterval(t);
  }, [gonderilemedi, cevrimdisi, gonder]);

  const isaretle = useCallback((gorevId: string, isaret: Isaret | null) => {
    const v = veriRef.current;
    if (!v) return;
    kuyrugaEkle(oturum.kullaniciAdi, { tarih: v.tarih, gorevId, isaret });
    setKuyruk(kuyrukOku(oturum.kullaniciAdi));
    void gonder();
  }, [gonder, oturum]);

  const isaretler = useMemo(() => (veri ? kuyrukUygula(veri.isaretler, kuyruk, veri.tarih) : {}), [veri, kuyruk]);
  const bekliyor = cevrimdisi || gonderilemedi;
  const gonderilmedi = useCallback((id: string) => bekliyor && kuyruk.some((x) => x.gorevId === id && x.tarih === veri?.tarih), [bekliyor, kuyruk, veri]);

  return { veri, hal, cevrimdisi, isaretler, gonderilmedi, isaretle, yenile };
}
