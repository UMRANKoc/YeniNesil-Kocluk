import { useState } from 'react';
import { oturumDeposu, type Oturum } from '../ortak/oturum';
import { useCevrimdisi } from '../ortak/useCevrimdisi';
import { servis, UlasilamadiHatasi, type BugunVerisi } from '../servis';
import { ayni, SORULAR, type Yanit } from './mantik';

/** Yanıtlar yalnız ekranın belleğinde durur, cihaza yazılmaz. */
export function useYoklama(oturum: Oturum, veri: BugunVerisi | null, yenile: () => Promise<void>) {
  const [y, setY] = useState<(number | null | undefined)[]>([]);
  const [giden, setGiden] = useState<Yanit | null>(null);
  const [mesgul, setMesgul] = useState(false);
  const [uyari, setUyari] = useState('');
  const depo = oturumDeposu(oturum);
  const [, tazele] = useState(0);
  const kapanis = veri?.yoklama?.kapanis;
  const kapat = (deger?: string) => {
    depo.yaz('yoklama-kapali', deger);
    tazele((n) => n + 1);
  };
  const cevrimdisi = useCevrimdisi();
  const durum = giden && veri?.yoklama?.durum !== 'okundu' ? 'gonderildi' : veri?.yoklama?.durum;

  async function dene<T>(is: () => Promise<T>) {
    if (mesgul) return null;
    setMesgul(true);
    setUyari('');
    try {
      return { deger: await is() };
    } catch (e) {
      if (!(e instanceof UlasilamadiHatasi)) console.error(e);
      setUyari(navigator.onLine ? 'Gönderilemedi.' : 'İnternet yok. Henüz gönderilmedi.');
      return null;
    } finally {
      setMesgul(false);
    }
  }

  return {
    y,
    durum,
    mesgul,
    uyari,
    cevrimdisi,
    kapanis,
    /** Bugünlük "Şimdi değil" dedi ya da bu haftayı geçti; kart tek satıra iner. */
    sonra: !!veri && [veri.tarih, `hafta ${kapanis}`].includes(depo.oku('yoklama-kapali') ?? ''),
    /** Gönderdikten sonra değiştirdi ama yeniden göndermedi. */
    fark: !!giden && y.length > 0 && !ayni(y, giden),
    sec: (i: number, v: number | null) => {
      setUyari('');
      setY((o) => SORULAR.map((_, j) => (j === i ? v : o[j])));
    },
    vazgec: () => setY(giden ?? []),
    ertele: () => kapat(veri?.tarih),
    haftayiGec: () => kapat(`hafta ${kapanis}`),
    /** Daha önce gönderdiği yanıtı değiştirmek için getirir. */
    getir: async () => {
      if (giden) return true;
      const s = await dene(() => servis.yoklamaYanitim(oturum));
      if (!s) return false;
      setGiden(s.deger);
      setY(s.deger ?? []);
      return true;
    },
    gonder: async () => {
      const yanit = SORULAR.map((_, i) => y[i] ?? null);
      const s = await dene(() => (navigator.onLine ? servis.yoklamaGonder(oturum, yanit) : Promise.reject(new UlasilamadiHatasi('internet'))));
      if (!s) return 'gitmedi' as const;
      void yenile();
      // Koç bu sırada okuduysa yanıt artık değişmez.
      if (!s.deger) {
        setY([]);
        setGiden(null);
        return 'okundu' as const;
      }
      setGiden(yanit);
      setY(yanit);
      return 'gitti' as const;
    },
  };
}
export type YoklamaDefteri = ReturnType<typeof useYoklama>;
