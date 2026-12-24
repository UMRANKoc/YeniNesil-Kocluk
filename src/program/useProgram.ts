import { useCallback, useEffect, useRef, useState } from 'react';
import { oturumDeposu, type Oturum } from '../ortak/oturum';
import { useCevrimdisi } from '../ortak/useCevrimdisi';
import { servis, UlasilamadiHatasi, type ProgramBilgisi, type ProgramTaslagi } from '../servis';
import { yeniTaslak } from './mantik';

interface Yerel {
  bilgi: ProgramBilgisi;
  taslak: ProgramTaslagi;
  /** Son değişiklik sunucuya henüz ulaşmadı. */
  kirli: boolean;
}

/** Öğrencinin haftası. Her değişiklik önce bu cihaza, sonra sunucuya yazılır. */
export function useProgram(oturum: Oturum, ogrenci: string) {
  const depo = oturumDeposu(oturum);
  const anahtar = 'program.' + ogrenci;
  const cevrimdisi = useCevrimdisi();
  const [yerel, setYerel] = useState(() => depo.oku<Yerel>(anahtar));
  const [hal, setHal] = useState<'yukleniyor' | 'hazir' | 'hata'>('yukleniyor');
  const [kaydedilemedi, setKaydedilemedi] = useState(false);
  const son = useRef(yerel);
  const surum = useRef(0);
  const kayit = useRef<Promise<void> | null>(null);
  const istek = useRef(0);
  const acik = useRef(true);

  const yaz = useCallback((y: Yerel) => {
    son.current = y;
    // Çıkış yapıldıktan sonra gelen yanıt cihaza yazılmaz.
    if (!acik.current) return;
    depo.yaz(anahtar, y);
    setYerel(y);
  }, [depo, anahtar]);

  const kaydet = useCallback(() => {
    kayit.current ??= (async () => {
      try {
        while (acik.current && son.current?.kirli) {
          const { bilgi, taslak } = son.current;
          await servis.programKaydet(oturum, bilgi.ogrenci.id, bilgi.hafta, taslak);
          if (son.current.taslak === taslak) yaz({ ...son.current, kirli: false });
        }
        setKaydedilemedi(false);
      } catch (e) {
        if (!(e instanceof UlasilamadiHatasi)) console.error(e);
        setKaydedilemedi(true);
      } finally {
        kayit.current = null;
      }
    })();
    return kayit.current;
  }, [oturum, yaz]);

  const yenile = useCallback(async () => {
    const benim = ++istek.current;
    const basta = surum.current;
    if (!son.current) setHal('yukleniyor');
    try {
      const bilgi = await servis.programOku(oturum, ogrenci);
      if (benim !== istek.current) return;
      const y = son.current;
      // Gönderilmemiş ya da bu arada yapılmış değişiklik sunucudaki eski hâlden önce gelir.
      const benimki = y?.bilgi.hafta === bilgi.hafta && (y.kirli || basta !== surum.current);
      yaz(benimki ? { ...y, bilgi } : { bilgi, taslak: bilgi.taslak ?? yeniTaslak(bilgi), kirli: false });
      setHal('hazir');
      if (benimki) void kaydet();
    } catch (e) {
      if (benim !== istek.current) return;
      if (!(e instanceof UlasilamadiHatasi)) console.error(e);
      setHal(son.current ? 'hazir' : 'hata');
    }
  }, [kaydet, ogrenci, oturum, yaz]);

  useEffect(() => {
    acik.current = true;
    if (!cevrimdisi || !son.current) void yenile();
    else setHal('hazir');
    const gorundu = () => document.visibilityState === 'visible' && void yenile();
    document.addEventListener('visibilitychange', gorundu);
    return () => {
      acik.current = false;
      istek.current++;
      document.removeEventListener('visibilitychange', gorundu);
    };
  }, [yenile, cevrimdisi]);

  useEffect(() => {
    if (!kaydedilemedi || cevrimdisi) return;
    const t = setInterval(kaydet, 20_000);
    return () => clearInterval(t);
  }, [kaydedilemedi, cevrimdisi, kaydet]);

  const degistir = useCallback((taslak: ProgramTaslagi) => {
    if (!son.current) return;
    surum.current++;
    yaz({ ...son.current, taslak, kirli: true });
    void kaydet();
  }, [kaydet, yaz]);

  /** Gönderir ya da geri çeker. Yoldaki kayıt beklenir ki eski taslak sonradan gelmesin. */
  const sunucuda = useCallback(async (ne: 'programGonder' | 'programGeriCek') => {
    await kayit.current;
    const { bilgi, taslak } = son.current!;
    const yeni = ne === 'programGonder' ? await servis.programGonder(oturum, ogrenci, bilgi.hafta, taslak) : await servis.programGeriCek(oturum, ogrenci, bilgi.hafta);
    istek.current++;
    yaz({ bilgi: yeni, taslak: yeni.taslak ?? taslak, kirli: false });
    setKaydedilemedi(false);
    return yeni;
  }, [ogrenci, oturum, yaz]);

  return { bilgi: yerel?.bilgi, taslak: yerel?.taslak, hal: yerel && hal === 'yukleniyor' ? 'hazir' as const : hal, cevrimdisi, kaydedilemedi, degistir, sunucuda, yenile };
}
