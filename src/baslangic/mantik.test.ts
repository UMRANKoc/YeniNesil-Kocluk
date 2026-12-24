import { describe, expect, it } from 'vitest';
import { PROFILLER } from '../servis/denemeBaslangic';
import type { BaslangicYaniti } from '../servis';
import { ayni, bosYanit, dershaneFarkli, dinlenmeGunu, eksikler, gunDegisimi, haftaSayilari, kocIsleri, kocNotlari, ozetSatirlari, sade, sorular, toplam, yanitsizlar } from './mantik';

const y = (v: Partial<BaslangicYaniti> = {}): BaslangicYaniti => ({ ...bosYanit(), ...v });
const { 'elif.n27': elif, 'kerem.a27': kerem, 'irmak.y27': irmak, 'toprak.s27': toprak, 'ada.m28': ada } = PROFILLER;

it('okul durumu yalnız 9-12. sınıfa sorulur', () => {
  expect([elif, irmak, toprak].map((p) => sorular(p).length)).toEqual([4, 4, 5]);
});

describe('günler', () => {
  const e = y({ dershane: 'evet', dershaneGunleri: [1, 3, 5] });
  it('karardaki örnek haftalar', () => {
    expect(haftaSayilari(elif, { ...e, gunSayilari: { 4: 2 } })).toEqual([3, 2, 3, 2, 2, 2, 0]);
    expect(toplam(haftaSayilari(kerem, y({ dershane: 'hayir' })))).toBe(18);
    expect(toplam(haftaSayilari(irmak, y({ dershane: 'hayir', gunSayilari: { 0: 4, 1: 4, 2: 4, 3: 4, 4: 4, 5: 2 } })))).toBe(22);
    expect(haftaSayilari(toprak, y({ dershane: 'hayir', okul: 'okul' }))).toEqual([4, 4, 4, 4, 4, 5, 0]);
    expect(haftaSayilari(toprak, y({ dershane: 'hayir', okul: 'acik' }))[5]).toBe(4);
  });
  it('ders günü sınırı aşılmaz', () => expect(haftaSayilari(elif, { ...e, gunSayilari: { 1: 3 } })[1]).toBe(2));
  it('dinlenme ders gününe denk gelmez', () => {
    const d = (g: number[], dinlenme?: number) => dinlenmeGunu(y({ dershane: 'evet', dershaneGunleri: g, dinlenme }));
    expect([d([]), d([6]), d([5, 6]), d([0, 5, 6]), d([0, 1, 2, 3, 4, 5, 6]), d([2], 2), d([0, 1, 2, 3, 4, 5, 6], 3)]).toEqual([6, 5, 0, 1, 6, 6, 3]);
  });
  it('dershane değişince neden söylenir', () => {
    const once = y({ dershane: 'hayir', gun: 'uygun' });
    expect(gunDegisimi(kerem, once, { ...once, dershane: 'evet', dershaneGunleri: [1] })).toBe('Salı dershane günün oldu. En çok 2 görev. Günlerine bir daha bak.');
    expect(gunDegisimi(kerem, once, { ...once, dershane: 'evet', dershaneGunleri: [6] })).toContain('Dinlenme günün artık cumartesi.');
    expect(gunDegisimi(kerem, { ...once, gun: undefined }, { ...once, gun: undefined, dershane: 'evet', dershaneGunleri: [1] })).toBe('');
  });
});

it('boş kalan soruyla da biter, eksikler koça kalır', () => {
  const a = y({ sinif: 'dogru', dershane: 'belirsiz', kitap: 'sonra', gun: 'belirsiz' });
  expect(yanitsizlar(kerem, a)).toEqual([]);
  expect(eksikler(kerem, a)).toEqual(['dershane', 'kitap', 'gun']);
  expect(ozetSatirlari(kerem, a).filter((s) => s.not + s.deger !== '' && (s.not + s.deger).includes('Koçunla')).length).toBe(3);
});

it('görünmeyen değişiklik yeni gönderim istemez', () => {
  const a = y({ dershane: 'hayir', gun: 'uygun' });
  expect(ayni(kerem, a, { ...a, gunSayilari: { 0: 3 } })).toBe(true);
  expect(ayni(kerem, a, { ...a, gunSayilari: { 0: 2 } })).toBe(false);
});

describe('koç', () => {
  const tur = (p: typeof elif, v: Partial<BaslangicYaniti>, k: Parameters<typeof kocIsleri>[3] = []) => kocIsleri('Ada', p, y(v), k).map((x) => x.tur);
  it('dershane belli olmadan öneri açılmaz', () => {
    expect(tur(elif, { sinif: 'dogru', dershane: 'evet', dershaneGunleri: [1, 3, 5] })).toEqual([]);
    expect(tur(elif, { sinif: 'yanlis', dershane: 'evet', dershaneDegisti: true })).toEqual(['sinif', 'dershane']);
    expect(tur(elif, { sinif: 'yanlis', dershane: 'evet', dershaneDegisti: true }, ['sinifKalsin', 'dershaneKalsin'])).toEqual([]);
    expect(tur(kerem, { dershane: 'belirsiz' })).toEqual(['belirsiz']);
    expect(tur(kerem, {})).toEqual(['belirsiz']);
    expect(tur(kerem, { dershane: 'belirsiz' }, ['gitmiyor'])).toEqual([]);
    expect(tur(kerem, { dershane: 'belirsiz' }, ['gidiyor'])).toEqual(['programGir']);
    expect(tur(kerem, { dershane: 'evet', dershaneGunleri: [1] })).toEqual(['programGir']);
    expect(dershaneFarkli(ada, y({ dershane: 'hayir' }))).toBe(true);
    expect(tur(ada, { dershane: 'hayir' })).toEqual(['dershane']);
    expect(tur(ada, { dershane: 'hayir' }, ['dershaneKalsin'])).toEqual(['programGir']);
  });
  it('az görev yalnız koça yazar', () => {
    const az = y({ dershane: 'hayir', gun: 'uygun', gunSayilari: { 0: 1, 1: 1, 2: 1, 3: 1, 4: 1, 5: 0 } });
    expect(kocNotlari(kerem, az)).toEqual(['Haftada 5 görev seçti, en çoğu 18. Görüşmede sor.']);
    expect(kocNotlari(ada, y({ gun: 'uygun', kitap: 'var', kitaplar: ['e7'], yeniKitaplar: ['X'] })).join()).toMatch(/Kitabı onayla: X.*Eski programa göre/);
  });
});

it('arama Türkçe harf istemez', () => expect([sade('İNKILAP'), sade('Şıp')]).toEqual(['inkilap', 'sip']));
