import { gunEkle, haftaninGunu } from '../ortak/tarih';
import { gundekiler, yeniTaslak } from '../program/mantik';
import { dersDers } from '../veli/mantik';
import { acilisAni, veliyeAcik, veliyeGiden } from '../sinav/mantik';
import { HESAPLAR } from './denemeVerisi';
import { PROGRAMLAR, programTemeli } from './denemeProgram';
import { aytKaydi, dersleri, SINAV_AYARI, yeniSinav, yksMi } from './denemeSinav';
import type { Alan, GorevSonu, PlanDersi, ProgramTaslagi, Sinav, SinavBilgisi, SinavSonucu, VeliBilgisi } from './tipler';

// Bütün adlar, yayınlar ve sayılar uydurmadır. Tarihler bugüne göre kayar.

/** ilk: ilk hafta. gec: program geç gitti. bekliyor: pazartesi, özet saati gelmedi. erken: öğrenci özeti önce görüyor. duzeltildi: açılmış denemede iz var. */
export type VeliHali = 'ilk' | 'gec' | 'bekliyor' | 'erken' | 'duzeltildi';

interface Kisi {
  sinif: string;
  oncekiPlan: number;
  sonlar: Partial<Record<GorevSonu, number>>;
  sonrakiSonlar: Partial<Record<GorevSonu, number>>;
  aciklama: { gun: number; metin?: string };
  neden: string;
  plan: PlanDersi[];
}

const ders = (ad: string, ...isler: string[]): PlanDersi => ({ ders: ad, isler });

const KISILER: Record<string, Kisi> = {
  'elif.n27': {
    sinif: '8/A',
    oncekiPlan: 11,
    sonlar: { yapildi: 8, sonucsuz: 1, yarim: 1, devir: 1, mazeret: 1 },
    sonrakiSonlar: { yapildi: 8, yarimDevir: 1 },
    aciklama: { gun: -7 },
    neden: 'Kareköklü İfadeler sürüyor.',
    plan: [
      ders('Matematik', 'Üslü İfadeler, 12 soru', 'Kareköklü İfadeler, 12 soru', 'Kareköklü İfadeler, 12 soru'),
      ders('Fen', 'DNA ve Genetik Kod, 12 soru', 'Ders notunu gözden geçir'),
      ders('İnkılap Tarihi', 'Ders notunu gözden geçir'),
      ders('Türkçe', 'Fiilimsiler, 12 soru', '10 paragraf sorusu'),
      ders('İngilizce', 'Ders notunu gözden geçir'),
    ],
  },
  'kerem.a27': {
    sinif: '8. sınıf',
    oncekiPlan: 12,
    sonlar: { yapildi: 6, sonucsuz: 1, yarim: 1, devir: 2, mazeret: 1 },
    sonrakiSonlar: { yapildi: 8, mazeret: 1 },
    aciklama: { gun: 0, metin: 'Perşembe görüşmesinde son üç denemeye birlikte bakacağız. Yükü artırmıyoruz.' },
    neden: 'Kareköklü İfadeler sürüyor. Kareköklü İfadeler 1. video bu haftanın planında. Sırada: Veri Analizi.',
    plan: [
      ders('Matematik', 'Üslü İfadeler, 12 soru', 'Kareköklü İfadeler, 1. video', 'Kareköklü İfadeler, 12 soru'),
      ders('Fen', 'DNA ve Genetik Kod, 12 soru'),
      ders('İngilizce', 'Friendship, 12 soru'),
      ders('İnkılap Tarihi', 'Millî Uyanış, konuyu öğren', 'Millî Uyanış, 12 soru'),
      ders('Türkçe', '10 paragraf sorusu', 'Cümlenin Ögeleri, 12 soru'),
    ],
  },
};

