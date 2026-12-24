import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { oturumDeposu, type Oturum } from '../ortak/oturum';
import { useIsKuyrugu, type IsKaynagi } from '../ortak/useIsKuyrugu';
import { servis, type Hesap, type Mesaj, type MesajEki, type MesajIsi, type MesajVerisi } from '../servis';
import { mesajUygula, okunmamisVar } from './mantik';

/** bitis: bu ana dek "Vazgeç" denebilir, iş sonra gider. */
export type MesajKuyrugu = MesajIsi & { bitis?: number };

export interface Taslak {
  yazi: string;
  ekler: MesajEki[];
}
const BOS: Taslak = { yazi: '', ekler: [] };

const kaynakKur = (ben: Mesaj['kim']): IsKaynagi<MesajVerisi, MesajKuyrugu> => ({
  ad: 'mesajlar',
  kuyruk: 'mesaj-kuyrugu',
  gizli: true,
  oku: servis.mesajlariOku,
  yaz: (h, { bitis: _, ...is }) => servis.mesajYaz(h, is as MesajIsi),
  uygula: (v, is) => mesajUygula(v, is, ben, true),
  bekle: (is) => (is.bitis ?? 0) - Date.now(),
});
const KAYNAK = { koc: kaynakKur('koc'), karsi: kaynakKur('karsi') };

function useKutu(oturum: Oturum) {
  const ben: Mesaj['kim'] = oturum.rol === 'koc' ? 'koc' : 'karsi';
  const b = useIsKuyrugu(oturum, KAYNAK[ben]);
  const { yaz: ekle, yenile, veri } = b;
  const depo = oturumDeposu(oturum);
  const [taslaklar, setTaslaklar] = useState<Record<string, Taslak>>(() => depo.oku('mesaj-taslagi') ?? {});
  const [simdi, setSimdi] = useState(Date.now);

  // Yeni mesaj ve kalan süre için dakikada bir bakılır.
  useEffect(() => {
    const t = setInterval(() => {
      setSimdi(Date.now());
      if (document.visibilityState === 'visible') void yenile();
    }, 60_000);
    return () => clearInterval(t);
  }, [yenile]);
  useEffect(() => setSimdi(Date.now()), [veri]);

  const taslakYaz = useCallback((id: string, f: (t: Taslak) => Partial<Taslak>) => {
    setTaslaklar((l) => {
      const eski = l[id] ?? BOS;
      const yeni = { ...l, [id]: { ...eski, ...f(eski) } };
      depo.yaz('mesaj-taslagi', yeni);
      return yeni;
    });
  }, [depo]);

  const sure = (veri?.ayar.vazgecSaniye ?? 10) * 1000;
  return useMemo(() => {
    const gitmiyor = b.cevrimdisi || b.gonderilemedi;
    return {
      ...b,
      ben,
      hesap: oturum as Hesap,
      simdi,
      gitmiyor,
      yaz: (is: MesajIsi, geriAlinir?: boolean) => ekle(geriAlinir ? { ...is, bitis: Date.now() + sure } : is),
      taslak: (id: string) => taslaklar[id] ?? BOS,
      taslakYaz,
      yarim: Object.values(taslaklar).some((t) => t.yazi.trim() || t.ekler.length),
      yeni: !!veri?.yazismalar.some((y) => okunmamisVar(y, ben)),
    };
  }, [b, ben, oturum, simdi, ekle, sure, taslaklar, taslakYaz, veri]);
}
export type Kutu = ReturnType<typeof useKutu>;

const Baglam = createContext<Kutu | null>(null);

/** Bütün ekranları sarar: sayfadan çıkılsa da yazılan mesaj gider, yeni mesaj her yerde görünür. */
export function MesajSaglayici({ oturum, children }: { oturum: Oturum; children: ReactNode }) {
  return <Baglam value={useKutu(oturum)}>{children}</Baglam>;
}
export const useMesajlar = () => useContext(Baglam)!;

export const mesajKimligi = () => 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
