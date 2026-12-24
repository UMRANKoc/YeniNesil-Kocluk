import { beforeAll, describe, expect, it, vi } from 'vitest';
import { bugunTarihi } from '../../../src/ortak/tarih';
import { KuralHatasi, type Hesap } from '../../../src/servis/tipler';
import { sunucuServisi as servis } from '../../../src/servis/sunucu';
import { gir, kimlik, sifreVer, tablo } from './yardimci';

vi.mock('../../../src/sinav/pdf', () => ({ pdfYazisi: async (f: File) => (await f.text()).split('\f') }));

const bugun = bugunTarihi();
const karne = (ad: string, ...satir: string[]) => new File([['Yayın: Örnek Yayın', 'Deneme: Örnek 1', `Tarih: ${bugun.split('-').reverse().join('.')}`, `Ad Soyad: ${ad}`, 'Ders Soru Doğru Yanlış Boş Net', ...satir].join('\n')], 'karne.pdf');
const an = () => new Date().toISOString();
let irmak = '';
let adi = '';
let h: Hesap;

beforeAll(async () => {
  for (const k of ['irmak', 'elif', 'mine']) await sifreVer(k);
  irmak = await kimlik('irmak');
  const [kisi] = await tablo(`hesap?id=eq.${irmak}`);
  adi = `${kisi.ad} ${kisi.soyad}`;
  await tablo(`ogrenci?id=eq.${irmak}`, 'PATCH', { alan: null });
  await tablo(`deneme?ogrenci_id=eq.${irmak}`, 'DELETE');
  const ders = async (ad: string, sira: number) => (await tablo('ders', 'POST', { sinav: 'YKS', ad, sira }))[0].id;
  const [mat] = await tablo('ders?sinav=eq.YKS&ad=eq.Matematik');
  const [turkce, fizik, edebiyat] = [await ders('Türkçe', 2), await ders('Fizik', 3), await ders('Edebiyat', 4)];
  const [tyt] = await tablo('sinav_sablonu?ad=eq.TYT 2027');
  await tablo('sinav_sablonu_ders', 'POST', { sablon_id: tyt.id, ders_id: turkce, soru_sayisi: 40, bolum: 'sozel' });
  const [ayt] = await tablo('sinav_sablonu', 'POST', { ad: 'AYT 2027', sinav: 'YKS', yil: 2027, yanlis_goturen: 4, yayinda: true });
  await tablo('sinav_sablonu_ders', 'POST', [
    { sablon_id: ayt.id, ders_id: mat.id, soru_sayisi: 40, bolum: 'sayisal', alanlar: ['sayisal', 'esit_agirlik'] },
    { sablon_id: ayt.id, ders_id: fizik, soru_sayisi: 14, bolum: 'sayisal', alanlar: ['sayisal'] },
    { sablon_id: ayt.id, ders_id: edebiyat, soru_sayisi: 24, bolum: 'sozel', alanlar: ['esit_agirlik', 'sozel'] },
  ]);
}, 60_000);

describe('AYT', () => {
  const AYT = ['Matematik 40 30 8 2 28,00', 'Fizik 14 10 4 0 9,00', 'Edebiyat 24 0 0 24 0,00'];
  it('önce alan seçilir, dersler ona göre gelir', async () => {
    h = await gir('irmak');
    expect((await servis.denemeleriOku(h)).tur).toBe('TYT');
    expect(await servis.denemeleriOku(h, 'AYT')).toMatchObject({ tur: 'AYT', alan: undefined, sinavlar: [] });
    const v = await servis.alanSec(h, 'sayisal');
    expect([v.alan, ...v.dersler.map((d) => d.ad)]).toEqual(['sayisal', 'Matematik', 'Fizik']);
  });
  it('iki sınav karışmaz', async () => {
    const yaz = (tur: 'TYT' | 'AYT', ad: string, dersler: Record<string, [number, number]>) =>
      servis.denemeYaz(h, { tur: 'kaydet', an: an(), sinav: { id: crypto.randomUUID(), yayin: 'Örnek Yayın', ad, tarih: bugun, kapsam: 'tam', dersler } }, tur);
    expect((await yaz('TYT', 'TYT 1', { Matematik: [4, 0], 'Türkçe': [4, 0] })).sinavlar.map((x) => x.ad)).toEqual(['TYT 1']);
    expect((await yaz('AYT', 'AYT 1', { Matematik: [8, 2], Fizik: [4, 0] })).sinavlar.map((x) => x.ad)).toEqual(['AYT 1']);
    await expect(servis.alanSec(h, 'sozel')).rejects.toThrow('alan değişmez');
  });
  it('karne doğru bölüme gider, öbür bölüm haber verir', async () => {
    await expect(servis.karneYukle(h, karne(adi, ...AYT), 'TYT')).rejects.toThrow(new KuralHatasi('Bu bir AYT karnesi gibi duruyor. AYT bölümünden yükle.'));
    const v = await servis.karneYukle(h, karne(adi, ...AYT), 'AYT');
    expect(v.okuma).toMatchObject({ durum: 'okundu', karne: { dersler: { Matematik: { yanlis: 8, bos: 2 }, Fizik: { yanlis: 4, bos: 0 } } } });
    expect(v.otekiKarne).toBeUndefined();
    expect(await servis.denemeleriOku(h, 'TYT')).toMatchObject({ otekiKarne: true, okuma: undefined });
    expect((await servis.karneSil(h, 'AYT')).okuma).toBeUndefined();
  });
  it('velinin ekranında iki sınav ayrı durur', async () => {
    const v = await servis.veliOku(h);
    expect(v.sinav.dersler.map((d) => d.ad)).toEqual(['Matematik', 'Türkçe']);
    expect(v.ayt?.dersler.map((d) => d.ad)).toEqual(['Matematik', 'Fizik']);
    expect(v.bekleyen?.tur).toBe('AYT');
    expect((await servis.denemePaylas(h, v.bekleyen!.sinav.id)).ayt?.sinavlar).toHaveLength(1);
  });
  it('koç AYT dosyasını toplu yükleyemez, LGS öğrencisinde bölüm yoktur', async () => {
    await expect(servis.karneleriYukle(await gir('mine'), [karne(adi, ...AYT)])).rejects.toThrow('öğrenci kendisi yükler');
    expect((await servis.denemeleriOku(await gir('elif'))).tur).toBeUndefined();
  });
});
