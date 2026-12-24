import { describe, expect, it } from 'vitest';
import type { Mesaj, MesajAyari, MesajVerisi, Yazisma } from '../servis';
import { alanlar, aramaSozu, aramaYazisi, bekleyenler, durumYazisi, enGec, kalanYazisi, mesajUygula, SABLONLAR, sirala, sonAn, sorumHali, veliUyarilir } from './mantik';

const AYAR: MesajAyari = { acilis: 9, kapanis: 18, aramaSiniri: 17, aramaSaati: 12, tatiller: ['2027-01-01'], duzeltDakika: 15, vazgecSaniye: 10, ekMb: 10, ekSayisi: 3 };
const an = (s: string) => Date.parse(`${s.replace(' ', 'T')}:00+03:00`);
const SIMDI = an('2026-12-24 11:10');
const m = (id: string, kim: Mesaj['kim'], ne: string, ek?: Partial<Mesaj>): Mesaj => ({ id, kim, an: an(ne), yazi: id, ...ek });
const y = (id: string, mesajlar: Mesaj[], ek?: Partial<Yazisma>): Yazisma => ({ id, ogrenciId: id, ogrenci: id, sinif: '8/A', mesajlar, ...ek });
const v = (...yazismalar: Yazisma[]): MesajVerisi => ({ koc: 'Deniz Hoca', ayar: AYAR, yazismalar });

describe('yanıt süresi', () => {
  it.each([
    ['2026-12-24 08:50', '2026-12-24 18:00'],
    ['2026-12-24 22:40', '2026-12-25 18:00'],
    ['2026-12-25 16:00', '2026-12-28 16:00'],
    ['2026-12-26 12:00', '2026-12-28 18:00'],
    ['2026-12-31 15:00', '2027-01-04 15:00'],
    ['2026-12-24 10:50', '2026-12-25 10:50'],
  ])('%s yazılan mesaj en geç %s', (yazildi, son) => expect(enGec(AYAR, an(yazildi))).toBe(an(son)));

  it('konuşma isteği 17.00 öncesinde aynı gün, sonrasında ertesi iş günü', () => {
    expect(aramaSozu(AYAR, an('2026-12-24 10:40'))).toBe(an('2026-12-24 18:00'));
    expect(aramaSozu(AYAR, an('2026-12-24 17:00'))).toBe(an('2026-12-25 12:00'));
    expect(aramaSozu(AYAR, an('2026-12-31 20:00'))).toBe(an('2027-01-04 12:00'));
    expect(aramaYazisi(AYAR, an('2026-12-24 10:40'), SIMDI)).toBe("En geç bugün 18.00'e kadar ara");
  });

  it('kalan süre aşağı yuvarlanır', () => {
    expect(kalanYazisi(an('2026-12-24 14:10'), SIMDI)).toBe('Yanıt için 3 saat kaldı');
    expect(kalanYazisi(an('2026-12-24 18:00'), SIMDI)).toBe('Yanıt için 6 saat kaldı');
    expect(kalanYazisi(an('2026-12-25 10:50'), SIMDI)).toBe('En geç yarın 10.50');
    expect(kalanYazisi(an('2026-12-24 11:00'), SIMDI)).toBe('Süresi geçti, bugün 11.00');
  });
});

describe('yazanın gördüğü söz', () => {
  const soz = (x: Mesaj, simdi = SIMDI, veli?: string) => durumYazisi(AYAR, y('a', [x], { veli }), x, simdi, 'Deniz Hoca').metin;
  it('okunan ve okunmayan mesajda kesin an yazar', () => {
    expect(soz(m('x', 'karsi', '2026-12-24 10:50', { okundu: an('2026-12-24 11:02') }))).toBe("Okundu, 11.02 · En geç yarın 10.50'de yanıtlar");
    expect(soz(m('x', 'karsi', '2026-12-23 14:10'), SIMDI, 'Veli')).toBe("Okunmadı · Deniz Hoca en geç bugün 14.10'da yanıtlar");
  });
  it('çalışma dışında, tatilde ve gecikince', () => {
    expect(soz(m('x', 'karsi', '2026-12-24 22:40'), an('2026-12-24 22:41'))).toBe("Mesajın ulaştı. Koçun şu an çalışmıyor. En geç yarın 18.00'de yanıtlar.");
    expect(soz(m('x', 'karsi', '2026-12-24 08:50'))).toBe("Okunmadı · En geç bugün 18.00'de yanıtlar");
    expect(soz(m('x', 'karsi', '2026-12-31 15:00'), an('2026-12-31 15:01'))).toBe("1 Ocak resmî tatil. En geç 4 Ocak Pazartesi 15.00'te yanıtlar");
    expect(soz(m('x', 'karsi', '2026-12-22 10:00'))).toBe('Yanıt gecikti. Koçuna hatırlattık.');
  });
});

