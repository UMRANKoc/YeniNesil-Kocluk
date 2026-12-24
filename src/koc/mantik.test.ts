import { describe, expect, it } from 'vitest';
import { isGunuSonra, sonrakiGunAdi } from '../ortak/tarih';
import type { KocIsareti, KocVerisi } from '../servis';
import { GORUSMELER, satirlar, TOPLU, YOKLAMALAR } from '../servis/denemeKoc';
import { kalanYazisi, listeyiKur } from './mantik';

const veri: KocVerisi = {
  tarih: '2026-12-24', saat: '11.05', satirlar: satirlar('2026-12-24'), gorusmeler: GORUSMELER, yoklamalar: YOKLAMALAR, toplu: TOPLU,
  topluEnEski: '', uzunKalan: 4, mesajlarEksik: false, ayar: { enCokOgrenci: 5, kilitDakika: 10 }, isaretler: {},
};
const kur = (i: Record<string, KocIsareti> = {}, bekleyen: string[] = []) => listeyiKur(veri, i, (id) => bekleyen.includes(id), 'Yarın');
const adlar = (g: { ad: string }[]) => g.map((x) => x.ad);

describe('liste', () => {
  it('ilk bakışta en çok 5 öğrenci gösterir, aynı öğrenciyi tek satırda toplar', () => {
    const l = kur();
    expect(adlar(l.once)).toEqual(['Deniz']);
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
  it('veliye yanıt satırı kapatır ve geri alınamaz, öğrenciye soru yanıt bekler', () => {
    const l = kur({ toprak: { is: 'mesaj', mesaj: 'x' }, umut: { is: 'mesaj', mesaj: 'x' } });
    expect(l.kapanan.map((i) => [i.satir.id, i.durum.geriAlinir])).toEqual([['toprak', undefined]]);
    expect(l.sorulan.map((i) => i.satir.id)).toEqual(['umut', 'selin', 'doruk']);
  });

  it('gitmeyen mesaj satırı kapatmaz', () => {
    const l = kur({ toprak: { is: 'mesaj', mesaj: 'x' } }, ['toprak']);
    expect(l.sira[0].isler[0].durum).toEqual({ hal: 'acik', yazi: 'Gönderilmedi, bağlanınca gidecek. Söz saati 14.10', bekliyor: true });
  });
});

describe('güvenlik satırı', () => {
  it('ulaşılamayınca kapanmaz', () => {
    expect(kur({ deniz: { is: 'ulasilamadi', saat: '11.20' } }).once[0].isler[0].durum.yazi).toBe('Ulaşılamadı, 11.20. Yeniden ara.');
  });

  it('"Bugün görüşeceğim" öğrenciyi öne alır, veli mesajı yanında kalır', () => {
    const l = kur({ 'yoklama-toprak': { is: 'gorusecek' } });
    expect(adlar(l.once)).toEqual(['Deniz', 'Toprak']);
    expect(l.once[1].isler.map((i) => i.satir.is.tur)).toEqual(['ara', 'yanit']);
    expect(l.okunmamis).toBe(5);
    expect(adlar(kur({ 'yoklama-toprak': { is: 'gorusecek' }, 'gorus-yoklama-toprak': { is: 'gorustu' } }).once)).toEqual(['Deniz']);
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