/** Örnek programı yazılmamış YKS öğrencisi. */
const MEZUN: Kisi = {
  sinif: 'Mezun', oncekiPlan: 24, sonlar: { yapildi: 19, sonucsuz: 2, yarim: 1, devir: 2 }, sonrakiSonlar: { yapildi: 22 },
  aciklama: { gun: 0, metin: 'TYT oturdu, bu ay ağırlığı AYT Matematik’e veriyoruz.' }, neden: 'Türev ve Atışlar sürüyor.',
  plan: [ders('Matematik', 'Türev, konuyu öğren', 'Trigonometri, 15 soru'), ders('Fizik', 'Atışlar, 12 soru'), ders('Türkçe', '20 paragraf sorusu')],
};
export const cocukAdi = (id: string) => PROGRAMLAR[id]?.ogrenci.ad ?? HESAPLAR[id].ad.split(' ')[0];

export const sinavBilgisi = (sinavlar: SinavSonucu[], kayit = '', alan?: Alan): SinavBilgisi => ({ dersler: dersleri(kayit, alan).map(({ ad, soru, bolum }) => ({ ad, soru, bolum })), goturme: yksMi(kayit) ? 4 : SINAV_AYARI.goturme, esik: SINAV_AYARI.esik, sinavlar });

/** Koçun gönderdiği programın veliye giden hâli. */
export const planKur = (t: ProgramTaslagi) => dersDers([0, 1, 2, 3, 4, 5, 6].flatMap((g) => gundekiler(t, g)));

