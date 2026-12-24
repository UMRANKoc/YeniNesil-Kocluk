import { beforeAll, describe, expect, it } from 'vitest';
import { bekleyenler, GORUSME_YAZISI, SABLONLAR } from '../../../src/mesaj/mantik';
import type { Hesap, MesajIsi, MesajVerisi, Yazisma } from '../../../src/servis/tipler';
import { KuralHatasi } from '../../../src/servis/tipler';
import { sunucuServisi as servis } from '../../../src/servis/sunucu';
import { gir, kimlik, sifreVer, tablo } from './yardimci';

let elif = '';
const [soru, yanit, uyari, veliye] = Array.from({ length: 4 }, () => crypto.randomUUID());

beforeAll(async () => {
  for (const k of ['elif', 'kerem', 'deniz', 'sevgi']) await sifreVer(k);
  await tablo('rpc/deneme_kisitsiz', 'POST', { p_hesap: await kimlik('sevgi') });
  elif = await kimlik('elif');
  await tablo('konusma_istegi?id=not.is.null', 'DELETE');
  await tablo('mesaj?id=not.is.null', 'DELETE');
});

const kutu = (v: MesajVerisi, veli = false) => v.yazismalar.find((y) => y.ogrenciId === elif && (veli ? y.veli?.startsWith('Sevgi') : !y.veli)) as Yazisma;
const yaz = (h: Hesap, is: MesajIsi) => servis.mesajYaz(h, is);
const an = Date.now();

describe('mesajlar', () => {
  it('öğrenci sorar, konuşmak ister', async () => {
    const h = await gir('elif');
    const ilk = await servis.mesajlariOku(h);
    expect(ilk).toMatchObject({ koc: 'Deniz Hoca', alicilar: undefined, ayar: { acilis: 9, kapanis: 18, aramaSiniri: 17, aramaSaati: 12, duzeltDakika: 15 } });
    expect(ilk.ayar.tatiller).toContain('2027-01-01');
    expect(ilk.yazismalar).toHaveLength(1);
    const y = kutu(ilk).id;
    await yaz(h, { tur: 'gonder', yazisma: y, id: soru, an, yazi: 'Üçüncü soruyu anlamadım' });
    const v = await yaz(h, { tur: 'konus', yazisma: y, an });
    expect(kutu(v)).toMatchObject({ ogrenci: 'Elif Naz', sinif: '8/A', telefon: undefined, konus: expect.any(Number), mesajlar: [{ id: soru, kim: 'karsi', yazi: 'Üçüncü soruyu anlamadım' }] });
    expect(bekleyenler(kutu(v))).toHaveLength(1);
    await expect(yaz(h, { tur: 'gorustu', yazisma: y, an })).rejects.toThrow(KuralHatasi);
  });

  it('koç okur, görüşme önerir, yanıtlar', async () => {
    const h = await gir('deniz');
    const ilk = await servis.mesajlariOku(h);
    expect(ilk.alicilar?.veli.hepsi).toBeGreaterThan(0);
    const y = kutu(ilk).id;
    expect(kutu(ilk)).toMatchObject({ telefon: expect.any(String), konus: expect.any(Number) });
    await yaz(h, { tur: 'oku', yazisma: y, an });
    await yaz(h, { tur: 'gonder', yazisma: y, id: crypto.randomUUID(), an, yazi: GORUSME_YAZISI, gorusme: true });
    let v = await yaz(h, { tur: 'gorustu', yazisma: y, an });
    expect(kutu(v)).toMatchObject({ konus: undefined, gorus: undefined });
    // Görüşme yazısı ders sorusunu kapatmaz, yanıt kapatır.
    expect(bekleyenler(kutu(v))).toHaveLength(1);
    v = await yaz(h, { tur: 'gonder', yazisma: y, id: yanit, an, yazi: 'Çizimi yarın birlikte yapalım' });
    expect(bekleyenler(kutu(v))).toHaveLength(0);
  });

  it('velinin ödev uyarısı öğrencininkinden önce gitmez', async () => {
    const h = await gir('deniz');
    const v = await servis.mesajlariOku(h);
    const veliUyarisi: MesajIsi = { tur: 'gonder', yazisma: kutu(v, true).id, id: veliye, an, yazi: SABLONLAR.veli['Ödev uyarısı'] };
    await expect(yaz(h, veliUyarisi)).rejects.toThrow('Önce öğrenciye haber ver');
    await yaz(h, { tur: 'gonder', yazisma: kutu(v).id, id: uyari, an, yazi: SABLONLAR.ogrenci['Ödev uyarısı'] });
    expect(kutu(await yaz(h, veliUyarisi), true).mesajlar.map((m) => m.id)).toContain(veliye);
  });

  it('veli yalnız kendi kutusunu görür', async () => {
    const h = await gir('sevgi');
    const v = await servis.mesajlariOku(h);
    expect(v.yazismalar).toHaveLength(1);
    expect(v.yazismalar[0].mesajlar.map((m) => m.id)).toEqual([veliye]);
    expect(JSON.stringify(v)).not.toContain('Üçüncü soruyu');
  });
});
