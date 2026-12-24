import { expect, it } from 'vitest';
import { kuyrugaEkle, kuyrukOku, kuyruktanCikar, kuyrukUygula } from './kuyruk';

const kayit = (gorevId: string, yanlis?: number, tarih = '2026-12-24') => ({ tarih, gorevId, isaret: { durum: 'yapildi' as const, yanlis, bos: 0 } });

it('aynı görevin son işareti kalır', () => {
  kuyrugaEkle('a', kayit('m', 1));
  kuyrugaEkle('a', kayit('m', 2));
  expect(kuyrukOku('a')).toEqual([kayit('m', 2)]);
});

it('gönderim sürerken değişen işaret kaybolmaz', () => {
  kuyrugaEkle('b', kayit('m', 1));
  const giden = kuyrukOku('b')[0];
  kuyrugaEkle('b', kayit('m', 3));
  kuyruktanCikar('b', giden);
  expect(kuyrukOku('b')).toEqual([kayit('m', 3)]);
  kuyruktanCikar('b', kayit('m', 3));
  expect(kuyrukOku('b')).toEqual([]);
});

it('yalnız o günün işaretleri uygulanır, geri alınan silinir', () => {
  const eski = { m: { durum: 'yapildi' as const }, f: { durum: 'yapildi' as const } };
  const son = kuyrukUygula(eski, [{ tarih: '2026-12-24', gorevId: 'm', isaret: null }, { tarih: '2026-12-23', gorevId: 'f', isaret: null }], '2026-12-24');
  expect(son).toEqual({ f: { durum: 'yapildi' } });
});
