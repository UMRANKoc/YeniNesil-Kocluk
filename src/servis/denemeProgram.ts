import { gunEkle, haftaninGunu, programHaftasi } from '../ortak/tarih';
import { dakika, gundekiler, kaynakYazisi, nedenYazisi, soruYazisi } from '../program/mantik';
import { hazirGunler } from '../hafta/mantik';
import type { Gorev, KonuBilgisi, ProgramBilgisi, ProgramGorevi, ProgramListesi, ProgramTaslagi } from './tipler';

// Bütün adlar, kitaplar ve sayılar uydurmadır.

const EKSIK = 'Son denemede eksik çıktı';
const TAKVIM = 'Takvimde sıradaki konu';
const SABIT_TATIL = ['01-01', '04-23', '05-01', '05-19', '07-15', '08-30', '10-29'];

const konular = (no: number[], kamp?: number): Record<string, KonuBilgisi[]> => {
  const k = (ad: string, ders: string, i: number, ek?: Partial<KonuBilgisi>): KonuBilgisi => ({ ad, kitap: `Örnek ${ders} Soru Bankası`, siradakiTest: no[i], soru: 12, ...ek });
  return {
    Matematik: [k('Kareköklü İfadeler', 'Matematik', 0, { siradakiVideo: kamp }), k('Üslü İfadeler', 'Matematik', 1), k('Çarpanlar ve Katlar', 'Matematik', 2)],
    Fen: [k('Basınç', 'Fen', 3), k('DNA ve Genetik Kod', 'Fen', 4)],
    Türkçe: [k('Paragraf', 'Türkçe', 5, { kitap: 'Örnek Paragraf Kitabı', soru: 10, notsuz: true }), k('Fiilimsiler', 'Türkçe', 6), k('Cümlenin Ögeleri', 'Türkçe', 7)],
    'İnkılap Tarihi': [k('Millî Uyanış', 'İnkılap', 8)],
    İngilizce: [k('Friendship', 'İngilizce', 9)],
  };
};
const test = (id: string, gun: number, ders: string, konu: string, no: number, ek: Partial<ProgramGorevi>, soru = 12): ProgramGorevi => ({ id, gun, ders, konu, is: 'test', no, soru, ...ek });

type Ogrenci = Pick<ProgramBilgisi, 'ogrenci' | 'dersler' | 'son2Hafta' | 'satirlar' | 'adaylar' | 'konular' | 'bekleyen'> & { durum?: ProgramBilgisi['durum'] };

export const PROGRAMLAR: Record<string, Ogrenci> = {
  'elif.n27': {
    ogrenci: { id: 'elif.n27', ad: 'Elif Naz', sinif: '8/A · Dershaneli' },
    dersler: { 1: ['Türkçe', 'İnkılap Tarihi'], 3: ['Matematik', 'Fen'], 5: ['Matematik', 'İngilizce'] },
    son2Hafta: { verilen: 21, yapilan: 17 },
    satirlar: [],
    konular: konular([4, 6, 8, 1, 5, 6, 3, 1, 3, 4]),
    adaylar: [
      test('a', 1, 'Türkçe', 'Cümlenin Ögeleri', 1, { dersGunu: 1 }),
      test('b', 3, 'Matematik', 'Kareköklü İfadeler', 5, { dersGunu: 3 }),
      { id: 'c', gun: 5, ders: 'İngilizce', konu: 'Friendship', is: 'not', dersGunu: 5 },
      test('e', 0, 'Matematik', 'Üslü İfadeler', 6, { neden: EKSIK }),
      test('f', 0, 'Fen', 'Basınç', 1, { neden: EKSIK }),
      test('h', 2, 'Türkçe', 'Paragraf', 6, { neden: EKSIK }, 10),
      { id: 'i', gun: 2, ders: 'İnkılap Tarihi', konu: 'Millî Uyanış', is: 'not', dersGunu: 1 },
      test('j', 2, 'Matematik', 'Kareköklü İfadeler', 4, { neden: 'Son dersin devamı' }),
      { id: 'k', gun: 3, ders: 'Fen', konu: 'Basınç', is: 'not', dersGunu: 3 },
    ],
    bekleyen: {
      gorev: { id: 'kalan', gun: 0, ders: 'Türkçe', konu: 'Fiilimsiler', is: 'test', no: 2, soru: 5, kalan: true, elle: true, neden: 'Geçen haftadan' },
      baslik: 'Fiilimsiler, kalan 5 soru',
      aciklama: '12 sorunun 7’si yapıldı. Neden: Zaman yetmedi',
      bilgi: 'Örnek Türkçe Soru Bankası, Test 2. Daha önce devredilmedi.',
    },
  },
  'kerem.a27': {
    ogrenci: { id: 'kerem.a27', ad: 'Kerem', sinif: '8. sınıf · Dershaneye gitmiyor' },
    dersler: {},
    son2Hafta: { verilen: 20, yapilan: 13 },
    satirlar: ['Bugün 19.30 görüşmeniz var.', 'Bu hafta: Kareköklü İfadeler. Sırada: Veri Analizi.'],
    konular: konular([2, 5, 9, 1, 4, 3, 5, 2, 2, 3], 2),
    adaylar: [
      { id: 'v2', gun: 0, ders: 'Matematik', konu: 'Kareköklü İfadeler', is: 'video', no: 2, neden: TAKVIM },
      test('t2', 1, 'Matematik', 'Kareköklü İfadeler', 2, { neden: 'Videonun testi', once: 'v2' }),
      { id: 'v3', gun: 3, ders: 'Matematik', konu: 'Kareköklü İfadeler', is: 'video', no: 3, neden: TAKVIM },
      test('t3', 5, 'Matematik', 'Kareköklü İfadeler', 3, { neden: 'Videonun testi', once: 'v3' }),
      test('p1', 0, 'Türkçe', 'Paragraf', 3, { neden: EKSIK, aralik: '1-5. sorular' }, 5),
      test('p2', 3, 'Türkçe', 'Paragraf', 3, { neden: EKSIK, aralik: '6-10. sorular' }, 5),
      { id: 'o1', gun: 1, ders: 'Fen', konu: 'Basınç', is: 'ogren', neden: EKSIK },
      test('o2', 2, 'Fen', 'Basınç', 1, { neden: 'Öğrendiğin konunun testi', once: 'o1' }),
      test('u', 2, 'Matematik', 'Üslü İfadeler', 5, { neden: EKSIK }),
      { id: 'o3', gun: 5, ders: 'İnkılap Tarihi', konu: 'Millî Uyanış', is: 'ogren', neden: TAKVIM },
    ],
  },
  yagmur: { ogrenci: { id: 'yagmur', ad: 'Yağmur', sinif: '8. sınıf · Dershaneye gitmiyor' }, durum: 'gunlerYok', dersler: {}, son2Hafta: { verilen: 0, yapilan: 0 }, satirlar: [], konular: {}, adaylar: [] },
  // Ders programı girilmedi, dershane günlerini kendi işaretledi.
  ege: {
    ogrenci: { id: 'ege', ad: 'Ege', sinif: '8/C · Dershaneli' },
    dersler: {},
    son2Hafta: { verilen: 14, yapilan: 9 },
    satirlar: ['Dershanenin ders programı girilmedi. O günlere “işlediğin dersin notu” konur.'],
    konular: konular([1, 1, 2, 1, 1, 2, 1, 1, 1, 1]),
    adaylar: [
      test('e1', 0, 'Fen', 'Basınç', 1, { neden: EKSIK }),
      test('e2', 2, 'Türkçe', 'Paragraf', 2, { neden: EKSIK }, 10),
      { id: 'e3', gun: 0, ders: 'Matematik', konu: 'Kareköklü İfadeler', is: 'ogren', neden: TAKVIM },
      test('e4', 2, 'Matematik', 'Kareköklü İfadeler', 1, { neden: 'Öğrendiğin konunun testi', once: 'e3' }),
      test('e5', 5, 'Matematik', 'Üslü İfadeler', 1, { neden: EKSIK }),
    ],
  },
};

