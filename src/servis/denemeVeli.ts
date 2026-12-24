import { gunEkle, haftaninGunu } from '../ortak/tarih';
import { gundekiler, yeniTaslak } from '../program/mantik';
import { PROGRAMLAR, programTemeli } from './denemeProgram';
import type { GorevSonu, PlanGunu, ProgramBilgisi, ProgramGorevi, ProgramTaslagi, SinavBilgisi, SinavDersi, SinavSonucu, VeliBilgisi } from './tipler';

// Bütün adlar, yayınlar ve sayılar uydurmadır. Tarihler bugüne göre kayar.

/** ilk: ilk hafta. gec: program geç gitti. bekliyor: pazartesi, özet saati gelmedi. erken: öğrenci özeti önce görüyor. duzeltildi: açılmış denemede iz var. */
export type VeliHali = 'ilk' | 'gec' | 'bekliyor' | 'erken' | 'duzeltildi';

const DERSLER: SinavDersi[] = [
  { ad: 'Türkçe', soru: 20, bolum: 'sozel' },
  { ad: 'İnkılap', soru: 10, bolum: 'sozel' },
  { ad: 'Din', soru: 10, bolum: 'sozel' },
  { ad: 'İngilizce', soru: 10, bolum: 'sozel' },
  { ad: 'Matematik', soru: 20, bolum: 'sayisal' },
  { ad: 'Fen', soru: 20, bolum: 'sayisal' },
];

/** Sayılar ders sırasıyla yanlış/boş, "-" çözülmedi. gun: bu haftanın pazartesisine göre. */
const sinav = (id: string, gun: number, yayin: string, sayilar: string, kapsam: SinavSonucu['kapsam'] = 'tam') => ({ id, gun, yayin, sayilar, kapsam });
type Kayit = ReturnType<typeof sinav>;
const sonuc = ({ gun, sayilar, ...x }: Kayit, pazartesi: string): SinavSonucu => ({
  ...x,
  tarih: gunEkle(pazartesi, gun),
  dersler: Object.fromEntries(sayilar.split(' ').flatMap((s, i) => (s === '-' ? [] : [[DERSLER[i].ad, s.split('/').map(Number) as [number, number]]]))),
});

const BEKLEYEN: Kayit = sinav('e4', 3, 'Örnek Dershane', '5/2 3/0 0/1 2/1 6/3 4/2');

interface Kisi {
  sinif: string;
  sonlar: Partial<Record<GorevSonu, number>>;
  sonrakiSonlar: Partial<Record<GorevSonu, number>>;
  gorusme?: { saat: string; konu: string };
  aciklama: { gun: number; metin?: string };
  neden: string;
  plan: PlanGunu[];
  sinavlar: Kayit[];
}

const gun = (g: number, bilgi: string, ...isler: string[]): PlanGunu => ({ gun: g, bilgi, isler });

