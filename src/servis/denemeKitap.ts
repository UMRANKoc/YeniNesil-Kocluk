import { yeniKonu } from '../kitap/mantik';
import { gunEkle, gunFarki } from '../ortak/tarih';
import type { AtlamaNedeni, BelirsizTest, ExcelOnizleme, KitapAyari, KitapKonusu, KitapTesti, KocKitapOgrencisi, OgrenciKitabi, RafKitabi } from './tipler';

// Bütün adlar, kitaplar ve sayılar uydurmadır. Tarihler bu güne göre yazıldı, açıldığı güne kaydırılır.
const YAZILDIGI_GUN = '2026-12-24';

export const KITAP_AYARI: KitapAyari = { sinav: '2027-06-13', tekrarHafta: 3, kayitHafta: 4, farkGun: 42, farkTest: 3, farkSoru: 36, farkTestUst: 0.75, farkDeneme: 2, farkDenemeSoru: 6, farkDenemeAlt: 0.5, enAzPlan: 4, kontrol: 2, bekleme: 7 };

/** Çözülen: [doğru, yanlış, tarih, 'koc' baktı ya da 'kendi' çözdü]. */
type Kayit = [number, number, string, ('koc' | 'kendi')?] | { bekliyor: string } | { yarim: string; kalan: number } | { atlandi: AtlamaNedeni | '' };

const konu = (ad: string, toplam: number, planli: number, once: number, kayitlar: Record<number, Kayit> = {}, ek: Partial<KitapKonusu> = {}): KitapKonusu => {
  const k = { ...yeniKonu(ad, toplam, 12), ...ek };
  return {
    ...k,
    testler: k.testler.map((t): KitapTesti => {
      const r = kayitlar[t.no];
      const ortak = { no: t.no, plan: t.no <= planli };
      if (!r) return { ...ortak, durum: t.no <= once ? 'once' : 'bos' };
      if ('bekliyor' in r) return { ...ortak, durum: 'bekliyor', tarih: r.bekliyor };
      if ('yarim' in r) return { ...ortak, durum: 'yarim', tarih: r.yarim, kalan: r.kalan };
      if ('atlandi' in r) return { ...ortak, durum: 'atlandi', neden: r.atlandi || undefined };
      return { ...ortak, durum: 'cozuldu', dogru: r[0], yanlis: r[1], tarih: r[2], bakildi: r[3] === 'koc' ? 'koc' : undefined, kendi: r[3] === 'kendi' || undefined };
    }),
  };
};
const kitap = (id: string, ad: string, ders: string, konular: KitapKonusu[], tur: OgrenciKitabi['tur'] = 'ana', yeni?: boolean): OgrenciKitabi => ({ id, ad, ders, tur, yeni, konular });

const ELIF: OgrenciKitabi[] = [
  kitap('mat', 'Örnek Matematik Soru Bankası', 'Matematik', [
    konu('Üslü İfadeler', 12, 12, 0, { 1: [9, 2, '2026-11-14'], 2: [9, 3, '2026-11-18'], 3: [10, 1, '2026-11-24', 'koc'], 4: [11, 1, '2026-12-02', 'koc'], 5: [9, 2, '2026-12-14'] }),
    konu('Kareköklü İfadeler', 12, 10, 0, { 1: [8, 3, '2026-12-10', 'koc'], 2: [7, 4, '2026-12-17'], 3: { bekliyor: '2026-12-22' } }),
    konu('Çarpanlar ve Katlar', 10, 10, 5, { 6: [10, 2, '2026-11-12'], 7: [11, 1, '2026-11-20'] }),
    konu('Veri Analizi', 8, 8, 0, {}, { gelmedi: true }),
  ]),
  kitap('fen', 'Örnek Fen Soru Bankası', 'Fen', [
    konu('Basınç', 10, 10, 0),
    konu('DNA ve Genetik Kod', 10, 8, 0, { 1: [9, 2, '2026-11-16'], 2: [8, 3, '2026-11-28', 'koc'], 3: { atlandi: '' }, 4: [6, 5, '2026-12-12'] }),
  ]),
  kitap('tur', 'Örnek Türkçe Soru Bankası', 'Türkçe', [konu('Fiilimsiler', 10, 8, 1, { 2: { yarim: '2026-12-19', kalan: 5 } }), konu('Cümlenin Ögeleri', 8, 8, 0)]),
  kitap('par', 'Örnek Paragraf Kitabı', 'Türkçe', [konu('Paragraf', 20, 20, 2, { 3: [7, 3, '2026-11-30'], 4: [6, 3, '2026-12-08'], 5: [5, 4, '2026-12-18'] }, { soru: 10 })]),
  kitap('ink', 'Örnek İnkılap Soru Bankası', 'İnkılap Tarihi', [konu('Millî Uyanış', 8, 8, 0, { 1: [9, 2, '2026-12-16'], 2: { bekliyor: '2026-12-23' } })]),
  kitap('ing', 'Örnek İngilizce Soru Bankası', 'İngilizce', [konu('Friendship', 8, 6, 0, { 1: [10, 2, '2026-11-25'], 2: [9, 2, '2026-12-05', 'koc'], 3: [8, 3, '2026-12-15'] })]),
  kitap('fen2', 'Örnek Fen Yaprak Testleri', 'Fen', [konu('Basınç', 6, 0, 0)], 'yedek'),
  kitap('mat2', 'Örnek Matematik Yaprak Testleri', 'Matematik', [konu('Çarpanlar ve Katlar', 8, 0, 0, { 1: [8, 3, '2026-10-06'], 2: [9, 2, '2026-10-13'] })], 'ara'),
  kitap('yaz', 'Örnek Yaz Tekrar Kitabı', 'Karma', [konu('Karma Tekrar', 3, 0, 0, { 1: [8, 3, '2026-08-04'], 2: [9, 3, '2026-08-12'], 3: [9, 2, '2026-08-20'] })], 'bitti'),
];

