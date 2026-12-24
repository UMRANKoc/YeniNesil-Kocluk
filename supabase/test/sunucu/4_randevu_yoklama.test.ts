import { beforeAll, describe, expect, it } from 'vitest';
import { bugunTarihi } from '../../../src/ortak/tarih';
import { isGunleri } from '../../../src/randevu/mantik';
import { KuralHatasi, type Hesap, type RandevuIsi, type RandevuVerisi } from '../../../src/servis/tipler';
import { sunucuServisi as servis } from '../../../src/servis/sunucu';
import { gelenYoklamalar } from '../../../src/servis/sunucu/yoklama';
import { randevuAyari } from '../../../src/servis/sunucu/randevu';
import { gir, kimlik, sifreVer, tablo } from './yardimci';

const bugun = bugunTarihi();
let gunler: string[] = [];
let elif = '';
let kerem = '';

beforeAll(async () => {
  for (const k of ['elif', 'kerem', 'irmak', 'deniz', 'sevgi', 'nur']) await sifreVer(k);
  for (const k of ['sevgi', 'nur']) await tablo('rpc/deneme_kisitsiz', 'POST', { p_hesap: await kimlik(k) });
  [elif, kerem] = [await kimlik('elif'), await kimlik('kerem')];
  await tablo('randevu?id=not.is.null', 'DELETE');
  await tablo('uygun_saat?id=not.is.null', 'DELETE');
  gunler = isGunleri(bugun, 3, (await tablo('tatil')).map((t: { gun: string }) => t.gun));
});

const yer = (v: RandevuVerisi, g: number, saat: string) => v.yerler.find((y) => y.tarih === gunler[g] && y.saat === saat)!.id;
const bul = (v: RandevuVerisi, id: string) => v.randevular.find((r) => r.id === id);

