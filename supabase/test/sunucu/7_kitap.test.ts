import { beforeAll, describe, expect, it } from 'vitest';
import { isler } from '../../../src/kitap/mantik';
import { bugunTarihi, gunEkle } from '../../../src/ortak/tarih';
import { KuralHatasi, type Hesap, type KitapKonusu, type KocKitapIsi, type KocKitapVerisi } from '../../../src/servis/tipler';
import { sunucuServisi as servis } from '../../../src/servis/sunucu';
import { gir, kimlik, sifreVer, tablo } from './yardimci';

const bugun = bugunTarihi();
const KITAP = 'Örnek Üslü Soru Bankası';
let elif = '';
let kitapId = '';
let gorev = '';

beforeAll(async () => {
  for (const k of ['elif', 'deniz', 'mine', 'sevgi']) await sifreVer(k);
  elif = await kimlik('elif');
  const [ders] = await tablo('ders?ad=eq.Matematik&sinav=eq.LGS');
  await tablo('konu', 'POST', ['Üslü İfadeler', 'Kareköklü İfadeler'].map((ad) => ({ ders_id: ders.id, program: '2018', sinif: '8', ad, onaylayan: 'Örnek', onay_at: new Date().toISOString() })));
  await tablo(`gorev?ogrenci_id=eq.${elif}`, 'DELETE');
  for (const t of ['ogrenci_testi', 'test_plani', 'kitap_notu', 'ogrenci_kitap', 'program_taslagi']) await tablo(`${t}?ogrenci_id=eq.${elif}`, 'DELETE');
}, 60_000);

const kisi = (v: KocKitapVerisi) => v.ogrenciler.find((o) => o.id === elif)!;
const konusu = (l: { id: string; konular: KitapKonusu[] }[], ad: string, id = kitapId) => l.find((k) => k.id === id)!.konular.find((c) => c.ad === ad)!;
const testi = (l: { id: string; konular: KitapKonusu[] }[], ad: string, no: number, id = kitapId) => konusu(l, ad, id).testler.find((t) => t.no === no)!;