describe('bekleyen mesaj', () => {
  const soru = m('soru', 'karsi', '2026-12-24 10:50');
  it('yanıt hepsini kapatır; gitmemiş, görüşme ve aradım yazısı kapatmaz', () => {
    const yanit = (ek?: Partial<Mesaj>) => bekleyenler(y('a', [soru, m('s2', 'karsi', '2026-12-24 10:55'), m('y', 'koc', '2026-12-24 11:00', ek)])).length;
    expect(yanit()).toBe(0);
    for (const ek of [{ gidiyor: true }, { gorusme: true }, { aradi: true }, { geri: true }]) expect(yanit(ek)).toBe(2);
  });
  it('konuşmak isteyen en üstte, sonra süresi yakın olan', () => {
    const l = [y('bos', []), y('elif', [soru]), y('kerem', [m('k', 'karsi', '2026-12-23 20:15')]), y('nehir', [], { konus: an('2026-12-24 10:40') })];
    expect(sirala(AYAR, l).map((x) => x.id)).toEqual(['nehir', 'kerem', 'elif', 'bos']);
    expect(sonAn(AYAR, l[2])).toBe(an('2026-12-24 18:00'));
  });
});

it('"Sorum yanıtlanmadı" her soru için bir kez çıkar', () => {
  const l = [m('s', 'karsi', '2026-12-23 10:00'), m('c', 'koc', '2026-12-23 11:00')];
  expect(sorumHali(y('a', l), 1)).toBe('sor');
  const ikinci = [...l, m('s2', 'karsi', '2026-12-23 12:00', { sorum: 'c' }), m('c2', 'koc', '2026-12-23 13:00')];
  expect([sorumHali(y('a', ikinci), 1), sorumHali(y('a', ikinci), 3)]).toEqual(['yok', 'gorusme']);
  const yeni = [...ikinci, m('s3', 'karsi', '2026-12-24 09:00'), m('c3', 'koc', '2026-12-24 10:00')];
  expect(sorumHali(y('a', yeni), 5)).toBe('sor');
  expect(sorumHali(y('a', [m('ilk', 'koc', '2026-12-23 10:00')]), 0)).toBe('yok');
  expect(sorumHali(y('a', [m('s', 'karsi', '2026-12-23 10:00', { kapandi: true })]), 0)).toBe('sor');
});

describe('işler', () => {
  const temel = v(y('a', [m('s', 'karsi', '2026-12-24 10:50')]));
  it('aynı mesaj iki kez eklenmez', () => {
    const is = { tur: 'gonder' as const, yazisma: 'a', id: 'n', an: SIMDI, yazi: 'Merhaba' };
    const iki = mesajUygula(mesajUygula(temel, is, 'koc'), is, 'koc');
    expect(iki.yazismalar[0].mesajlar).toHaveLength(2);
  });
  it('ilk hâl ilk düzeltmede saklanır, 15 dakika sonra düzelmez, başkasınınki hiç düzelmez', () => {
    const is = (yazi: string, ne: string) => ({ tur: 'duzelt' as const, yazisma: 'a', id: 's', an: an(ne), yazi });
    const iki = mesajUygula(mesajUygula(temel, is('b', '2026-12-24 10:55'), 'karsi'), is('c', '2026-12-24 11:00'), 'karsi');
    expect(iki.yazismalar[0].mesajlar[0]).toMatchObject({ yazi: 'c', ilk: 's' });
    expect(mesajUygula(temel, is('b', '2026-12-24 11:06'), 'karsi').yazismalar[0].mesajlar[0].yazi).toBe('s');
    expect(mesajUygula(temel, is('b', '2026-12-24 10:55'), 'koc').yazismalar[0].mesajlar[0].yazi).toBe('s');
  });
  it('ulaşılamayınca istek kapanmaz, görüşünce kapanır', () => {
    let x = v(y('a', [], { konus: SIMDI }));
    x = mesajUygula(x, { tur: 'ulasilamadi', yazisma: 'a', id: 'u', an: SIMDI }, 'koc');
    expect(x.yazismalar[0]).toMatchObject({ konus: SIMDI, ulasilamadi: SIMDI, mesajlar: [{ aradi: true }] });
    expect(mesajUygula(x, { tur: 'gorustu', yazisma: 'a', an: SIMDI }, 'koc').yazismalar[0].konus).toBeUndefined();
  });
});

it('velinin ödev uyarısı öğrenciye haber gidince, her uyarı için bir kez açılır', () => {
  const uyari = (ne: string, ek?: Partial<Mesaj>) => m('u' + ne, 'koc', ne, { yazi: SABLONLAR.ogrenci['Ödev uyarısı'], ...ek });
  const veli = y('v', [], { veli: 'Veli' });
  expect(veliUyarilir(undefined, veli)).toBe(false);
  expect(veliUyarilir(y('o', [uyari('2026-12-24 10:00', { gidiyor: true })]), veli)).toBe(false);
  const o = y('o', [uyari('2026-12-24 10:00')]);
  expect(veliUyarilir(o, veli)).toBe(true);
  expect(veliUyarilir(o, y('v', [m('x', 'koc', '2026-12-24 10:30', { yazi: SABLONLAR.veli['Ödev uyarısı'] })]))).toBe(false);
  expect(alanlar(SABLONLAR.veli['Ödev uyarısı'])).toEqual(['Ders', 'Sayı', 'Gün']);
});