describe('randevu', () => {
  const [alinan, davet, velinin] = [crypto.randomUUID(), crypto.randomUUID(), crypto.randomUUID()];
  const yap = (h: Hesap, is: RandevuIsi) => servis.randevuYap(h, is);

  it('koç görüşme adresini yazar', async () => {
    const k = await gir('deniz');
    const oda = { baglanti: 'https://meet.google.com/abc-defg-hij', yedek: 'https://zoom.us/j/1' };
    expect((await servis.randevuYap(k, { tur: 'oda', ...oda })).oda).toEqual(oda);
    expect((await servis.randevuYap(k, { tur: 'oda', baglanti: oda.baglanti })).oda).toEqual({ baglanti: oda.baglanti });
  });

  it('koç sabit görüşme kurar, kaldırır', async () => {
    const h = await gir('deniz');
    const gun = new Date(`${gunler[1]}T00:00Z`).getUTCDay() - 1;
    let v = await yap(h, { tur: 'sabit', ogrenciId: elif, gun, saat: '16.00', siklik: 2 });
    expect(v.sabitler!.find((s) => s.id === elif)).toEqual({ id: elif, ad: 'Elif Naz', sinif: '8/A', gun, saat: '16.00', siklik: 2 });
    expect(v.randevular.filter((r) => r.tur === 'sabit')[0]).toMatchObject({ ogrenciId: elif, tarih: gunler[1], saat: '16.00', durum: 'var' });
    v = await yap(h, { tur: 'sabit', ogrenciId: kerem, gun, saat: '16.10', siklik: 1 });
    expect(v.kapildi).toBe(true);
    v = await yap(h, { tur: 'sabitKaldir', ogrenciId: elif });
    expect(v.randevular).toEqual([]);
    expect(v.sabitler!.filter((s) => s.saat)).toEqual([]);
  });

  it('koç yer açar, davet eder', async () => {
    const h = await gir('deniz');
    const ilk = await servis.randevulariOku(h);
    expect(ilk).toMatchObject({ koc: 'Deniz Hoca', tarih: bugun, randevular: [], yerler: [], dolu: [], ayar: { sure: 15, ara: 5, onceAc: 15, sonraKapat: 10, enGec: '21.00', davetSaat: 24, kapaliDakika: 120 } });
    expect(ilk.gunler).toHaveLength(5);
    expect(ilk.adaylar!.map((a) => a.ad).sort()).toEqual(['Elif Naz', 'Kerem']);
    await yap(h, { tur: 'yerAc', tarih: gunler[1], saatler: ['15.10', '15.30'], kime: 'koc' });
    await yap(h, { tur: 'yerAc', tarih: gunler[1], saatler: ['17.10', '17.30'], kime: 'ogrenci' });
    let v = await yap(h, { tur: 'yerAc', tarih: gunler[1], saatler: ['18.10', '18.30'], kime: 'veli' });
    expect(v.yerler.map((y) => `${y.saat} ${y.kime}`)).toEqual(['15.10 koc', '15.30 koc', '17.10 ogrenci', '17.30 ogrenci', '18.10 veli', '18.30 veli']);
    v = await yap(h, { tur: 'davet', id: davet, yer: yer(v, 1, '15.10'), ogrenciId: elif, konu: 'Denemelerin' });
    expect(bul(v, davet)).toMatchObject({ ogrenci: 'Elif Naz', sinif: '8/A', goruntulu: false, tarih: gunler[1], saat: '15.10', tur: 'koc', durum: 'davet', telefon: expect.any(String) });
    expect(v.adaylar!.map((a) => a.ad)).toEqual(['Kerem']);
  });

  it('öğrenci daveti kabul eder, Bugün ekranı haber verir', async () => {
    const h = await gir('elif');
    expect((await servis.bugunuGetir(h)).randevuHaberi).toBe('davet');
    let v = await servis.randevulariOku(h);
    expect(v.yerler.map((y) => y.saat)).toEqual(['17.10', '17.30']);
    expect(bul(v, davet)).toMatchObject({ durum: 'davet', konu: 'Denemelerin', telefon: undefined });
    v = await yap(h, { tur: 'yanit', id: davet, yanit: 'uygun' });
    expect(bul(v, davet)?.durum).toBe('var');
    // Açık randevusu varken ikincisini alamaz.
    v = await yap(h, { tur: 'al', id: crypto.randomUUID(), yer: yer(v, 1, '17.10') });
    expect(v.kapildi).toBe(true);
    expect(v.randevular).toHaveLength(1);
    expect((await servis.bugunuGetir(h)).randevuHaberi).toBeUndefined();
  });

  it('öğrenci alır, değiştirir, geri alır; başkası dokunamaz', async () => {
    let h = await gir('kerem');
    let v = await servis.randevulariOku(h);
    v = await yap(h, { tur: 'al', id: alinan, yer: yer(v, 1, '17.10') });
    expect(v.kapildi).toBeUndefined();
    v = await yap(h, { tur: 'degistir', id: alinan, yer: yer(v, 1, '17.30') });
    expect(bul(v, alinan)).toMatchObject({ saat: '17.30', onceki: { tarih: gunler[1], saat: '17.10', durum: 'var' } });
    v = await yap(h, { tur: 'geriAl', id: alinan });
    expect(bul(v, alinan)).toMatchObject({ saat: '17.10', onceki: undefined });
    h = await gir('elif');
    await expect(yap(h, { tur: 'iptal', id: alinan })).rejects.toThrow(KuralHatasi);
  });

  it('veli çocuğunun görüşmesinin yalnız saatini görür, kendisi de alır', async () => {
    const h = await gir('sevgi');
    let v = await servis.randevulariOku(h);
    expect(v.cocuklar).toEqual([{ id: elif, ad: 'Elif Naz', sinif: '8/A' }]);
    expect(JSON.parse(JSON.stringify(v.randevular))).toEqual([{ id: davet, ogrenciId: elif, ogrenci: 'Elif Naz', sinif: '8/A', goruntulu: false, tarih: gunler[1], saat: '15.10', tur: 'koc', durum: 'var' }]);
    v = await yap(h, { tur: 'al', id: velinin, yer: yer(v, 1, '18.10'), cocuk: elif, katilan: 'birlikte' });
    expect(bul(v, velinin)).toMatchObject({ goruntulu: true, katilan: 'birlikte', tur: 'veli' });
    expect((await servis.bugunuGetir(await gir('elif'))).randevuHaberi).toBe('veli');
  });

  it('koç izne çıkınca o haftanın görüşmeleri iptal olur', async () => {
    const h = await gir('deniz');
    // Uydurma: bugün, birazdan başlayacak görüşme. Gece yarısına yakınsa da bugünde kalır.
    const son = Math.min(Date.now() + 60_000, Date.parse(`${bugun}T23:59:59+03:00`));
    const [r] = await tablo('randevu', 'POST', { ogrenci_id: kerem, koc_id: await kimlik('deniz'), tur: 'sabit', baslangic: new Date(son).toISOString(), bitis: new Date(son + 900_000).toISOString() });
    let k = await gir('kerem');
    expect((await servis.bugunuGetir(k)).gorusme).toMatchObject({ goruntulu: true });
    expect((await servis.veliOku(await gir('nur'))).gorusmeler).toHaveLength(1);
    await servis.izinYaz(await gir('deniz'), 'bugun');
    k = await gir('kerem');
    expect((await servis.bugunuGetir(k)).kocIzinli).toBe('bugun');
    // Koç bir dakika içinde vazgeçebilir; o ana dek öğrenci eskisini görür.
    expect(bul(await servis.randevulariOku(k), r.id)?.durum).toBe('var');
    expect((await servis.veliOku(await gir('nur'))).kocIzinli).toBe('bugun');
    const v = await servis.randevulariOku(await gir('deniz'));
    expect(bul(v, r.id)).toMatchObject({ durum: 'kocIptal', bildirim: expect.any(Number) });
    await servis.izinYaz(h, null);
    expect((await servis.bugunuGetir(await gir('kerem'))).kocIzinli).toBeUndefined();
  });
});