const KISILER: Record<string, Kisi> = {
  'elif.n27': {
    sinif: '8/A',
    sonlar: { yapildi: 8, sonucsuz: 1, yarim: 1, devir: 1, mazeret: 1 },
    sonrakiSonlar: { yapildi: 8, yarimDevir: 1 },
    aciklama: { gun: -7 },
    neden: 'Kareköklü İfadeler sürüyor. Pazar dinlenme.',
    plan: [
      gun(0, 'Dershane yok', 'Matematik: Üslü İfadeler, 12 soru', 'Fen: DNA ve Genetik Kod, 12 soru'),
      gun(1, 'Dershane: Türkçe, İnkılap Tarihi', 'İnkılap Tarihi: Ders notunu gözden geçir'),
      gun(2, 'Dershane yok', 'Türkçe: Fiilimsiler, 12 soru', 'Matematik: Kareköklü İfadeler, 12 soru'),
      gun(3, 'Dershane: Matematik, Fen', 'Matematik: Kareköklü İfadeler, 12 soru', 'Fen: Ders notunu gözden geçir'),
      gun(4, 'Dershane yok', 'Türkçe: 10 paragraf sorusu'),
      gun(5, 'Dershane: Matematik, İngilizce', 'İngilizce: Ders notunu gözden geçir'),
      gun(6, 'Dinlenme günü'),
    ],
    sinavlar: [
      sinav('e1', -30, 'Örnek Dershane', '5/2 2/1 1/0 3/1 7/2 5/1'),
      sinav('e2', -16, 'Örnek Dershane', '4/1 2/1 1/0 2/1 6/3 4/2'),
      sinav('e3', -2, 'Örnek Dershane', '5/1 2/1 1/0 2/1 6/4 4/1'),
    ],
  },
  'kerem.a27': {
    sinif: '8. sınıf',
    sonlar: { yapildi: 6, sonucsuz: 1, yarim: 1, devir: 2, mazeret: 1 },
    sonrakiSonlar: { yapildi: 8, mazeret: 1 },
    gorusme: { saat: '19.30', konu: 'Son üç deneme ve Kareköklü İfadeler' },
    aciklama: { gun: 0, metin: 'Perşembe görüşmesinde son üç denemeye birlikte bakacağız. Yükü artırmıyoruz.' },
    neden: 'Kareköklü İfadeler sürüyor. Pazar dinlenme. Kareköklü İfadeler 1. video bu haftanın planında. Sırada: Veri Analizi.',
    plan: [
      gun(0, '', 'Matematik: Üslü İfadeler, 12 soru', 'Fen: DNA ve Genetik Kod, 12 soru'),
      gun(1, '', 'İngilizce: Friendship, 12 soru'),
      gun(2, '', 'İnkılap Tarihi: Millî Uyanış, konuyu öğren'),
      gun(3, 'Görüşme 19.30', 'Matematik: Kareköklü İfadeler, 1. video', 'Matematik: Kareköklü İfadeler, 12 soru', 'Türkçe: 10 paragraf sorusu'),
      gun(4, '', 'Türkçe: Cümlenin Ögeleri, 12 soru'),
      gun(5, '', 'İnkılap Tarihi: Millî Uyanış, 12 soru'),
      gun(6, 'Dinlenme günü'),
    ],
    sinavlar: [
      sinav('k1', -23, 'Örnek Yayın A', '6/2 3/2 2/0 4/2 8/4 6/2'),
      sinav('k2', -9, 'Örnek Yayın B', '- - - - 7/4 5/2', 'sayisal'),
      sinav('k3', -2, 'Örnek Yayın A', '6/1 3/1 1/1 3/2 7/4 5/1'),
    ],
  },
};

export const sinavBilgisi = (id: string, pazartesi: string, ek: Kayit[] = []): SinavBilgisi => ({
  dersler: DERSLER,
  goturme: 3,
  esik: 6,
  sinavlar: [...KISILER[id].sinavlar, ...ek].map((x) => sonuc(x, pazartesi)),
});

/** Yarım kalan görev de yalnız soru sayısıyla yazar, "kalan" denmez. */
function isYazisi(x: ProgramGorevi) {
  if (x.konu === 'Paragraf') return `${x.ders}: ${x.soru} paragraf sorusu`;
  return `${x.ders}: ${{ test: `${x.konu}, ${x.soru} soru`, video: `${x.konu}, ${x.no}. video`, ogren: `${x.konu}, konuyu öğren`, not: 'Ders notunu gözden geçir' }[x.is]}`;
}

/** Koçun gönderdiği programın veliye giden hâli. */
export function planKur(b: ProgramBilgisi, t: ProgramTaslagi): PlanGunu[] {
  const dershaneli = Object.keys(b.dersler).length > 0;
  return [0, 1, 2, 3, 4, 5, 6].map((g) => ({
    gun: g,
    bilgi: b.tatiller.includes(g) ? 'Resmî tatil' : t.dinlenme === g ? 'Dinlenme günü' : !dershaneli ? '' : b.dersler[g] && !t.derssiz.includes(g) ? `Dershane: ${b.dersler[g].join(', ')}` : 'Dershane yok',
    isler: gundekiler(t, g).map(isYazisi),
  }));
}