const KEREM: OgrenciKitabi[] = [
  kitap('mat', 'Örnek Matematik Soru Bankası', 'Matematik', [
    konu('Üslü İfadeler', 12, 10, 0, { 1: [8, 3, '2026-11-13'], 2: [9, 3, '2026-11-20'], 3: [9, 2, '2026-11-27'], 4: [9, 2, '2026-12-09'] }),
    konu('Kareköklü İfadeler', 12, 8, 0, { 1: [7, 4, '2026-12-18'] }),
    konu('Çarpanlar ve Katlar', 10, 10, 6, { 7: [9, 2, '2026-11-15'], 8: [10, 2, '2026-11-23'] }),
    konu('Veri Analizi', 8, 6, 0, {}, { gelmedi: true }),
  ]),
  kitap('fen', 'Örnek Fen Soru Bankası', 'Fen', [
    konu('Basınç', 10, 8, 0),
    konu('DNA ve Genetik Kod', 10, 8, 0, { 1: [8, 3, '2026-11-19', 'koc'], 2: [9, 2, '2026-11-29'], 3: [8, 4, '2026-12-07'] }),
  ]),
  kitap('tur', 'Örnek Türkçe Soru Bankası', 'Türkçe', [
    konu('Fiilimsiler', 10, 8, 0, { 1: [9, 2, '2026-11-17'], 2: [8, 3, '2026-11-28', 'koc'], 3: { atlandi: 'Takıldım' }, 4: [7, 4, '2026-12-13'] }),
    konu('Cümlenin Ögeleri', 8, 6, 0, { 1: [8, 3, '2026-12-11'] }),
  ]),
  kitap('par', 'Örnek Paragraf Kitabı', 'Türkçe', [konu('Paragraf', 20, 14, 1, { 2: [6, 3, '2026-12-16'] }, { soru: 10 })]),
  kitap('ink', 'Örnek İnkılap Soru Bankası', 'İnkılap Tarihi', [konu('Millî Uyanış', 8, 6, 0, { 1: [8, 3, '2026-12-20', 'kendi'] })]),
  kitap('ing', 'Örnek İngilizce Soru Bankası', 'İngilizce', [konu('Friendship', 8, 6, 0, { 1: [9, 2, '2026-11-22'], 2: { bekliyor: '2026-12-15' } })]),
  kitap('geo', 'Örnek Geometri Soru Bankası', 'Matematik', [konu('Üçgenler', 8, 0, 0), konu('Eşlik ve Benzerlik', 6, 0, 0)], 'yedek', true),
];

const raf = (id: string, ad: string, ders: string, konular: [string, number, number?][]): RafKitabi => ({ id, ad, ders, yayin: 'Örnek Yayınevi', yil: '2026', sinif: '8. sınıf', program: '2018', konular: konular.map(([a, sayi, soru = 12]) => ({ ad: a, sayi, soru })), belirsiz: [] });

export const ORNEK_RAF: RafKitabi[] = [
  raf('mat', 'Örnek Matematik Soru Bankası', 'Matematik', [['Üslü İfadeler', 12], ['Kareköklü İfadeler', 12], ['Çarpanlar ve Katlar', 10], ['Veri Analizi', 8]]),
  raf('fen', 'Örnek Fen Soru Bankası', 'Fen', [['Basınç', 10], ['DNA ve Genetik Kod', 10]]),
  raf('tur', 'Örnek Türkçe Soru Bankası', 'Türkçe', [['Fiilimsiler', 10], ['Cümlenin Ögeleri', 8]]),
  raf('par', 'Örnek Paragraf Kitabı', 'Türkçe', [['Paragraf', 20, 10]]),
  raf('ink', 'Örnek İnkılap Soru Bankası', 'İnkılap Tarihi', [['Millî Uyanış', 8]]),
  raf('ing', 'Örnek İngilizce Soru Bankası', 'İngilizce', [['Friendship', 8]]),
  raf('geo', 'Örnek Geometri Soru Bankası', 'Matematik', [['Üçgenler', 8], ['Eşlik ve Benzerlik', 6]]),
  raf('tur2', 'Örnek Türkçe Yaprak Testleri', 'Türkçe', [['Paragraf', 6, 10], ['Fiilimsiler', 4]]),
  raf('din', 'Örnek Din Kültürü Soru Bankası', 'Din Kültürü', [['Kader İnancı', 6], ['Zekât ve Sadaka', 6]]),
];

