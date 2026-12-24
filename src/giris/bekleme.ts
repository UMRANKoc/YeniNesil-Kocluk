import { useEffect, useState } from 'react';
import { kalici } from '../ortak/depo';
import type { Bekleme } from '../servis';

/** 5 yanlıştan sonraki ara. Sayfa yenilense de geri sayım sürer. */
export function useBekleme(hangi: 'sifre' | 'kod' | 'yedek', siz: boolean) {
  const anahtar = 'bekleme.' + hangi;
  const [bekleme, setBekleme] = useState(() => kalici.oku<Bekleme>(anahtar));
  const [simdi, setSimdi] = useState(Date.now);
  const kalan = bekleme ? Math.ceil((bekleme.bitis - simdi) / 1000) : 0;
  const bekliyor = kalan > 0;

  useEffect(() => {
    if (!bekliyor) return;
    const t = setInterval(() => setSimdi(Date.now()), 500);
    return () => clearInterval(t);
  }, [bekliyor]);

  return {
    bekliyor,
    basla(b: Bekleme) {
      kalici.yaz(anahtar, b);
      setSimdi(Date.now());
      setBekleme(b);
    },
    uyari: bekliyor
      ? `Biraz ara verelim. ${bekleme!.dakika} dakika sonra yeniden ${siz ? 'deneyebilirsiniz. Hesabınız' : 'deneyebilirsin. Hesabın'} kapanmadı.`
      : '',
    sayim: bekliyor ? `${Math.floor(kalan / 60)}:${String(kalan % 60).padStart(2, '0')}` : undefined,
  };
}