export function veliKur({ id, kisiler, onizleme, bugun, hal, paylasilan, baslangicta, kamplar, program }: {
  id: string;
  kisiler: string[];
  onizleme: boolean;
  bugun: string;
  hal: string;
  paylasilan: string[];
  baslangicta: boolean;
  kamplar: VeliBilgisi['kamplar'];
  /** O hafta gönderilen program. */
  program: (hafta: string) => ProgramTaslagi | undefined;
}): VeliBilgisi {
  const k = KISILER[id];
  const buHafta = gunEkle(bugun, -haftaninGunu(bugun));
  // Pazartesiye bağlı hâller gelecek haftanın ilk günlerini gösterir.
  const sonraki = hal === 'gec' || hal === 'bekliyor' || hal === 'erken';
  const tarih = sonraki ? gunEkle(buHafta, hal === 'gec' ? 8 : 7) : bugun;
  const hafta = sonraki ? gunEkle(buHafta, 7) : buHafta;
  const ilk = hal === 'ilk' || baslangicta;

  const b = programTemeli(id, tarih);
  const gonderilen = program(hafta);
  let plan = k.plan;
  if (gonderilen) plan = planKur(b, gonderilen);
  else if (sonraki) {
    const t = yeniTaslak(b);
    plan = planKur(b, { ...t, gorevler: b.bekleyen ? [...t.gorevler, b.bekleyen.gorev] : t.gorevler });
  }
  if (hal === 'gec')
    plan = plan.map((g) => (g.gun === 0 ? { ...g, bilgi: '', isler: ['Program henüz gönderilmemişti'] } : g.gun === 3 ? { ...g, isler: [...g.isler, 'Türkçe: Fiilimsiler, 5 soru'] } : g));

  const yeni = sonraki ? BEKLEYEN : { ...BEKLEYEN, gun: haftaninGunu(bugun) };
  const yeniVar = id === 'elif.n27' && !ilk;
  const yeniAcik = yeniVar && (sonraki || paylasilan.includes(BEKLEYEN.id));
  const sinavlar = sinavBilgisi(id, buHafta, yeniAcik ? [yeni] : []);
  if (ilk) sinavlar.sinavlar = [];
  if (hal === 'duzeltildi')
    sinavlar.sinavlar = sinavlar.sinavlar.map((x) =>
      x.id === 'k2' ? { ...x, dersler: {}, silindi: bugun } : x.id === 'k3' ? { ...x, izler: [{ tarih: bugun, metin: 'Türkçe 9,67 idi, 11,00 oldu.' }] } : x);

  const gelecek = gunEkle(hafta, 7);
  const gelecekTaslak = sonraki ? undefined : program(gelecek);
  const gecAciklama = { gun: 8, metin: 'Programı gözden geçirmem uzadı, salı sabahı gönderdim. Pazartesiden 5 soru perşembeye geçti. Üslü İfadeler ve Basınç sonraki haftada.' };
  const aciklama = hal === 'gec' ? gecAciklama : { ...k.aciklama, ...(sonraki && { metin: undefined }) };
  const ad = (x: string) => PROGRAMLAR[x].ogrenci.ad;
  return {
    tarih,
    alindi: new Date().toISOString(),
    cocuk: { id, ad: ad(id), sinif: k.sinif },
    koc: 'Deniz Hoca',
    cocuklar: kisiler.map((x) => ({ id: x, ad: ad(x) })),
    gorusmeler: sonraki ? [] : kisiler.flatMap((x) => (KISILER[x].gorusme ? [{ cocuk: x, ad: ad(x), ...KISILER[x].gorusme }] : [])),
    ozetSaati: '18.00',
    biten: ilk
      ? undefined
      : hal === 'gec' || hal === 'erken'
        ? { hafta: buHafta, sonlar: k.sonrakiSonlar, acilmadi: hal === 'erken' && onizleme }
        : { hafta: gunEkle(buHafta, -7), sonlar: k.sonlar },
    suren: baslangicta && !gonderilen ? { hafta } : { hafta, neden: gonderilen?.gerekce || k.neden, plan, gecGun: hal === 'gec' ? 1 : undefined },
    gelecek: sonraki ? undefined : { hafta: gelecek, plan: gelecekTaslak && planKur(programTemeli(id, gelecek), gelecekTaslak) },
    kamplar: ilk ? [] : kamplar,
    aciklama: ilk ? undefined : { tarih: gunEkle(buHafta, aciklama.gun), metin: aciklama.metin },
    aciklamaEnGec: gunEkle(buHafta, ilk ? 28 : aciklama.gun + 28),
    sinav: sinavlar,
    konular: ilk ? undefined : sonraki && yeniAcik ? { tarih: gunEkle(buHafta, yeni.gun), adlar: ['Üslü İfadeler', 'Parçada Anlam', 'DNA ve Genetik Kod'] } : { tarih: gunEkle(buHafta, -2), adlar: ['Üslü İfadeler', 'Parçada Anlam', 'Basınç'] },
    bekleyen: onizleme && yeniVar && !yeniAcik ? { sinav: sonuc(yeni, buHafta), acilis: gunEkle(bugun, 1) + 'T17:15:00.000Z' } : undefined,
  };
}
