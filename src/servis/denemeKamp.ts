import { hesapla } from '../kamp/mantik';
import { gunEkle } from '../ortak/tarih';
import type { Kamp, KampAyari, KampOgrencisi, KampVideosu, KaymaNedeni, VideoListesi } from './tipler';

// Bütün adlar, kanallar ve sayılar uydurmadır. Tarihler bugüne göre kayar.

export const KAMP_AYARI: KampAyari = {
  sinavAdi: 'LGS',
  sinav: '2027-06-13',
  // Bayram günleri yayından önce resmî takvimden doğrulanmalı.
  tatiller: ['2027-01-01', '2027-03-09', '2027-03-10', '2027-03-11', '2027-04-23', '2027-05-01', '2027-05-16', '2027-05-17', '2027-05-18', '2027-05-19'],
  pay: 1.5,
  enUzun: 45,
  kampDisi: 5,
  enAzGorev: 4,
  tekrarGunu: 30,
  oneriTempo: 2,
};

const DERSHANELI = { dershaneli: true, sinir: [3, 2, 3, 2, 3, 2, 0], bitirdi: [] };
const DERSHANESIZ = { dershaneli: false, sinir: [3, 3, 3, 3, 3, 3, 0] };
const DORT_KONU = ['Mevsimler ve İklim', 'DNA ve Genetik Kod', 'Çarpanlar ve Katlar', 'Üslü İfadeler'];

export const KAMP_OGRENCILERI: Omit<KampOgrencisi, 'ilkHafta'>[] = [
  { id: 'derya', ad: 'Derya', sinif: '8. sınıf', ...DERSHANESIZ, yapilan: 16, verilen: 20, bitirdi: DORT_KONU },
  { id: 'elif.n27', ad: 'Elif Naz', sinif: '8/A', ...DERSHANELI, yapilan: 17, verilen: 21, eksik: ['Üslü İfadeler', 'Basınç'] },
  { id: 'kerem.a27', ad: 'Kerem', sinif: '8. sınıf', ...DERSHANESIZ, yapilan: 13, verilen: 20, bitirdi: DORT_KONU },
  { id: 'yagmur', ad: 'Yağmur', sinif: '8. sınıf', ...DERSHANESIZ, yapilan: 14, verilen: 20, bitirdi: ['Çarpanlar ve Katlar'] },
  { id: 'ege', ad: 'Ege', sinif: '8/C', ...DERSHANELI, yapilan: 17, verilen: 21, eksik: ['Basınç'] },
  { id: 'ruzgar', ad: 'Rüzgâr', sinif: '8/D', ...DERSHANELI, yapilan: 15, verilen: 20, eksik: ['Basınç'] },
];

const ac = (liste: [string, number[]][]): KampVideosu[] => liste.flatMap(([konu, s]) => s.map((dk, i) => ({ id: konu + (i + 1), konu, no: i + 1, dk })));
const MATEMATIK = ac([
  ['Çarpanlar ve Katlar', [18, 20, 16, 19]], ['Üslü İfadeler', [15, 18, 21, 17, 16]], ['Kareköklü İfadeler', [17, 17, 18, 20, 19]], ['Veri Analizi', [14, 16]],
  ['Olasılık', [15, 18]], ['Cebirsel İfadeler', [19, 22, 20, 18]], ['Doğrusal Denklemler', [16, 21, 19, 17]], ['Eşitsizlikler', [15, 17]],
  ['Üçgenler', [20, 22, 18]], ['Eşlik ve Benzerlik', [17, 19]], ['Dönüşüm Geometrisi', [16]], ['Geometrik Cisimler', [18, 21]],
]);
const FEN = ac([
  ['Mevsimler ve İklim', [16, 18, 15]], ['DNA ve Genetik Kod', [19, 21, 17, 20, 18]], ['Basınç', [18, 20, 17, 16]], ['Madde ve Endüstri', [15, 19, 21, 18, 20, 17]],
  ['Basit Makineler', [16, 19, 18]], ['Enerji Dönüşümleri', [20, 17, 22, 18]], ['Elektrik Yükleri', [19, 16, 21]],
]).map((v): KampVideosu => (v.id === 'Enerji Dönüşümleri3' ? { ...v, izleme: 'youtube' } : v.id === 'Elektrik Yükleri2' ? { ...v, izleme: 'cocuk' } : v));

export const LISTELER: Record<'mat' | 'fen' | 'tek', VideoListesi> = {
  mat: { ad: '8. Sınıf Matematik Kampı', kanal: 'Örnek Matematik Kanalı', ders: 'Matematik', videolar: MATEMATIK, konusuz: [] },
  fen: { ad: 'LGS Fen Kampı', kanal: 'Örnek Fen Kanalı', ders: 'Fen', videolar: FEN, konusuz: [{ id: 'x1', ad: 'Kampa hoş geldiniz', dk: 4 }, { id: 'x2', ad: 'Kaptaki sıvı neden iter?', dk: 14 }] },
  tek: { ad: 'Basınç videosu', kanal: 'Örnek Fen Kanalı', ders: 'Fen', videolar: [{ id: 'Basınç1', konu: 'Basınç', no: 1, dk: 18 }], konusuz: [] },
};

/** İlk bitti kadarı izlendi, ilk pekisti kadarının testi çözüldü. */
const ilerlet = (l: KampVideosu[], bitti: number, pekisti: number, ek: Record<string, Partial<KampVideosu>> = {}) =>
  l.map((v, i): KampVideosu => ({ ...v, bitti: i < bitti ? 'olctu' : undefined, test: i < pekisti || undefined, ...ek[v.id] }));

/** hafta: programı yazılacak haftanın pazartesisi. */
export function ornekKamplar(hafta: string): Kamp[] {
  const kur = (id: string, ogrenciId: string, liste: VideoListesi, videolar: KampVideosu[], once: number, ek: Partial<Kamp> = {}): Kamp => {
    const basla = gunEkle(hafta, -7 * once);
    const o = { ...KAMP_OGRENCILERI.find((x) => x.id === ogrenciId)!, ilkHafta: basla };
    const h = hesapla(KAMP_AYARI, o, videolar, { basla, tempo: 2 })!;
    return { id, ogrenciId, ad: liste.ad, ders: liste.ders, videolar, tempo: 2, hiz: 1, basla, ilk: h.bitis, enGec: h.enGec, neden: 'Koç yanıtı beklendi' as KaymaNedeni, ...ek };
  };
  const { mat, fen } = LISTELER;
  const basinc = FEN.filter((v) => v.konu === 'Basınç');
  const basincAdi = { ad: 'Basınç videoları' };
  const isaret = { bitti: 'isaret' as const };
  return [
    kur('kerem', 'kerem.a27', mat, ilerlet(MATEMATIK, 10, 9, { 'Çarpanlar ve Katlar3': isaret, 'Çarpanlar ve Katlar4': isaret, 'Üslü İfadeler2': isaret, 'Doğrusal Denklemler3': { acilmiyor: true } }), 6),
    kur('yagmur', 'yagmur', mat, ilerlet(MATEMATIK, 7, 6, { 'Üslü İfadeler3': { takildi: 2 } }), 4),
    kur('ege', 'ege', fen, ilerlet(basinc, 2, 1), 1, basincAdi),
    kur('ruzgar', 'ruzgar', fen, ilerlet(basinc, 4, 4), 3, { ...basincAdi, bitti: gunEkle(hafta, -9) }),
  ];
}
