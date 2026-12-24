import { expect, it } from 'vitest';
import { ayni, kalanYazisi, kartAcik, kartGunu, okumaSirasi, tercihGunu } from './mantik';

const TATIL = ['2027-01-01'];

it('kart görüşme gününde çıkar, ertesi gün tatilse öne alınır', () => {
  expect(kartGunu('2026-12-21', 3, TATIL)).toBe('2026-12-24');
  expect(kartGunu('2026-12-28', 3, TATIL)).toBe('2026-12-30');
});

it('koçun son iş günü 15.00’te kalkar', () => {
  expect(kartAcik('2026-12-23', 12, 3, TATIL)).toBeNull();
  expect(kartAcik('2026-12-24', 9, 3, TATIL)).toBe('2026-12-25');
  expect(kartAcik('2026-12-25', 14.9, 3, TATIL)).toBe('2026-12-25');
  expect(kartAcik('2026-12-25', 15, 3, TATIL)).toBeNull();
  expect(kartAcik('2026-12-31', 15, 3, TATIL)).toBeNull();
});

it('koç bütün hafta yoksa kart açılmaz', () => {
  expect(kartGunu('2026-12-21', 3, ['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25'])).toBeNull();
});

it('dershaneliye derssiz gün, dershanesize salı-perşembe arası', () => {
  expect(tercihGunu([1, 3, 5])).toBe(2);
  expect([tercihGunu(null, 3), tercihGunu(null, 0), tercihGunu(null)]).toEqual([3, 2, 2]);
});

it('okuma sırası sayılara bakmaz', () => {
  const l = [{ ad: 'Selin', sinif: '8/A', an: 1 }, { ad: 'Derya', sinif: '8. sınıf', an: 3 }, { ad: 'Toprak', sinif: '12. sınıf', an: 2 }, { ad: 'Kerem', sinif: '8. sınıf', an: 9, gorusme: '19.30' }];
  expect(okumaSirasi(l).map((x) => x.ad)).toEqual(['Kerem', 'Toprak', 'Derya', 'Selin']);
});

it('geçilen soru ile yanıtsız soru aynıdır', () => {
  expect(ayni([4, 7, 5, null], [4, 7, 5])).toBe(true);
  expect(ayni([4, 9, 5, null], [4, 7, 5, null])).toBe(false);
  expect(kalanYazisi('2026-12-25', '2026-12-24')).toBe("Yarın 15.00'e kadar burada");
});
