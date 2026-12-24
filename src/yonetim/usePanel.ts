import { useCallback, useEffect, useState } from 'react';
import type { Oturum } from '../ortak/oturum';
import { useCevrimdisi } from '../ortak/useCevrimdisi';
import { servis, UlasilamadiHatasi } from '../servis';
import type { YonetimIsi, YonetimSonucu, YonetimVerisi } from './tipler';

interface KodSorusu { is: YonetimIsi; her: boolean; sonra?: (s: YonetimSonucu) => void }

/** Bilgi yalnız ekranın belleğinde durur, cihaza yazılmaz. */
export function usePanel(oturum: Oturum, bildir: (m: string, geri?: () => void) => void) {
  const [veri, setVeri] = useState<YonetimVerisi | null>(null);
  const [hata, setHata] = useState(false);
  const [mesgul, setMesgul] = useState(false);
  const [uyari, setUyari] = useState('');
  const [kod, setKod] = useState<KodSorusu | null>(null);
  const cevrimdisi = useCevrimdisi();

  const yenile = useCallback(async () => {
    setHata(false);
    try {
      setVeri(await servis.yonetimVerisi(oturum));
    } catch (e) {
      if (!(e instanceof UlasilamadiHatasi)) console.error(e);
      setHata(true);
    }
  }, [oturum]);
  useEffect(() => void yenile(), [yenile]);

  async function islet(is: YonetimIsi, sonra?: (s: YonetimSonucu) => void, kodu?: string) {
    if (mesgul) return;
    setMesgul(true);
    setUyari('');
    try {
      const y = await servis.yonetimIsi(oturum, is, kodu);
      if (y.hal === 'red') {
        setKod(null);
        setUyari(y.neden);
      } else if (y.hal === 'kod') {
        setKod({ is, her: y.her, sonra });
        if (y.uymadi) setUyari('Kod uymadı. Uygulamadaki yeni kodu yaz.');
      } else {
        setKod(null);
        setVeri(y.veri);
        if (y.sonuc.mesaj) bildir(y.sonuc.mesaj, y.sonuc.geriAlinir ? () => void islet({ tur: 'geriAl' }) : undefined);
        sonra?.(y.sonuc);
      }
    } catch (e) {
      if (!(e instanceof UlasilamadiHatasi)) console.error(e);
      const m = `${navigator.onLine ? '' : 'İnternet yok. '}Kaydedilmedi. Yazdıkların burada.`;
      setUyari(m);
      if (is.tur === 'geriAl' || is.tur === 'dosyaAc' || is.tur === 'fiyatlariKapat') bildir(is.tur === 'dosyaAc' ? 'Şu an açılamadı. Öğrenci dosyası, kaydı tutulmadan açılmaz.' : m);
    } finally {
      setMesgul(false);
    }
  }

  return {
    veri, hata, mesgul, uyari, setUyari, cevrimdisi, yenile, islet,
    kod: kod && { her: kod.her, vazgec: () => { setKod(null); setUyari(''); }, dogrula: (k: string) => islet(kod.is, kod.sonra, k) },
  };
}
export type Panel = ReturnType<typeof usePanel>;
