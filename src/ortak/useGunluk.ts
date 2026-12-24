import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { KuralHatasi, UlasilamadiHatasi, type Hesap } from '../servis';
import { kuyrugaEkle, kuyrukOku, kuyruktanCikar, kuyrukUygula } from './kuyruk';
import { oturumDeposu, type Oturum } from './oturum';
import { bugunTarihi } from './tarih';

type Hal = 'yukleniyor' | 'hazir' | 'hata';

export interface Kaynak<V, T> {
  getir(hesap: Hesap): Promise<V>;
  gonder(hesap: Hesap, tarih: string, id: string, isaret: T | null): Promise<void>;
}

/**
 * Günün verisi ve üstüne yapılan işaretler. Son görülen cihazda durur, internet
 * yokken de açılır. kaynak bileşenin dışında tanımlanmalıdır.
 */
export function useGunluk<T, V extends { tarih: string; isaretler: Record<string, T> }>(oturum: Oturum, kaynak: Kaynak<V, T>) {
  const depo = oturumDeposu(oturum);
  const [veri, setVeri] = useState(() => {
    const v = depo.oku<V>('bugun');
    return v?.tarih === bugunTarihi() ? v : null;
  });
  const [hal, setHal] = useState<Hal>(veri ? 'hazir' : 'yukleniyor');
  const [cevrimdisi, setCevrimdisi] = useState(!navigator.onLine);
  const [kuyruk, setKuyruk] = useState(() => kuyrukOku<T>(oturum));
  const [gonderilemedi, setGonderilemedi] = useState(false);
  /** Sunucunun geri çevirdiği son işaret ve nedeni. */
  const [reddedilen, setReddedilen] = useState<{ id: string; neden: string } | null>(null);
  const acik = useRef(true);
  const gonderiyor = useRef(false);
  const istek = useRef(0);
  const gonderilen = useRef(0);
  const veriRef = useRef(veri);

  const veriYaz = useCallback((v: V) => {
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
      for (let ilk; acik.current && (ilk = kuyrukOku<T>(oturum)[0]); ) {
        const kabul = await kaynak.gonder(oturum, ilk.tarih, ilk.id, ilk.isaret).then(() => true, (e) => {
          // Sunucunun reddettiği işaret yeniden denenmez: koç görevi kapatmış ya da değiştirmiştir.
          if (e instanceof KuralHatasi) {
            setReddedilen({ id: ilk.id, neden: e.message });
            return false;
          }
          throw e;
        });
        const v = veriRef.current;
        if (kabul && v?.tarih === ilk.tarih) veriYaz({ ...v, isaretler: kuyrukUygula(v.isaretler, [ilk], ilk.tarih) });
        gonderilen.current++;
        kuyruktanCikar(oturum, ilk);
        setKuyruk(kuyrukOku<T>(oturum));
      }
      setGonderilemedi(false);
    } catch (e) {
      if (!(e instanceof UlasilamadiHatasi)) console.error(e);
      setGonderilemedi(true);
    } finally {
      gonderiyor.current = false;
    }
  }, [kaynak, oturum, veriYaz]);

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
      let v: V;
      let once: number;
      do {
        // Yanıt yoldayken işaret gönderildiyse gelen bilgi eskidir, yeniden istenir.
        once = gonderilen.current;
        v = await kaynak.getir(oturum);
        if (benim !== istek.current) return;
      } while (once !== gonderilen.current);
      veriYaz(v);
      setHal('hazir');
    } catch (e) {
      if (benim !== istek.current) return;
      if (!(e instanceof UlasilamadiHatasi)) console.error(e);
      // Elde bugünün verisi varsa kişi onunla sürdürür.
      setHal(veriRef.current ? 'hazir' : 'hata');
    }
  }, [gonder, kaynak, oturum, veriYaz]);

  useEffect(() => {
    acik.current = true;
    void yenile();
    const baglandi = () => {
      setCevrimdisi(false);
      void yenile();
    };
    const koptu = () => setCevrimdisi(true);
    // Uygulama gün değiştikten sonra açılırsa yeni günün verisi gelir.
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

  const isaretle = useCallback((id: string, isaret: T | null) => {
    const v = veriRef.current;
    if (!v) return;
    kuyrugaEkle(oturum, { tarih: v.tarih, id, isaret });
    setKuyruk(kuyrukOku<T>(oturum));
    void gonder();
  }, [gonder, oturum]);

  const isaretler = useMemo(() => (veri ? kuyrukUygula(veri.isaretler, kuyruk, veri.tarih) : {}), [veri, kuyruk]);
  const bekliyor = cevrimdisi || gonderilemedi;
  const gonderilmedi = useCallback((id: string) => bekliyor && kuyruk.some((x) => x.id === id && x.tarih === veri?.tarih), [bekliyor, kuyruk, veri]);

  return { veri, hal, cevrimdisi, isaretler, gonderilmedi, reddedilen, isaretle, yenile };
}
