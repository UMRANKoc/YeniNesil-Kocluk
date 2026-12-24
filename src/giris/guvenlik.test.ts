import { expect, it } from 'vitest';
import { aramaIsle, aramaIste, baglantiIste, degistirmedim, istemedim, sifreYenilendi, YEDEK_BOY, yedekYaz, yeniGuven } from './guvenlik';

const AN = '2026-12-24T09:00:00.000Z';
const istekli = baglantiIste({ ...yeniGuven(), yedek: true }, AN);

it('yalnız yedek kod hesabı tümüyle açar ve bir kez kullanılır', () => {
  expect((['kod', 'cihaz', 'baglanti'] as const).map((yol) => { const g = sifreYenilendi(istekli, yol, AN); return [g.kisitli, g.yedek, g.surum, g.istek]; }))
    .toEqual([[false, undefined, 1, undefined], [true, true, 1, undefined], [true, true, 1, undefined]]);
});

it('kısıtı kurumun araması kaldırır; sayı üç kez uymazsa hesap korunur', () => {
  const g = aramaIste(sifreYenilendi(istekli, 'baglanti', AN), '4821');
  expect(aramaIste(g, '1111')).toBe(g);
  const iyi = aramaIsle(g, 'dogrula', AN, '4821');
  expect([iyi.hal, iyi.guven.kisitli, iyi.guven.acildi, iyi.guven.arama]).toEqual(['dogrulandi', undefined, true, undefined]);
  let k = aramaIsle(g, 'dogrula', AN, '0000');
  k = aramaIsle(k.guven, 'dogrula', AN, '0000');
  expect([k.hal, k.guven.kisitli]).toEqual(['uymadi', true]);
  k = aramaIsle(k.guven, 'dogrula', AN, '0000');
  expect([k.hal, k.guven.iptal, k.guven.surum, k.guven.kisitli]).toEqual(['korundu', true, 2, true]);
  // Korunan hesap yeni bağlantıyla da kısıtlı açılır.
  expect(sifreYenilendi(k.guven, 'baglanti', AN)).toMatchObject({ kisitli: true, iptal: undefined });
});

it('"Ben değiştirmedim" oturumu kapatmaz, kısıtlar; kendisi değiştirmişse eski hâline döner', () => {
  const tam = sifreYenilendi(istekli, 'kod', AN);
  const b = degistirmedim(tam, AN);
  expect([b.kisitli, b.surum, b.arama?.neden]).toEqual([true, tam.surum, 'bildirim']);
  // Koçun gördüğü kayda düşmez.
  expect(b.gecmis.at(-1)?.kurum).toBe(true);
  expect(aramaIsle(b, 'dogrula', AN, '').hal).toBe('duruyor');
  expect(aramaIsle(b, 'kendisi', AN).guven).toMatchObject({ kisitli: false, arama: undefined });
  // Araya giren yeni şifre aramayı kaldırmaz.
  const y = sifreYenilendi(b, 'kod', AN);
  expect([y.kisitli, y.arama?.neden]).toEqual([true, 'bildirim']);
  const bekleyen = aramaIste(sifreYenilendi(istekli, 'baglanti', AN), '4821');
  expect(aramaIsle(degistirmedim(bekleyen, AN), 'kendisi', AN).guven.arama).toEqual(bekleyen.arama);
});

it('"Ben istemedim" isteği kapatır, şifreye dokunmaz', () => {
  const g = istemedim(istekli, AN);
  expect([g.istek, g.istenmedi, g.surum, aramaIsle(g, 'gordum', AN).guven.istenmedi]).toEqual([undefined, true, 0, undefined]);
});

it('yedek kod dörtlü yazılır', () => {
  expect([yedekYaz('km7p-4xtr 92hbzz'), yedekYaz('kim'), yedekYaz('ab')]).toEqual(['KM7P 4XTR 92HB', 'KIM', 'AB']);
  expect(yedekYaz('km7p4xtr92hb')).toHaveLength(YEDEK_BOY);
});