export const KITAP_KONULARI: Record<string, string[]> = {
  Matematik: ['Üslü İfadeler', 'Kareköklü İfadeler', 'Çarpanlar ve Katlar', 'Veri Analizi', 'Üçgenler', 'Eşlik ve Benzerlik'],
  Fen: ['Basınç', 'DNA ve Genetik Kod'],
  Türkçe: ['Paragraf', 'Fiilimsiler', 'Cümlenin Ögeleri'],
  'İnkılap Tarihi': ['Millî Uyanış'],
  'Din Kültürü': ['Kader İnancı', 'Zekât ve Sadaka'],
  İngilizce: ['Friendship'],
};

type Kisi = Omit<KocKitapOgrencisi, 'ilkKayit'>;
const kisi = (id: string, ad: string, sinif: string, ek: Partial<Kisi> = {}): Kisi => ({ id, ad, sinif, kitaplar: [], onay: [], sor: [], eksik: [], denemeler: {}, kapananFark: [], ...ek });
const EKSIK = ['Üslü İfadeler', 'Basınç', 'Paragraf'];

const KISILER: (Kisi & { sonKontrol?: string })[] = [
  kisi('elif.n27', 'Elif Naz', '8/A', { dershaneli: true, kitaplar: ELIF, eksik: EKSIK, denemeler: { 'Üslü İfadeler': [[1, 3], [1, 3]] }, onay: [{ ad: 'Örnek Dershane Matematik Kitabı', testler: [{ konu: 'Üslü İfadeler', no: 1, soru: 12, dogru: 8, yanlis: 3 }] }] }),
  kisi('kerem.a27', 'Kerem', '8. sınıf', { kitaplar: KEREM, eksik: EKSIK, denemeler: { 'Üslü İfadeler': [[1, 3], [1, 3]] }, sor: ['Basınç'] }),
  // Eski ve yeni program eşlemesi örnektir, gerçek sitede onaylayan öğretmenin listesinden gelir.
  kisi('ada.m28', 'Ada', '7. sınıf', {
    eskiKitap: { ad: 'Örnek 7. Sınıf Matematik Kitabı', ders: 'Matematik', yil: '2023', sinav: '2028 LGS', konular: [
      { ad: 'Örnek konu 1', sayi: 6, soru: 12, uyum: 'ayni' },
      { ad: 'Örnek konu 2', sayi: 8, soru: 12, uyum: 'ayni' },
      { ad: 'Örnek konu 3', sayi: 7, soru: 12, uyum: 'kismen' },
      { ad: 'Örnek konu 4', sayi: 5, soru: 12, uyum: 'kalkti' },
    ] },
  }),
  kisi('derya', 'Derya', '8. sınıf', { onay: [{ ad: 'Örnek Fen Soru Bankasi', testler: [] }] }),
  kisi('yagmur', 'Yağmur', '8. sınıf'),
  kisi('ege', 'Ege', '8/C', { dershaneli: true }),
];
const SON_KONTROL: Record<string, string> = { 'elif.n27': '2026-12-22', 'kerem.a27': '2026-12-17' };

export function ornekOgrenciler(bugun: string): KocKitapOgrencisi[] {
  const kay = gunFarki(YAZILDIGI_GUN, bugun);
  const tasi = (t?: string) => t && gunEkle(t, kay);
  return KISILER.map((o) => ({
    ...o,
    ilkKayit: gunEkle(bugun, -90),
    kitaplar: o.kitaplar.map((k) => ({ ...k, konular: k.konular.map((c) => ({ ...c, testler: c.testler.map((t) => ({ ...t, tarih: tasi(t.tarih), bakildi: t.bakildi && tasi(SON_KONTROL[o.id]) })) })) })),
  }));
}

const BELIRSIZ: [string, number, number][] = [['Karma test 1', 0, 1], ['Tarama testi', 2, 0], ['Bölüm sonu testi', 1, 3]];

/** Gerçek dosya okunmaz, hep aynı örnek gelir: 42 test hazır, 3 testin konusu belirsiz. */
export function ornekExcel(ders: string): ExcelOnizleme {
  const l = KITAP_KONULARI[ders] ?? KITAP_KONULARI.Matematik;
  const ilk = l.slice(0, 3);
  const pay = Math.floor(42 / ilk.length);
  return {
    konular: ilk.map((ad, i) => ({ ad, sayi: i ? pay : 42 - pay * (ilk.length - 1), soru: 12 })),
    belirsiz: BELIRSIZ.map(([ad, a, b]): BelirsizTest => ({ ad, soru: 12, secenekler: [...new Set([l[a % l.length], l[b % l.length]])] })),
    tekrar: 1,
    siraDisi: [{ ad: 'Genel tekrar', soru: 120 }],
  };
}