export const PROGRAM_KISILERI: ProgramListesi['kisiler'] = [
  { id: 'elif.n27', ad: 'Elif Naz', sinif: '8/A', not: '1 iş karar bekliyor' },
  { id: 'kerem.a27', ad: 'Kerem', sinif: '8. sınıf', not: 'Bugün 19.30 görüşme' },
  { id: 'yagmur', ad: 'Yağmur', sinif: '8. sınıf', not: 'Günlerini bekliyor' },
  { id: 'ege', ad: 'Ege', sinif: '8/C', not: 'Dershane ders programı girilmedi' },
];

export const programAnahtari = (id: string, hafta: string) => id + '|' + hafta;

export const tatiller = (hafta: string) => [0, 1, 2, 3, 4, 5, 6].filter((g) => SABIT_TATIL.includes(gunEkle(hafta, g).slice(5)));

export function programTemeli(id: string, tarih: string): ProgramBilgisi {
  const o = PROGRAMLAR[id];
  const hafta = programHaftasi(tarih);
  return {
    ...o,
    durum: o.durum ?? 'hazir',
    hafta,
    ilkGun: hafta > tarih ? 0 : haftaninGunu(tarih),
    tatiller: tatiller(hafta),
    sinir: { dershaneli: { ders: 2, okul: 3, haftasonu: 3 }, dershanesiz: { ders: 2, okul: 3, haftasonu: 3 } },
    gunler: hazirGunler(Object.keys(o.dersler).map(Number)),
    son7GunEksiksiz: false,
    haftaninKonusu: 'Kareköklü İfadeler',
    baslayan: [],
    ayar: { enAzGorev: 4, enAzKayit: 6, baslangicOrani: 0.7, notDakika: 10, ogrenDakika: 25, videoDakika: 25 },
  };
}

/** Gönderilen programın o günkü görevleri, öğrencinin Bugün ekranı için. */
export function gununGorevleri(b: ProgramBilgisi, t: ProgramTaslagi, g: number): Gorev[] {
  const gunun = gundekiler(t, g);
  return gunun.map((x) => ({
    id: x.id,
    tur: x.is === 'ogren' ? 'not' : x.is,
    ders: x.ders,
    ...{
      test: { gorev: `${x.konu}, ${soruYazisi(x)}`, kisa: `${x.soru} soru` },
      video: { gorev: `${x.konu} videosunu izle`, kisa: 'konu videosu' },
      ogren: { gorev: `${x.konu}: konuyu öğren`, kisa: 'konu öğren' },
      not: { gorev: x.genel ? 'Bugün işlediğin dersin notunu gözden geçir' : `${x.konu}: ders notunu gözden geçir`, kisa: 'ders notu' },
    }[x.is],
    kaynak: kaynakYazisi(b, x),
    sure: dakika(b, x),
    neden: nedenYazisi(t, x),
    soru: x.soru,
    // Testin bir parçası kitapta bütün test sayılmaz.
    test: x.is === 'test' && x.no && !x.aralik && !x.kalan ? { konu: x.konu, no: x.no } : undefined,
    // Videonun testi başka gündeyse o gün videoyu beklemez.
    bagli: gunun.some((y) => y.id === x.once && y.is === 'video') ? x.once : undefined,
    devir: x.kalan,
  }));
}
