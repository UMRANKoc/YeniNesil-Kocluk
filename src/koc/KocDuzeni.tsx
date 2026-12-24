import type { ReactNode } from 'react';
import { git, yerineGit } from '../ortak/yol';
import { useGenis } from './Cerceve';

const MENU = [
  ['Bugün', 'M5 12l5 5L20 7'],
  ['Öğrenciler', 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21c0-4 3-6 7-6s7 2 7 6M16 3.5a4 4 0 0 1 0 7M18 15.5c2.5 .8 4 2.7 4 5.5'],
  ['Program', 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4'],
  ['Mesajlar', 'M4 5h16v11H9l-5 4z'],
];

/** Koç ekranlarının ortak iskeleti: telefonda menü altta, bilgisayarda solda, açılan iş sağda. */
export function KocDuzeni({ bolum, pencere, bosYan, alt, bildir, bildirim, children }: {
  bolum: 'Bugün' | 'Öğrenciler' | 'Program';
  pencere: ReactNode;
  bosYan?: string;
  /** Hep görünen alt şerit. */
  alt?: ReactNode;
  bildir: (m: string) => void;
  bildirim: ReactNode;
  children: ReactNode;
}) {
  const genis = useGenis();
  const ac = (ad: string) => () => {
    if (ad === 'Bugün') yerineGit('');
    else if (ad === 'Program') git('program');
    // Öğrenci listesi yazılana dek denemeler açılır.
    else if (ad === 'Öğrenciler') git('karneler');
    else bildir(`${ad} ekranı henüz hazır değil.`);
  };
  return (
    <div className={alt ? 'koc altli' : 'koc'}>
      <main><div className="sutun">{children}</div></main>
      {alt && <div className="alt">{alt}</div>}
      <nav aria-label="Ana menü">
        {MENU.map(([ad, ikon]) => (
          <button type="button" key={ad} aria-current={ad === bolum ? 'page' : undefined} onClick={ac(ad)}>
            <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={ad === bolum ? 3 : 2} strokeLinecap="round" strokeLinejoin="round"><path d={ikon} /></svg>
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
