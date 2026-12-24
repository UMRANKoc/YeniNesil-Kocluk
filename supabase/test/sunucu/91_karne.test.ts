import { beforeAll, describe, expect, it, vi } from 'vitest';
import { bugunTarihi } from '../../../src/ortak/tarih';
import { bilgisiEksik, kazanimAnahtari, sayfaDurumu } from '../../../src/sinav/karne';
import { KuralHatasi, type Hesap, type KarneSayfasi, type KocKarneIsi, type KocKarneVerisi } from '../../../src/servis/tipler';
import { sunucuServisi as servis } from '../../../src/servis/sunucu';
import { gir, kimlik, sifreVer, tablo } from './yardimci';

// PDF okuyucu tarayıcı ister; burada dosyanın yazısı doğrudan verilir, sayfalar \f ile ayrılır.
vi.mock('../../../src/sinav/pdf', () => ({ pdfYazisi: async (f: File) => (await f.text()).split('\f') }));

const bugun = bugunTarihi();
const [yil, ay, gun] = bugun.split('-');
const BELIRSIZ = 'Günlük yaşam problemlerini yorumlar.';
const karne = (ad: string, sinif: string, mat: string, ek = '') => [
  'Yayın: Örnek Kurum\tDeneme: Örnek 7', `Tarih: ${gun}.${ay}.${yil}`, `Ad Soyad: ${ad}`, sinif && `Sınıf: ${sinif}`, 'TC Kimlik No: 10000000146', 'Kurum sırası: 14',
  'Ders Soru Doğru Yanlış Boş Net', `Matematik ${mat}`, 'Türkçe 20 16 3 1 15,00', `Matematik\tDenklem kurmayı bilir.\t2\t1`, `Matematik\t${BELIRSIZ}\t1\t0`, ek,
].filter(Boolean).join('\n');
const dosya = (...s: string[]) => new File([s.join('\f')], 'karne.pdf');

let h: Hesap;
let elif = '';
let kerem = '';
const kisi = (v: KocKarneVerisi, id: string) => v.dosya!.sayfalar.find((s) => s.kisi === id) as KarneSayfasi;
const yaz = (is: KocKarneIsi) => servis.kocKarneYaz(h, is);

beforeAll(async () => {
  for (const k of ['elif', 'kerem', 'deniz', 'mine']) await sifreVer(k);
  [elif, kerem] = [await kimlik('elif'), await kimlik('kerem')];
  for (const o of [elif, kerem]) await tablo(`deneme?ogrenci_id=eq.${o}`, 'DELETE');
  await tablo('karne_dosyasi?id=not.is.null', 'DELETE');
  const [ders] = await tablo('ders?ad=eq.Matematik&sinav=eq.LGS');
  await tablo('konu', 'POST', ['Denklem Kurma', 'Grafik Okuma'].map((ad) => ({ ders_id: ders.id, program: '2018', sinif: '8', ad, onaylayan: 'Örnek', onay_at: new Date().toISOString() })));
}, 60_000);

describe('koçun yüklediği karneler', () => {
  let elifSinifi = '';
  let keremSinifi = '';
  it('okur, öğrencilere eşler, sorunluyu ayırır', async () => {
    h = await gir('deniz');
    const once = await servis.kocKarneleri(h);
    expect(once).toMatchObject({ kapali: undefined, dosya: undefined, dosyaGun: 7 });
    expect(once.dersler.map((d) => d.ad)).toEqual(['Matematik', 'Türkçe']);
    [elifSinifi, keremSinifi] = [elif, kerem].map((id) => once.ogrenciler.find((o) => o.id === id)!.sinif);
    const v = await servis.karneleriYukle(h, [dosya('Kapak sayfası', karne('ELİF NAZ NALBANT', elifSinifi, '20 15 3 2 14,00'), 'devam sayfası'), dosya(karne('KEREM AKIN', keremSinifi, '20 15 4 1 15,00'), karne('NEHİR TAŞ', '8/C', '20 15 3 2 14,00'))]);
    expect(v.dosya!.sayfalar.map((s) => [s.yazan, sayfaDurumu(v, s)])).toEqual([[`ELİF NAZ NALBANT · ${elifSinifi}`, 'hazir'], [`KEREM AKIN · ${keremSinifi}`, 'sayi'], ['NEHİR TAŞ · 8/C', 'kisi']]);
    expect(v.dosya!.sayfalar[2].neden).toBe('Bu adda öğrencin yok');
    expect(kisi(v, elif).okunan).toMatchObject({ yayin: 'Örnek Kurum', ad: 'Örnek 7', tarih: bugun, dersler: { Matematik: { dogru: 15, yanlis: 3, bos: 2, net: 14 } } });
    const kayit = JSON.stringify(await tablo('karne?select=*'));
    expect(kayit).not.toContain('10000000146');
  });
  it('kararlar ve kazanım bağı', async () => {
    let v = await yaz({ tur: 'sayi', sayfa: kisi(await servis.kocKarneleri(h), kerem).id, dersler: { Matematik: [4, 1], Türkçe: [3, 1] }, boyle: true });
    expect(kisi(v, kerem)).toMatchObject({ boyle: true, cozuldu: true });
    const anahtar = kazanimAnahtari('Örnek Kurum', { ders: 'Matematik', cumle: BELIRSIZ });
    v = await yaz({ tur: 'kazanim', anahtar, konu: 'Grafik Okuma' });
    expect(v.baglar).toEqual({ [anahtar]: 'Grafik Okuma' });
    v = await yaz({ tur: 'kaydet' });
    expect(v.dosya!.kayitlar.map((k) => k.sayfalar.length)).toEqual([2]);
  });
  it('öğrenci görür, konuları kazanımdan gelir, itiraz eder', async () => {
    h = await gir('elif');
    expect((await servis.bugunuGetir(h)).deneme).toBe('geldi');
    const { sinavlar, okuma } = await servis.denemeleriOku(h);
    expect(okuma).toBeUndefined();
    expect(sinavlar).toMatchObject([{ ad: 'Örnek 7', koctan: true, gelen: true, dersler: { Matematik: [3, 2], Türkçe: [3, 1] } }]);
    expect(sinavlar[0].isaret).toEqual(expect.arrayContaining(['Denklem Kurma', 'Grafik Okuma']));
    await servis.denemeYaz(h, { tur: 'itiraz', id: sinavlar[0].id, an: '', neden: 'sayi', ders: 'Matematik' });
    h = await gir('deniz');
    const v = await servis.kocKarneleri(h);
    const n = v.notlar.find((x) => x.itiraz)!;
    expect(n).toMatchObject({ ogrenci: elif, metin: 'Bir sayı yanlış, dedi: Matematik' });
    const y = await yaz({ tur: 'itiraz', ogrenci: elif, sinav: n.itiraz!.sinav.id, karar: 'duzelt', dersler: { Matematik: [2, 2] } });
    expect(y.notlar.some((x) => x.itiraz)).toBe(false);
    h = await gir('elif');
    expect((await servis.denemeleriOku(h)).sinavlar[0]).toMatchObject({ dersler: { Matematik: [2, 2] }, itiraz: undefined });
  });
  it('son kaydı geri alır, öğrenciden kalkar', async () => {
    h = await gir('deniz');
    const v = await yaz({ tur: 'sonKaydiGeri' });
    expect(v.dosya).toMatchObject({ kayitlar: [] });
    h = await gir('kerem');
    expect((await servis.denemeleriOku(h)).sinavlar).toEqual([]);
  });
  it('başka koç hiçbirini görmez', async () => {
    h = await gir('mine');
    expect((await servis.kocKarneleri(h)).dosya).toBeUndefined();
  });
});

