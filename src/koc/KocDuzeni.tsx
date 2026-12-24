import type { ReactNode } from 'react';
import { git, yerineGit } from '../ortak/yol';
import { useGenis } from './Cerceve';

const MENU = [
  ['Bugün', 'M5 12l5 5L20 7'],
  ['Öğrenciler', 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21c0-4 3-6 7-6s7 2 7 6M16 3.5a4 4 0 0 1 0 7M18 15.5c2.5 .8 4 2.7 4 5.5'],
  ['Program', 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4'],
  ['Mesajlar', 'M4 5h16v11H9l-5 4z'],
];

export interface MenuDugmesi { ad: string; ikon: string; simdi: boolean; ac: () => void; sinif?: string }

/** Koçun menüsüyle ortak iskelet. */
export function KocDuzeni({ bolum, ...p }: Omit<Parameters<typeof Duzen>[0], 'menu'> & { bolum: 'Bugün' | 'Öğrenciler' | 'Program' | 'Mesajlar' }) {
  const ac = (ad: string) => () => {
    if (ad === 'Bugün') yerineGit('');
    else if (ad === 'Program') git('program');
    // Öğrenci listesi yazılana dek denemeler açılır.
    else if (ad === 'Öğrenciler') git('karneler');
    else git('mesajlar');
  };
  return <Duzen {...p} sinif={bolum === 'Mesajlar' ? 'mesaj-duzeni' : p.sinif} menu={MENU.map(([ad, ikon]) => ({ ad, ikon, simdi: ad === bolum, ac: ac(ad) }))} />;
}

/** Telefonda menü altta, bilgisayarda solda, açılan iş sağda. */
export function Duzen({ menu, sinif = '', pencere, bosYan, alt, bildirim, children }: {
  menu: MenuDugmesi[];
  sinif?: string;
  pencere: ReactNode;
  bosYan?: string;
  /** Hep görünen alt şerit. */
  alt?: ReactNode;
  bildirim: ReactNode;
  children: ReactNode;
}) {
  const genis = useGenis();
  return (
    <div className={`koc ${alt ? 'altli' : ''} ${sinif}`}>
      <main><div className="sutun">{children}</div></main>
      {alt && <div className="alt">{alt}</div>}
      <nav aria-label="Ana menü">
        {menu.map(({ ad, ikon, simdi, ac, sinif: s }) => (
          <button type="button" key={ad} className={s} aria-current={simdi ? 'page' : undefined} onClick={ac}>
            <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={simdi ? 3 : 2} strokeLinecap="round" strokeLinejoin="round"><path d={ikon} /></svg>
            {ad}
          </button>
        ))}
      </nav>
      {genis ? <aside>{pencere || (bosYan && <p>{bosYan}</p>)}</aside> : pencere}
      {/* Telefonda pencere açıkken bildirim onun içinde görünür. */}
      {(genis || !pencere) && bildirim}
    </div>
  );
}