export function veliKur({ id, kisiler, onizleme, bugun, hal, sinavlar: hepsi, aytler = [], alan, an, ilkHaftada, kamplar, gorusmeler, program }: {
  id: string;
  kisiler: string[];
  onizleme: boolean;
  bugun: string;
  hal: string;
  /** Öğrencinin denemeleri. Veliye yalnız açılmış olanlar gider. */
  sinavlar: Sinav[];
  /** YKS'de AYT denemeleri ve alanı. */
  aytler?: Sinav[];
  alan?: Alan;
  an: number;
  ilkHaftada: boolean;
  kamplar: VeliBilgisi['kamplar'];
  /** Çocukların bugünkü görüşmeleri. */
  gorusmeler: { cocuk: string; saat: string }[];
  /** O hafta gönderilen program. */
  program: (hafta: string) => ProgramTaslagi | undefined;
}): VeliBilgisi {
  const k = KISILER[id] ?? MEZUN;
  const buHafta = gunEkle(bugun, -haftaninGunu(bugun));
  // Pazartesiye bağlı hâller gelecek haftanın ilk günlerini gösterir.
  const sonraki = hal === 'gec' || hal === 'bekliyor' || hal === 'erken';
  const tarih = sonraki ? gunEkle(buHafta, hal === 'gec' ? 8 : 7) : bugun;
  const hafta = sonraki ? gunEkle(buHafta, 7) : buHafta;
  const ilk = hal === 'ilk' || ilkHaftada;

  const gonderilen = program(hafta);
  let plan = k.plan;
  if (gonderilen) plan = planKur(gonderilen);
  else if (sonraki) {
    const b = programTemeli(id, tarih);
    const t = yeniTaslak(b);
    plan = planKur({ ...t, gorevler: b.bekleyen ? [...t.gorevler, b.bekleyen.gorev] : t.gorevler });
  }
  // Geç giden programda pazartesinin 5 sorusu perşembeye geçti.
  if (hal === 'gec') plan = plan.map((d) => (d.ders === 'Türkçe' ? { ...d, isler: [...d.isler, 'Fiilimsiler, 5 soru'] } : d));

  // Gelecek haftanın hâllerinde perşembe girilen deneme çoktan açılmıştır.
  const kendi = id === 'elif.n27' && sonraki && !hepsi.some((x) => x.yayin === 'Örnek Dershane' && x.tarih === gunEkle(buHafta, 3)) ? [...hepsi, yeniSinav(gunEkle(buHafta, 3), gunEkle(buHafta, 3) + 'T17:15:00.000Z')] : hepsi;
  const simdi = sonraki ? Date.parse(tarih + 'T09:00:00Z') : an;
  const sinavlar = sinavBilgisi(ilk ? [] : veliyeGiden(SINAV_AYARI, kendi, simdi), id);
  const hepBirlikte = [...kendi, ...aytler];
  const acik = hepBirlikte.filter((x) => !x.silindi && !x.itiraz && veliyeAcik(SINAV_AYARI, x, simdi)).sort((x, y) => x.tarih.localeCompare(y.tarih));
  const konulu = acik.at(-1);
  const bekleyen = hepBirlikte.filter((x) => !x.silindi && !x.itiraz && !x.gelen && !veliyeAcik(SINAV_AYARI, x, simdi)).at(-1);
  if (hal === 'duzeltildi')
    sinavlar.sinavlar = sinavlar.sinavlar.map((x) =>
      x.id === 'k2' ? { ...x, dersler: {}, silindi: bugun } : x.id === 'k3' ? { ...x, izler: [{ tarih: bugun, metin: 'Türkçe 9,67 idi, 11,00 oldu.' }] } : x);

  const gelecek = gunEkle(hafta, 7);
  const gelecekTaslak = sonraki ? undefined : program(gelecek);
  const gecAciklama = { gun: 8, metin: 'Programı gözden geçirmem uzadı, salı sabahı gönderdim. Pazartesiden 5 soru perşembeye geçti. Üslü İfadeler ve Basınç sonraki haftada.' };
  const aciklama = hal === 'gec' ? gecAciklama : { ...k.aciklama, ...(sonraki && { metin: undefined }) };
  const ad = cocukAdi;
  return {
    tarih,
    alindi: new Date().toISOString(),
    cocuk: { id, ad: ad(id), sinif: k.sinif },
    koc: 'Deniz Hoca',
    cocuklar: kisiler.map((x) => ({ id: x, ad: ad(x) })),
    gorusmeler: sonraki ? [] : gorusmeler.map((g) => ({ ...g, ad: ad(g.cocuk) })),
    ozetSaati: '18.00',
    biten: ilk
      ? undefined
      : hal === 'gec' || hal === 'erken'
        ? { hafta: buHafta, sonlar: k.sonrakiSonlar, oncekiPlan: Object.values(k.sonlar).reduce((x, y) => x + y, 0), acilmadi: hal === 'erken' && onizleme }
        : { hafta: gunEkle(buHafta, -7), sonlar: k.sonlar, oncekiPlan: k.oncekiPlan },
    suren: ilkHaftada && !gonderilen ? { hafta } : { hafta, neden: gonderilen?.gerekce || k.neden, plan, gecGun: hal === 'gec' ? 1 : undefined },
    gelecek: sonraki ? undefined : { hafta: gelecek, plan: gelecekTaslak && planKur(gelecekTaslak) },
    kamplar: ilk ? [] : kamplar,
    aciklama: ilk ? undefined : { tarih: gunEkle(buHafta, aciklama.gun), metin: aciklama.metin },
    aciklamaEnGec: gunEkle(buHafta, ilk ? 28 : aciklama.gun + 28),
    sinav: sinavlar,
    ayt: yksMi(id) && alan ? sinavBilgisi(ilk ? [] : veliyeGiden(SINAV_AYARI, aytler, simdi), aytKaydi(id), alan) : undefined,
    konular: ilk || !konulu?.secili?.length ? undefined : { tarih: konulu.tarih, adlar: konulu.secili },
    bekleyen: onizleme && !ilk && bekleyen ? { sinav: veliyeGiden(SINAV_AYARI, [{ ...bekleyen, paylasildi: true }], simdi)[0], tur: yksMi(id) ? (aytler.includes(bekleyen) ? 'AYT' : 'TYT') : undefined, acilis: new Date(acilisAni(SINAV_AYARI, bekleyen)).toISOString() } : undefined,
  };
}