describe('haftalık yoklama', () => {
  it('öğrenci gönderir, okunana kadar değiştirir', async () => {
    const h = await gir('kerem');
    expect(await servis.yoklamaYanitim(h)).toBeNull();
    expect(await servis.yoklamaGonder(h, [5, null, 7, 8])).toBe(true);
    expect(await servis.yoklamaGonder(h, [4, null, 7, 8])).toBe(true);
    expect(await servis.yoklamaYanitim(h)).toEqual([4, null, 7, 8]);
    await expect(servis.yoklamaGonder(h, [null, null, null, null])).rejects.toThrow('En az bir soruyu yanıtla');
  });

  it('koç geçen haftayla birlikte okur, bakışı kaydedilir', async () => {
    const h = await gir('deniz');
    const l = await gelenYoklamalar(await randevuAyari(), []);
    const k = l.find((y) => y.ogrenciId === kerem && y.gelis.startsWith('değiştirildi, bugün'))!;
    const y = await servis.yoklamaOku(h);
    expect(y.find((x) => x.id === k.id)?.yanitlar).toEqual([{ ad: 'Uyku', once: 5, simdi: 4 }, { ad: 'Stres', once: 6, simdi: null }, { ad: 'Odak', once: 7, simdi: 7 }, { ad: 'Motivasyon', once: 8, simdi: 8 }]);
    expect(await tablo(`yoklama_goruntuleme?yoklama_id=eq.${k.id.split('|')[0]}`)).toHaveLength(1);
    // Ekran kilidi olmayan yerde (burada Node) doğrulama geçmez.
    expect(await servis.yenidenDogrula(h)).toBe(false);
  });

  it('velisi izin vermeyenin kartı çıkmaz, yanıtı gitmez', async () => {
    await tablo(`riza?ogrenci_id=eq.${kerem}&tur=eq.yoklama`, 'PATCH', { geri_alindi_at: new Date().toISOString() });
    const h = await gir('kerem');
    expect((await servis.bugunuGetir(h)).yoklama).toBeUndefined();
    await expect(servis.yoklamaGonder(h, [1, 1, 1, 1])).rejects.toThrow(KuralHatasi);
  });
});

it('18 yaşını dolduran öğrenci izinlerini kendisi verir', async () => {
  const h = await gir('irmak');
  expect((await servis.bugunuGetir(h)).kendiIzni).toBe(true);
  let v = await servis.kendiIzniYaz(h, { tur: 'yoklama', ver: false });
  expect(v).toMatchObject({ yoklama: false, veliler: [{ gorur: false }] });
  await expect(servis.yoklamaGonder(h, [5, 5, 5, 5])).rejects.toThrow(KuralHatasi);
  await servis.kendiIzniYaz(h, { tur: 'yoklama', ver: true });
  v = await servis.kendiIzniYaz(h, { tur: 'veli', veli: v!.veliler[0].id, ver: true });
  expect(v).toMatchObject({ yoklama: true, veliler: [{ gorur: true }] });
  const e = await gir('elif');
  expect(await servis.kendiIzinleri(e)).toBeNull();
  expect((await servis.bugunuGetir(e)).kendiIzni).toBeUndefined();
});
