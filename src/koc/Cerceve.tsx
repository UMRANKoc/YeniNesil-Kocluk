import { useSyncExternalStore, type ReactNode } from 'react';
import { Pencere } from '../ortak/Pencere';

const GENIS = matchMedia('(min-width: 960px)');
export const useGenis = () => useSyncExternalStore((f) => { GENIS.addEventListener('change', f); return () => GENIS.removeEventListener('change', f); }, () => GENIS.matches);

interface CerceveProps { ust: string; baslik: string; kapat: () => void; gonder?: () => void; bildirim: ReactNode; children: ReactNode }

/** Telefonda alttan açılır, bilgisayarda listenin sağında durur. */
export function Cerceve({ bildirim, ...p }: CerceveProps) {
  const genis = useGenis();
  if (!genis) return <Pencere {...p}>{p.children}{bildirim}</Pencere>;
  return (
    <section className="pencere yanda" aria-labelledby="pencere-baslik">
      <form noValidate onSubmit={(e) => { e.preventDefault(); p.gonder?.(); }}>
        <p className="soluk">{p.ust}</p>
        <h2 id="pencere-baslik">{p.baslik}</h2>
        {p.children}
      </form>
    </section>
  );
}

export const Uyari = ({ children }: { children: string }) => <p role="status" className="dikkat" hidden={!children}>{children}</p>;
