import { useMesajlar } from '../mesaj/MesajSaglayici';

const MENU = [
  ['Haftalık özet', 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4M8 15l2.5 2 5-4'],
  ['Denemeler', 'M4 20h16M7 16v-5M12 16V6M17 16v-8'],
  ['Mesajlar', 'M4 5h16v11H9l-5 4z'],
  ['Randevu', 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2'],
];

/** oniz: öğrenci önizlerken son iki düğme çalışmaz. */
export function VeliMenusu({ bolum, oniz, ac }: { bolum: number; oniz?: boolean; ac: (i: number) => void }) {
  const { yeni } = useMesajlar();
  return (
    <nav aria-label="Ana menü">
      {MENU.map(([ad, ikon], i) => {
        const kapali = oniz && i > 1;
        return (
          <button type="button" key={ad} aria-current={i === bolum ? 'page' : undefined} aria-disabled={kapali || undefined} onClick={kapali ? undefined : () => ac(i)}>
            <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={i === bolum ? 3 : 2} strokeLinecap="round" strokeLinejoin="round"><path d={ikon} /></svg>
            {ad}
            {i === 2 && !oniz && yeni && <i><span className="gorunmez">Yeni mesajınız var</span></i>}
          </button>
        );
      })}
    </nav>
  );
}