describe('öğrencinin kendi karnesi', () => {
  const id = crypto.randomUUID();
  it('tanınmayan ve başkasının karnesi kaydedilmez', async () => {
    h = await gir('kerem');
    expect((await servis.karneYukle(h, dosya('Okul gezisi'))).okuma).toEqual({ durum: 'karneDegil' });
    expect((await servis.karneYukle(h, dosya(karne('ALP KURT', '8/A', '20 15 3 2 14,00')))).okuma).toEqual({ durum: 'baskasi' });
    expect((await servis.karneYukle(h, dosya(''))).okuma).toEqual({ durum: 'okunamadi' });
    expect((await servis.karneSil(h)).okuma).toBeUndefined();
  });
  it('sınıfın dosyasından kendi karnesi bulunur, kontrol edip kaydeder', async () => {
    const v = await servis.karneYukle(h, dosya(karne('ALP KURT', '8/A', '20 15 3 2 14,00'), karne('KEREM AKIN', '8', '20 15 ? 2 14,00')));
    expect(v.okuma).toMatchObject({ durum: 'okundu', karne: { dersler: { Matematik: { dogru: 15, yanlis: undefined, bos: 2 } }, kazanimlar: [{ konu: 'Denklem Kurma' }, { konu: 'Grafik Okuma' }] } });
    expect((await servis.bugunuGetir(h)).deneme).toBe('okundu');
    const sinav = { id, yayin: 'Örnek Kurum', ad: 'Örnek 7', tarih: bugun, kapsam: 'tam' as const, dersler: { Matematik: [3, 2], Türkçe: [3, 1] } as Record<string, [number, number]> };
    await expect(servis.denemeYaz(h, { tur: 'kaydet', an: '', karne: true, sinav: { ...sinav, dersler: { ...sinav.dersler, Matematik: [9, 2] } } })).rejects.toThrow(KuralHatasi);
    for (let i = 0; i < 2; i++) await servis.denemeYaz(h, { tur: 'kaydet', an: '', karne: true, sinav });
    const y = await servis.denemeleriOku(h);
    expect(y.okuma).toBeUndefined();
    expect(y.sinavlar).toMatchObject([{ id, koctan: undefined, dersler: { Matematik: [3, 2] }, yukleme: bugun }]);
  });
  it('yayın yazmayan dosya koça bir kez sorulur, farklı ikinci karne seçtirilir', async () => {
    h = await gir('deniz');
    const { ogrenciler } = await servis.kocKarneleri(h);
    let v = await servis.karneleriYukle(h, [dosya(karne('KEREM AKIN', ogrenciler.find((o) => o.id === kerem)!.sinif, '20 14 4 2 12,67').replace(/^Yayın.*$/m, ''))]);
    expect(bilgisiEksik(v.dosya!)).toBeDefined();
    v = await yaz({ tur: 'bilgi', yayin: 'Örnek Kurum', ad: 'Örnek 7', tarih: bugun });
    v = await yaz({ tur: 'kaydet' });
    expect(sayfaDurumu(v, v.dosya!.sayfalar[0])).toBe('iki');
    v = await yaz({ tur: 'yerine', sayfa: v.dosya!.sayfalar[0].id });
    v = await yaz({ tur: 'kaydet' });
    expect(v.dosya!.kayitlar.length).toBe(1);
    expect((await yaz({ tur: 'kapat' })).dosya).toBeUndefined();
    h = await gir('kerem');
    expect((await servis.denemeleriOku(h)).sinavlar).toMatchObject([{ id, dersler: { Matematik: [4, 2] } }]);
  });
});
