import { describe, expect, it } from 'vitest';
import type { Kamp, KampVerisi } from '../servis';
import { KAMP_AYARI, KAMP_OGRENCILERI, LISTELER, ornekKamplar } from '../servis/denemeKamp';
import { baglantiTuru, bosEkleme, durum, haftaSatirlari, hesapla, ilkSecim, kampListesi, planYazisi, sayacYazisi, secilenler, tempoDegistir, tempoHesabi, videoIsi, type Ekleme } from './mantik';

const HAFTA = '2026-12-28';
const v: KampVerisi = { alindi: '', tarih: '2026-12-24', ayar: KAMP_AYARI, ogrenciler: KAMP_OGRENCILERI.map((o) => ({ ...o, ilkHafta: HAFTA })), kamplar: ornekKamplar(HAFTA), kayitli: [] };
const kisi = (id: string) => v.ogrenciler.find((o) => o.id === id)!;
const kamp = (id: string) => v.kamplar.find((k) => k.id === id)!;
const ekle = (ogrenciId: string, ek: Partial<Ekleme> = {}): Ekleme => ({ ...bosEkleme(), adim: 3, ogrenciId, liste: LISTELER.fen, secili: [...ilkSecim(kisi(ogrenciId), LISTELER.fen), 'x2'], kararlar: { x1: null, x2: 'Basınç' }, ...ek });

describe('karardaki örnekler', () => {
  it('Derya: 21 video, üç tempo', () => {
    const h = tempoHesabi(v, ekle('derya'));
    expect([h.videolar.length, h.tempo, h.enCok]).toEqual([21, 2, 4]);
    expect(h.secenekler.slice(1).map((s) => [s.sonuc!.bitis, s.sonuc!.enGec])).toEqual([['2027-03-12', '2027-03-26'], ['2027-02-13', '2027-02-20'], ['2027-02-02', '2027-02-09']]);
  });
  it('Kerem: 7 gün kaydı', () => {
    const d = durum(v, kamp('kerem'));
    expect([d.hesap.bitis, kamp('kerem').ilk, kamp('kerem').enGec, d.kayma, d.asti]).toEqual(['2027-03-30', '2027-03-23', '2027-04-06', 7, false]);
    expect(sayacYazisi(kamp('kerem'))).toBe("36 videodan 9'u pekişti");
    expect(haftaSatirlari(d.buHafta).map((x) => [x.gun, x.video.no, x.test])).toEqual([[0, 2, false], [1, 2, true], [3, 3, false], [5, 3, true]]);
  });
  it('açılmayan video çıkarılınca ve tempo artınca', () => {
    const k = kamp('kerem');
    const yeni = (x: Kamp) => durum({ ...v, kamplar: [x] }, x).hesap.bitis;
    expect(yeni({ ...k, videolar: k.videolar.filter((x) => !x.acilmiyor) })).toBe('2027-03-26');
    expect(yeni({ ...k, tempo: 3 })).toBe('2027-02-27');
  });
  it('Yağmur takılı: haftaya yeni video yazılmaz', () => {
    const d = durum(v, kamp('yagmur'));
    expect([d.hesap.bitis, d.takilan?.id, d.buHafta]).toEqual(['2027-04-06', 'Üslü İfadeler3', []]);
  });
});

describe('hedef tarih', () => {
  it('yetiştiren en küçük tempo', () => expect(tempoHesabi(v, ekle('derya', { hedef: '2027-02-28' }))).toMatchObject({ tempo: 3, hedef: { tur: 'yeter', tempo: 3 } }));
  it('yetmiyorsa kaç video çıkacağını söyler', () => expect(tempoHesabi(v, ekle('derya', { hedef: '2027-01-31' }))).toMatchObject({ tempo: 4, hedef: { tur: 'yetmez', cikar: 5 } }));
  it('geçmiş tarih', () => expect(tempoHesabi(v, ekle('derya', { hedef: '2026-12-25' })).hedef).toEqual({ tur: 'yakin' }));
});

it('aynı öğrencinin iki kampı birlikte sığar', () => {
  const h = tempoHesabi(v, ekle('kerem.a27'));
  // 11 görev, 5'i kamp dışı, 4'ü süren kamp: bir videoluk yer kalır.
  expect([h.enCok, h.tempo]).toEqual([1, 1]);
  expect(h.secenekler[1].sonuc).toBeNull();
});

it('45 dakikayı aşan video iki parça ve bir test sayılır', () => {
  const uzun = { id: 'u', konu: 'K', no: 1, dk: 40 };
  expect(videoIsi(KAMP_AYARI, 40, 1)).toBe(60);
  const [p] = hesapla(KAMP_AYARI, kisi('derya'), [uzun], { basla: HAFTA, tempo: 2 })!.plan;
  expect([p.gun, p.testGunu]).toEqual([0, 2]);
});

it('tatile iş konmaz', () => {
  const plan = hesapla(KAMP_AYARI, kisi('derya'), LISTELER.mat.videolar, { basla: HAFTA, tempo: 4 })!.plan;
  expect(plan.filter((p) => p.hafta === HAFTA).some((p) => p.gun === 4 || p.testGunu === 4)).toBe(false);
});

it('seçim: dershanelide eksikler, dershanesizde bitmeyenler', () => {
  expect(secilenler(ekle('elif.n27', { liste: LISTELER.mat, secili: ilkSecim(kisi('elif.n27'), LISTELER.mat), kararlar: {} })).map((x) => x.konu)).toEqual(Array(5).fill('Üslü İfadeler'));
  expect(ilkSecim(kisi('elif.n27'), LISTELER.tek).length).toBe(1);
});

it('başka öğrenciye ilerleme ve açılmayan video gitmez', () => {
  const l = kampListesi(kamp('kerem'));
  expect(l.videolar.length).toBe(35);
  expect(l.videolar.some((x) => x.bitti || x.test)).toBe(false);
});

it('kayma nedeni yalnız tarih daha ileri giderse değişir', () => {
  expect(tempoDegistir(v, kamp('kerem'), 3).neden).toBe('Koç yanıtı beklendi');
  expect(tempoDegistir(v, kamp('kerem'), 1).neden).toBe('Program yenilendi');
});

it('bağlantı ve plan yazısı', () => {
  expect(['https://www.youtube.com/playlist?list=PL1', 'youtu.be/abc', 'https://m.youtube.com/watch?v=abc', 'ornek.com/ders', 'https://youtube.com/watch'].map(baglantiTuru)).toEqual(['liste', 'tek', 'tek', null, null]);
  expect(planYazisi(tempoHesabi(v, ekle('derya')).sonuc!.plan.slice(0, 2))).toBe('Basınç 1 ve 2. video');
});
