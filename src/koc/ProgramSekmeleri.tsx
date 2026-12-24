import { yerineGit } from '../ortak/yol';

const SEKMELER = [['Haftalık program', 'program'], ['Kitaplar', 'kitaplar'], ['Kamplar', 'kamplar']] as const;

/** Program bölümünün üç ekranı arasında geçiş. */
export const ProgramSekmeleri = ({ simdi }: { simdi: (typeof SEKMELER)[number][0] }) => (
  <div className="sekmeler" role="group" aria-label="Program bölümü">
    {SEKMELER.map(([ad, yol]) => <button type="button" key={ad} aria-current={ad === simdi ? 'page' : undefined} onClick={() => ad !== simdi && yerineGit(yol)}>{ad}</button>)}
  </div>
);