describe('kitaplar', () => {
  let koc: Hesap;
  const yap = async (is: KocKitapIsi) => servis.kocKitapYaz((koc = await gir('deniz')), is);

  it('koç dosyadan okur, kütüphaneye ekler', async () => {
    koc = await gir('deniz');
    const taslak = { ders: 'Matematik', sinif: '8. sınıf', program: '2018' as const };
    const csv = 'Konu;Test;Soru\n' + [...Array(6)].map((_, i) => `Üslü İfadeler;${i + 1};${i === 5 ? 16 : 12}`).join('\n') + '\nKareköklü İfadeler;1;12\nKareköklü İfadeler;2;12\n;Karma;12\n';
    const d = (await servis.excelOku(koc, new File([csv], 'k.csv'), taslak))!;
    expect(d.konular).toEqual([{ ad: 'Üslü İfadeler', sayi: 6, soru: 12, sorular: [12, 12, 12, 12, 12, 16] }, { ad: 'Kareköklü İfadeler', sayi: 2, soru: 12 }]);
    const { veri } = await yap({ tur: 'rafaEkle', kitap: { ...taslak, ad: KITAP, yayin: 'Örnek Yayın', yil: '2026', konular: d.konular, belirsiz: d.belirsiz } });
    const r = veri.raf.find((x) => x.ad === KITAP)!;
    kitapId = r.id;
    expect(r).toMatchObject({ sinif: '8. sınıf', yil: '2026', konular: d.konular, belirsiz: [{ ad: 'Karma', soru: 12 }] });
    const son = await yap({ tur: 'konusuBelli', raf: r.id, secilen: [{ ad: 'Karma', konu: 'Kareköklü İfadeler' }] });
    expect(son.veri.raf.find((x) => x.id === r.id)).toMatchObject({ belirsiz: [], konular: [{ sayi: 6 }, { sayi: 3 }] });
    await expect(yap({ tur: 'rafaEkle', kitap: { ...taslak, ad: KITAP, yayin: 'Örnek', yil: '2026', konular: d.konular, belirsiz: [] } })).rejects.toThrow(KuralHatasi);
  });

  it('öğrenci ekler, koç ana kitap yapar', async () => {
    const o = await gir('elif');
    let v = await servis.kitapYaz(o, { tur: 'ekle', ad: KITAP });
    expect(v.kitaplar).toMatchObject([{ id: kitapId, tur: 'yedek', yeni: true }]);
    v = await servis.kitapYaz(o, { tur: 'ekle', ad: KITAP });
    expect(v.kitaplar).toHaveLength(1);
    v = await servis.kitapYaz(o, { tur: 'hatirlamiyor', konu: 'Üslü İfadeler' });
    expect(v.sor).toEqual(['Üslü İfadeler']);
    koc = await gir('deniz');
    let k = await servis.kocKitaplari(koc);
    expect(isler(kisi(k), k.ayar, k.tarih).map((x) => x.kisa)).toEqual(['kaldığı test', 'yeni eklediği kitap']);
    expect((await servis.programOku(koc, elif)).konular.Matematik.find((x) => x.ad === 'Üslü İfadeler')?.kitap).toBe('');
    await yap({ tur: 'kitapTuru', kisi: elif, kitap: kitapId, yeni: 'ana' });
    k = (await yap({ tur: 'kaldigi', kisi: elif, konu: 'Üslü İfadeler', n: 2 })).veri;
    expect(kisi(k)).toMatchObject({ sor: [], kitaplar: [{ tur: 'ana', oto: true }] });
    expect(kisi(k).kitaplar[0].yeni).toBeUndefined();
    expect(konusu(kisi(k).kitaplar, 'Üslü İfadeler').testler.map((t) => t.durum)).toEqual(['once', 'once', 'bos', 'bos', 'bos', 'bos']);
    expect((await servis.programOku(koc, elif)).konular.Matematik.find((x) => x.ad === 'Üslü İfadeler')).toMatchObject({ kitap: KITAP, siradakiTest: 3, sonTest: 6 });
  });

  it('sonuç yazılır, programdaki görev de tamamlanır', async () => {
    // Bugünün programına kitabın 3. testi
    const hafta = gunEkle(bugun, -((new Date(bugun + 'T12:00Z').getUTCDay() + 6) % 7));
    let [p] = await tablo(`haftalik_program?ogrenci_id=eq.${elif}&hafta_basi=eq.${hafta}`);
    p ??= (await tablo('haftalik_program', 'POST', { ogrenci_id: elif, hafta_basi: hafta }))[0];
    await tablo(`haftalik_program?id=eq.${p.id}`, 'PATCH', { gonderildi_at: new Date().toISOString() });
    const [test] = await tablo(`kitap_test?kitap_id=eq.${kitapId}&sira=eq.3`);
    const [ders] = await tablo('ders?ad=eq.Matematik&sinav=eq.LGS');
    [{ id: gorev }] = await tablo('gorev', 'POST', { program_id: p.id, ogrenci_id: elif, gun: bugun, tur: 'test', ders_id: ders.id, konu_id: test.konu_id, baslik: 'Üslü İfadeler', soru_sayisi: 12, sure_dk: 24, neden: 'Örnek', kitap_test_id: test.id });

    const o = await gir('elif');
    const once = await servis.kitaplarOku(o);
    expect(once.program).toEqual([{ konu: 'Üslü İfadeler', no: 3 }]);
    const yaz = { tur: 'test', kitap: kitapId, konu: 'Üslü İfadeler', tarih: bugun } as const;
    let v = await servis.kitapYaz(o, { ...yaz, no: 3, sonuc: { durum: 'cozuldu', dogru: 9, yanlis: 2 } });
    expect(testi(v.kitaplar, 'Üslü İfadeler', 3)).toEqual({ no: 3, plan: true, durum: 'cozuldu', dogru: 9, yanlis: 2, tarih: bugun });
    expect((await tablo(`gorev_isareti?gorev_id=eq.${gorev}`))[0]).toMatchObject({ durum: 'yapildi', yanlis: 2, bos: 1 });
    v = await servis.kitapYaz(o, { tur: 'geri', kitap: kitapId, konu: konusu(once.kitaplar, 'Üslü İfadeler') });
    expect(testi(v.kitaplar, 'Üslü İfadeler', 3).durum).toBe('bos');
    expect(await tablo(`gorev_isareti?gorev_id=eq.${gorev}`)).toEqual([]);

    // 16 soruluk 6. test: 3, 4 ve 5 atlanır. Sonra 3'ün nedeni, 4'ün sonucu yazılır.
    await servis.kitapYaz(o, { ...yaz, no: 6, tarih: gunEkle(bugun, -8), sonuc: { durum: 'bekliyor' } });
    await servis.kitapYaz(o, { ...yaz, no: 3, sonuc: { durum: 'neden', neden: 'Takıldım' } });
    v = await servis.kitapYaz(o, { ...yaz, no: 4, sonuc: { durum: 'cozuldu', dogru: 10, yanlis: 1 } });
    expect(konusu(v.kitaplar, 'Üslü İfadeler').testler.slice(2)).toMatchObject([
      { durum: 'atlandi', neden: 'Takıldım' }, { durum: 'cozuldu', kendi: true }, { durum: 'atlandi' }, { durum: 'bekliyor', soru: 16, tarih: gunEkle(bugun, -8) },
    ]);
    await expect(servis.kitapYaz(o, { ...yaz, no: 6, sonuc: { durum: 'cozuldu', dogru: 16, yanlis: 1 } })).rejects.toThrow(KuralHatasi);
  });

  it('koç kontrol eder, sıraya alır, hatırlatır, geri alır', async () => {
    const t = { tur: 'test', kisi: elif, kitap: kitapId, konu: 'Üslü İfadeler' } as const;
    koc = await gir('deniz');
    const v = await servis.kocKitaplari(koc);
    expect(isler(kisi(v), v.ayar, v.tarih).map((x) => x.kisa)).toEqual(['takıldığı 1 test', 'atlanan 1 test', '8 gündür bekleyen sonuç']);
    await yap({ ...t, no: 4, ne: 'kontrol' });
    await servis.kitapYaz(await gir('elif'), { tur: 'test', kitap: kitapId, konu: 'Üslü İfadeler', no: 4, tarih: bugun, sonuc: { durum: 'cozmedi' } });
    let k = (await yap({ ...t, no: 5, ne: 'sirada' })).veri;
    expect(testi(kisi(k).kitaplar, 'Üslü İfadeler', 4)).toMatchObject({ durum: 'cozuldu', bakildi: bugun });
    expect((await servis.programOku(koc, elif)).konular.Matematik.find((x) => x.ad === 'Üslü İfadeler')?.siradakiTest).toBe(5);
    const h = await yap({ ...t, no: 6, ne: 'hatirlat' });
    expect(testi(kisi(h.veri).kitaplar, 'Üslü İfadeler', 6).hatirlatildi).toBe(bugun);
    const o = await gir('elif');
    expect((await servis.mesajlariOku(o)).yazismalar[0].mesajlar.at(-1)?.yazi).toContain('Üslü İfadeler, Test 6');

    koc = await gir('deniz');
    const { geri } = await yap({ tur: 'azalt', kisi: elif, sayilar: { [`${kitapId}|Kareköklü İfadeler`]: 1 } });
    k = await servis.kitapGeriAl(koc, geri);
    expect(testi(kisi(k).kitaplar, 'Kareköklü İfadeler', 3).plan).toBe(true);
    const son = await yap({ tur: 'azalt', kisi: elif, sayilar: { [`${kitapId}|Kareköklü İfadeler`]: 1 } });
    expect(testi(kisi(son.veri).kitaplar, 'Kareköklü İfadeler', 3).plan).toBe(false);
    await servis.kitapYaz(await gir('elif'), { tur: 'test', kitap: kitapId, konu: 'Üslü İfadeler', no: 6, tarih: bugun, sonuc: { durum: 'cozuldu', dogru: 12, yanlis: 4 } });
    await expect(servis.kitapGeriAl(await gir('deniz'), son.geri)).rejects.toThrow(KuralHatasi);
  });

  it('listede olmayan kitap: yazılan testler onayla işlenir', async () => {
    const o = await gir('elif');
    const ad = 'Dershanenin Kitabı';
    await servis.kitapYaz(o, { tur: 'ekle', ad });
    const test = { konu: 'uslu ifadeler', no: 2, soru: 12, dogru: 8, yanlis: 3 };
    await servis.kitapYaz(o, { tur: 'yaz', ad, test });
    await servis.kitapYaz(o, { tur: 'yaz', ad, test: { ...test, no: 5 } });
    const v = await servis.kitapYaz(o, { tur: 'yaz', ad, test: { ...test, dogru: 9 }, eski: test });
    expect(v.onay).toEqual([{ ad, testler: [{ ...test, dogru: 9 }, { ...test, no: 5 }] }]);
    const { veri, geri } = await yap({ tur: 'rafaEkle', onay: { kisi: elif, ad }, kitap: { ad, ders: 'Matematik', yayin: 'Dershane', yil: '2026', sinif: '8. sınıf', program: '2018', konular: [{ ad: 'Üslü İfadeler', sayi: 3, soru: 12 }], belirsiz: [] } });
    const id = veri.raf.find((r) => r.ad === ad)!.id;
    expect(kisi(veri).onay).toEqual([]);
    // 5. test kitabın listesinde yok ama kaybolmaz.
    expect(konusu(kisi(veri).kitaplar, 'Üslü İfadeler', id).testler.map((t) => [t.no, t.durum, t.dogru])).toEqual([[1, 'atlandi', undefined], [2, 'cozuldu', 9], [3, 'atlandi', undefined], [4, 'atlandi', undefined], [5, 'cozuldu', 8]]);
    const eski = await servis.kitapGeriAl(koc, geri);
    expect(kisi(eski).onay).toEqual(v.onay);
    expect(eski.raf.some((r) => r.ad === ad)).toBe(false);
    const son = await yap({ tur: 'onay', kisi: elif, ad });
    expect(kisi(son.veri).onay[0].konusacak).toBe(true);
  });

  it('eski programın kitabı: koç konularını seçer', async () => {
    const [ders] = await tablo('ders?ad=eq.Matematik&sinav=eq.LGS');
    const [ayni, kalkan] = await tablo('konu', 'POST', ['Üslü İfadeler', 'Kalkan Konu'].map((ad) => ({ ders_id: ders.id, program: 'maarif', sinif: '8', ad, onaylayan: 'Örnek', onay_at: new Date().toISOString() })));
    const [k] = await tablo('kitap', 'POST', { ders_id: ders.id, ad: 'Eski Program Kitabı', yayinevi: 'Örnek', basim_yili: 2024, sinif: '8', program: 'maarif' });
    await tablo('kitap_test', 'POST', [ayni, ayni, kalkan].map((x, i) => ({ kitap_id: k.id, konu_id: x.id, sira: i + 1, ad: `Test ${i + 1}`, soru_sayisi: 12 })));
    const v = await servis.kitapYaz(await gir('elif'), { tur: 'ekle', ad: 'Eski Program Kitabı' });
    expect(v.onay.map((x) => x.ad)).toContain('Eski Program Kitabı');
    koc = await gir('deniz');
    const o = kisi(await servis.kocKitaplari(koc));
    expect(o.eskiKitap).toEqual({ ad: 'Eski Program Kitabı', ders: 'Matematik', yil: '2024', sinav: '2027 LGS', konular: [{ ad: 'Üslü İfadeler', sayi: 2, soru: 12, uyum: 'ayni' }, { ad: 'Kalkan Konu', sayi: 1, soru: 12, uyum: 'kalkti' }] });
    const son = kisi((await yap({ tur: 'eskiKitap', kisi: elif, konular: ['Üslü İfadeler'] })).veri);
    expect(son.eskiKitap).toBeUndefined();
    expect(son.kitaplar.find((x) => x.id === k.id)?.konular.map((c) => c.ad)).toEqual(['Üslü İfadeler']);
  });

  it('veli ve başka koç göremez', async () => {
    await expect(servis.kitaplarOku(await gir('sevgi'))).rejects.toThrow(KuralHatasi);
    expect((await servis.kocKitaplari(await gir('mine'))).ogrenciler.some((o) => o.id === elif)).toBe(false);
  });
});
