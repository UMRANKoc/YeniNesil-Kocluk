import { expect, it } from 'vitest';
import { yanlisSay } from './deneme';

it('5. yanlışta 1 dakika, sonra 5, 15 ve en çok 30 dakika bekletir', () => {
  let s: ReturnType<typeof yanlisSay> | undefined;
  const dakikalar = Array.from({ length: 9 }, (_, i) => (s = yanlisSay(s, i * 1000)).bekleme?.dakika);
  expect(dakikalar).toEqual([undefined, undefined, undefined, undefined, 1, 5, 15, 30, 30]);
});

it('24 saat sonra sayım baştan başlar', () => {
  expect(yanlisSay({ sayi: 4, son: 0 }, 25 * 60 * 60 * 1000)).toMatchObject({ sayi: 1 });
});
