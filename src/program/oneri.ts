import type { GunHali, KonuBilgisi, ProgramGorevi } from '../servis';

// Koçun önündeki önerinin kaynağı. Sırası: dershanede işlenen, son denemede eksik çıkan, takvimdeki konu, yarım kalan konu.
// Kaç görev konacağına ve günlere mantik.ts karar verir.

export interface KonuAdi {
  ders: string;
  konu: string;
}

export interface OneriGirdisi {
  gunler: GunHali[];
  /** Dershanenin ders programı. */
  dersler: Record<number, string[]>;
  konular: Record<string, KonuBilgisi[]>;
  /** Bu haftanın konu takvimi. */
  takvim: KonuAdi[];
  /** Son denemede seçilen eksikler. */
  eksikler: KonuAdi[];
  /** Daha önce görev verilen konular, yeniden eskiye. */
  calisilan: KonuAdi[];
}

export const EKSIK = 'Son denemede eksik çıktı';
export const TAKVIM = 'Takvimde sıradaki konu';
export const DEVAM = 'Son konunun devamı';
/** Derste ne işlendiği bilinmiyorsa site konu uydurmaz. */
export const DERSTE = 'Derste işlenen konu';

const ayni = (a: KonuAdi, b: KonuAdi) => a.ders === b.ders && a.konu === b.konu;

export function oneriAdaylari({ gunler, dersler, konular, takvim, eksikler, calisilan }: OneriGirdisi): ProgramGorevi[] {
  const sonuc: ProgramGorevi[] = [];
  const verilen = new Map<string, number>();
  const bilgi = (a: KonuAdi) => konular[a.ders]?.find((k) => k.ad === a.konu);
  const ogrendi = (a: KonuAdi) => calisilan.some((x) => ayni(x, a)) || (bilgi(a)?.siradakiTest ?? 1) > 1;
  const ekle = (x: Omit<ProgramGorevi, 'id'>) => {
    const g = { ...x, id: [x.is, x.ders, x.konu, x.no ?? (x.is === 'not' ? x.gun : '')].join('|').slice(0, 160) };
    if (!sonuc.some((y) => y.id === g.id)) sonuc.push(g);
    return g.id;
  };
  /** Kitaptaki sıradaki boş test. Kitap ya da test yoksa hiçbir şey konmaz. */
  const test = (a: KonuAdi, gun: number, ek: Partial<ProgramGorevi>) => {
    const k = bilgi(a);
    const anahtar = `${a.ders}|${a.konu}`;
    const no = (k?.siradakiTest ?? 1) + (verilen.get(anahtar) ?? 0);
    if (!k || no > (k.sonTest ?? Infinity)) return false;
    verilen.set(anahtar, (verilen.get(anahtar) ?? 0) + 1);
    ekle({ ...a, gun, is: 'test', no, soru: k.soru, ...ek });
    return true;
  };
  const not = (a: KonuAdi, gun: number, ek: Partial<ProgramGorevi>) => !bilgi(a)?.notsuz && ekle({ ...a, gun, is: 'not', ...ek });
  const ogrenVeTest = (a: KonuAdi, gun: number, neden: string) => {
    if (ogrendi(a)) return void (test(a, gun, { neden }) || not(a, gun, { neden }));
    const once = ekle({ ...a, gun, is: 'ogren', neden });
    test(a, Math.min(gun + 1, 6), { neden: 'Öğrendiğin konunun testi', once });
  };

  const dershaneli = gunler.includes('dershane');
  gunler.forEach((hal, g) => {
    if (hal !== 'dershane') return;
    for (const ders of dersler[g] ?? []) {
      const konu = [...takvim, ...calisilan].find((x) => x.ders === ders) ?? { ders, konu: DERSTE };
      if (!test(konu, g, { dersGunu: g })) not(konu, g, { dersGunu: g });
    }
  });
  eksikler.slice(0, 3).forEach((a, i) => ogrenVeTest(a, i * 2, EKSIK));
  // Dershaneye giden öğrencide yeni konuyu dershane açar.
  if (!dershaneli) takvim.forEach((a, i) => ogrenVeTest(a, i * 2 + 1 > 5 ? 5 : i * 2 + 1, TAKVIM));
  const surenler = [...calisilan, ...takvim.filter(ogrendi)].filter((a, i, l) => l.findIndex((b) => ayni(a, b)) === i);
  for (let tur = 0; tur < 3; tur++) surenler.slice(0, 8).forEach((a, i) => test(a, (i * 2 + tur) % 6, { neden: DEVAM }));
  return sonuc;
}
