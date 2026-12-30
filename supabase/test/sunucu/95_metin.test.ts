import { beforeAll, expect, it } from 'vitest';
import { sunucuServisi as servis } from '../../../src/servis/sunucu';
import { cik, gir, kimlik, sifreVer, tablo } from './yardimci';

beforeAll(async () => {
  for (const k of ['elif', 'sevgi', 'yonetici']) await sifreVer(k);
});

it('metin girmeden okunur, taslak ve bilinmeyen tür dönmez', async () => {
  cik();
  expect(await servis.metinOku('aydinlatma_ogrenci')).toBeNull();
  await tablo('metin', 'POST', { tur: 'aydinlatma_ogrenci', surum: 1, govde: 'Örnek bilgilendirme', yayin_at: new Date(Date.now() - 1000).toISOString() });
  await tablo('metin', 'POST', { tur: 'aydinlatma_ogrenci', surum: 2, govde: 'Taslak' });
  expect(await servis.metinOku('aydinlatma_ogrenci')).toEqual({ govde: 'Örnek bilgilendirme', gun: expect.stringMatching(/^\d{4}-\d\d-\d\d$/) });
  await expect(servis.metinOku('tanitim' as never)).rejects.toThrow('istek');
});

it('veli çocuğunun bilgilerini ister, yönetici görür ve yanıtladım der', async () => {
  const elif = await kimlik('elif');
  const veli = await gir('sevgi');
  const once = await servis.veriTaleplerim(veli);
  expect(once.kisiler.map((k) => k.id)).toContain(elif);
  const s = await servis.veriIste(veli, elif, 'silme');
  const t = s.talepler.find((x) => x.kisi === elif && x.tur === 'silme')!;
  expect(t.bitti).toBeNull();

  const ben = await gir('yonetici');
  expect((await servis.yonetimVerisi(ben)).talepler).toContainEqual(expect.objectContaining({ id: t.id, ogr: elif, tur: 'silme' }));
  const y = await servis.yonetimIsi(ben, { tur: 'talepBitir', id: t.id });
  if (y.hal !== 'tamam') throw new Error(JSON.stringify(y));
  expect(y.veri.talepler.some((x) => x.id === t.id)).toBe(false);
  expect(y.veri.kayit[0]).toMatchObject({ yazi: 'silme isteği yanıtlandı' });

  const v2 = await gir('sevgi');
  expect((await servis.veriTaleplerim(v2)).talepler.find((x) => x.id === t.id)!.bitti).toBeTruthy();
});
