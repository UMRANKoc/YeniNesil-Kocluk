import { gunEkle, haftaninGunu } from '../ortak/tarih';
import { gundekiler, yeniTaslak } from '../program/mantik';
import { acilisAni, veliyeAcik, veliyeGiden } from '../sinav/mantik';
import { PROGRAMLAR, programTemeli } from './denemeProgram';
import { DERSLER, SINAV_AYARI, yeniSinav } from './denemeSinav';
import type { GorevSonu, PlanGunu, ProgramBilgisi, ProgramGorevi, ProgramTaslagi, Sinav, SinavBilgisi, SinavSonucu, VeliBilgisi } from './tipler';

// Bütün adlar, yayınlar ve sayılar uydurmadır. Tarihler bugüne göre kayar.

/** ilk: ilk hafta. gec: program geç gitti. bekliyor: pazartesi, özet saati gelmedi. erken: öğrenci özeti önce görüyor. duzeltildi: açılmış denemede iz var. */
export type VeliHali = 'ilk' | 'gec' | 'bekliyor' | 'erken' | 'duzeltildi';

interface Kisi {
  sinif: string;
  sonlar: Partial<Record<GorevSonu, number>>;
  sonrakiSonlar: Partial<Record<GorevSonu, number>>;
  gorusme?: { saat: string; konu: string };
  aciklama: { gun: number; metin?: string };
  neden: string;
  plan: PlanGunu[];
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
  },
};

export const sinavBilgisi = (sinavlar: SinavSonucu[]): SinavBilgisi => ({ dersler: DERSLER.map(({ ad, soru, bolum }) => ({ ad, soru, bolum })), goturme: SINAV_AYARI.goturme, esik: SINAV_AYARI.esik, sinavlar });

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

export function veliKur({ id, kisiler, onizleme, bugun, hal, sinavlar: hepsi, an, baslangicta, kamplar, program }: {
  id: string;
  kisiler: string[];
  onizleme: boolean;
  bugun: string;
  hal: string;
  /** Öğrencinin denemeleri. Veliye yalnız açılmış olanlar gider. */
  sinavlar: Sinav[];
  an: number;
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

  // Gelecek haftanın hâllerinde perşembe girilen deneme çoktan açılmıştır.
  const kendi = id === 'elif.n27' && sonraki && !hepsi.some((x) => x.yayin === 'Örnek Dershane' && x.tarih === gunEkle(buHafta, 3)) ? [...hepsi, yeniSinav(gunEkle(buHafta, 3), gunEkle(buHafta, 3) + 'T17:15:00.000Z')] : hepsi;
  const simdi = sonraki ? Date.parse(tarih + 'T09:00:00Z') : an;
  const sinavlar = sinavBilgisi(ilk ? [] : veliyeGiden(SINAV_AYARI, kendi, simdi));
  const acik = kendi.filter((x) => !x.silindi && !x.itiraz && veliyeAcik(SINAV_AYARI, x, simdi)).sort((x, y) => x.tarih.localeCompare(y.tarih));
  const konulu = acik.at(-1);
  const bekleyen = kendi.filter((x) => !x.silindi && !x.itiraz && !x.gelen && !veliyeAcik(SINAV_AYARI, x, simdi)).at(-1);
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
    konular: ilk || !konulu?.secili?.length ? undefined : { tarih: konulu.tarih, adlar: konulu.secili },
    bekleyen: onizleme && !ilk && bekleyen ? { sinav: veliyeGiden(SINAV_AYARI, [{ ...bekleyen, paylasildi: true }], simdi)[0], acilis: new Date(acilisAni(SINAV_AYARI, bekleyen)).toISOString() } : undefined,
  };
}
