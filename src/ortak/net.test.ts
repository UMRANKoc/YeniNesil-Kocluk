import { expect, it } from 'vitest';
import type { SinavSonucu } from '../servis';
import { ornekSinavlar } from '../servis/denemeSinav';
import { sinavBilgisi } from '../servis/denemeVeli';
import { dersNeti, egilim, kapsamYazisi, netYaz, sayimlar, toplamNet } from './net';

const elif = sinavBilgisi(ornekSinavlar('elif.n27', '2026-12-21'));
const kerem = sinavBilgisi(ornekSinavlar('kerem.a27', '2026-12-21'));
/** Yalnız Türkçede boş bırakılmış denemeler: 90 − boş net. */
const uclu = (...bos: number[]) => ({
  ...elif,
  sinavlar: bos.map((b, i): SinavSonucu => ({ ...elif.sinavlar[0], id: 'u' + i, tarih: `2026-12-0${i + 1}`, dersler: { ...Object.fromEntries(elif.dersler.map((d) => [d.ad, [0, 0]])), Türkçe: [0, b] } })),
});

it('karardaki netler', () => {
  expect(elif.sinavlar.map((x) => netYaz(toplamNet(elif, x.dersler)))).toEqual(['52,33', '56,67', '55,33']);
  expect(kerem.sinavlar.map((x) => netYaz(toplamNet(kerem, x.dersler)))).toEqual(['39,33', '18,00', '46,67']);
  expect(netYaz(dersNeti(elif, 'Din', [10, 0]))).toBe('−3,33');
  expect(sayimlar(kerem, kerem.sinavlar[1].dersler)).toEqual({ soru: 40, yanlis: 12, bos: 6, dogru: 22 });
});

it('6 netten küçük fark belirgin sayılmaz, eşit net yönü bozmaz', () => {
  const tur = (...bos: number[]) => egilim(uclu(...bos)).tur;
  expect([tur(6, 3, 1), tur(8, 5, 2), tur(5, 5, 11), tur(3, 0, 10)]).toEqual(['belirsiz', 'artti', 'azaldi', 'dalgali']);
});

it('eğilime yarım, silinmiş ve başka yayının denemesi girmez', () => {
  expect(egilim(kerem)).toEqual({ tur: 'eksik', kac: 2, yayin: 'Örnek Yayın A' });
  expect(egilim(elif).tur).toBe('belirsiz');
  expect(egilim({ ...elif, sinavlar: elif.sinavlar.map((x, i) => (i ? x : { ...x, silindi: '2026-12-24' })) }).kac).toBe(2);
  expect(egilim({ ...elif, sinavlar: [] })).toEqual({ tur: 'eksik', kac: 0, yayin: undefined });
});

it('çözülmeyen dersi olan deneme tam sayılmaz', () => {
  const { Din: _, ...dersler } = elif.sinavlar[0].dersler;
  expect(kapsamYazisi(elif, { ...elif.sinavlar[0], dersler })).toBe('5 ders');
  expect(kapsamYazisi(kerem, kerem.sinavlar[1])).toBe('Yalnız sayısal');
});
