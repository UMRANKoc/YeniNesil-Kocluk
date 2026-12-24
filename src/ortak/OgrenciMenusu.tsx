import { git, yerineGit } from './yol';

const MENU = [
  ['Bugün', 'M5 12l5 5L20 7'],
  ['Haftam', 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4'],
  ['Kitaplarım', 'M12 6c-2-2-5-2-8-2v14c3 0 6 0 8 2 2-2 5-2 8-2V4c-3 0-6 0-8 2zM12 6v14'],
  ['Denemelerim', 'M4 20V4M4 20h16M8 15l4-4 3 2 5-6'],
];

/** Öğrenci ekranlarının alt menüsü. */
export function OgrenciMenusu({ bolum, bildir }: { bolum: 'Bugün' | 'Kitaplarım' | 'Denemelerim'; bildir: (m: string) => void }) {
  const ac = (ad: string) => () => {
    if (ad === 'Bugün') yerineGit('');
    else if (ad === 'Kitaplarım') git('kitaplarim');
    else if (ad === 'Denemelerim') git('denemelerim');
    else bildir(`${ad} ekranı henüz hazır değil.`);
  };
  return (
    <nav aria-label="Ana menü">
      {MENU.map(([ad, ikon]) => (
        <button type="button" key={ad} aria-current={ad === bolum ? 'page' : undefined} onClick={ac(ad)}>
          <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={ad === bolum ? 3 : 2} strokeLinecap="round" strokeLinejoin="round"><path d={ikon} /></svg>
          {ad}
        </button>
      ))}
    </nav>
  );
}
