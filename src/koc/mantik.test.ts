import { describe, expect, it } from 'vitest';
import { isGunuSonra, sonrakiGunAdi } from '../ortak/tarih';
import type { KocIsareti, KocSatiri, KocVerisi } from '../servis';
import { GORUSMELER, satirlar, TOPLU, YOKLAMALAR } from '../servis/denemeKoc';
import { kalanYazisi, listeyiKur } from './mantik';

// Mesaj kutusundan düşen satırlar.
const MESAJDAN: KocSatiri[] = [
  { id: 'konus-nehir', ogrenciId: 'nehir', ad: 'Nehir', sinif: '8/B', grup: 'once', neden: 'Seninle konuşmak istiyor', sure: '', gun: 0, is: { tur: 'ara', telefon: '', yazisma: 'nehir' } },
  { id: 'yanit-v_toprak', ogrenciId: 'toprak', ad: 'Toprak', sinif: '12. sınıf', grup: 'sira', neden: 'Veli mesajı', gun: 0, is: { tur: 'yanit', yazisma: 'v_toprak' } },
];
const veri: KocVerisi = {
  tarih: '2026-12-24', saat: '11.05', satirlar: [...MESAJDAN, ...satirlar('2026-12-24')], gorusmeler: GORUSMELER, yoklamalar: YOKLAMALAR, toplu: TOPLU,
  topluEnEski: '', uzunKalan: 4, mesajlarEksik: false, ayar: { enCokOgrenci: 5 }, isaretler: {},
};
const kur = (i: Record<string, KocIsareti> = {}, bekleyen: string[] = []) => listeyiKur(veri, i, (id) => bekleyen.includes(id), 'Yarın');
const adlar = (g: { ad: string }[]) => g.map((x) => x.ad);

describe('liste', () => {
  it('ilk bakışta en çok 5 öğrenci gösterir, aynı öğrenciyi tek satırda toplar', () => {
    const l = kur();
    expect(adlar(l.once)).toEqual(['Nehir']);
    expect(adlar(l.sira)).toEqual(['Toprak', 'Yağmur', 'Umut', 'Elif Naz']);
    expect(l.sira[2].isler).toHaveLength(2);
    expect(adlar(l.kalan)).toEqual(['Mert', 'Derya', 'Ege', 'Çınar']);
    expect(kalanYazisi(l.kalan)).toBe('4 öğrenci daha bekliyor. Hepsi bugün eklendi.');
  });

  it('bir neden kapanınca öğrencinin öbür nedeni satırda kalır', () => {
    const l = kur({ umut: { is: 'gorustu' } });
    const umut = [...l.sira, ...l.kalan].find((g) => g.ad === 'Umut')!;
    expect(umut.isler.map((i) => i.satir.id)).toEqual(['umut2']);
    expect(l.kapanan[0].durum).toMatchObject({ yazi: 'Umut ile görüştün', geriAlinir: true });
  });
});

describe('mesaj', () => {
  it('öğrenciye soru yanıt bekler', () => {
    const l = kur({ umut: { is: 'mesaj', mesaj: 'x' } });
    expect(l.kapanan).toEqual([]);
    expect(l.sorulan.map((i) => i.satir.id)).toEqual(['umut', 'selin', 'doruk']);
  });

  it('gitmeyen mesaj satırı kapatmaz', () => {
    const l = kur({ yagmur: { is: 'mesaj', mesaj: 'x' } }, ['yagmur']);
    expect(l.sira[1].isler[0].durum).toEqual({ hal: 'acik', yazi: 'Gönderilmedi, bağlanınca gidecek', bekliyor: true });
  });
});

describe('güvenlik satırı', () => {
  it('ulaşılamayınca kapanmaz', () => {
    expect(kur({ 'konus-nehir': { is: 'ulasilamadi', saat: '11.20' } }).once[0].isler[0].durum.yazi).toBe('Ulaşılamadı, 11.20. Yeniden ara.');
  });

  it('"Bugün görüşeceğim" öğrenciyi öne alır, veli mesajı yanında kalır', () => {
    const l = kur({ 'yoklama-toprak': { is: 'gorusecek' } });
    expect(adlar(l.once)).toEqual(['Nehir', 'Toprak']);
    expect(l.once[1].isler.map((i) => i.satir.is.tur)).toEqual(['ara', 'yanit']);
    expect(l.okunmamis).toBe(5);
    expect(adlar(kur({ 'yoklama-toprak': { is: 'gorusecek' }, 'gorus-yoklama-toprak': { is: 'gorustu' } }).once)).toEqual(['Nehir']);
  });
});

it('konu konuşulunca ödevler listeye döner', () => {
  expect(kur({ ege: { is: 'konusuldu' } }).kalan.find((g) => g.ad === 'Ege')?.isler[0].durum.yazi).toContain('3 ödev planlanmayı bekliyor');
});

it('iş günü hafta sonunu atlar', () => {
  expect(isGunuSonra('2026-12-25')).toBe('2026-12-28');
  expect(isGunuSonra('2026-12-24', 2)).toBe('2026-12-28');
  expect([sonrakiGunAdi('2026-12-24'), sonrakiGunAdi('2026-12-25'), sonrakiGunAdi('2026-12-27')]).toEqual(['Yarın', 'Pazartesi', 'Yarın']);
});
