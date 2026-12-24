import { beforeAll, describe, expect, it } from 'vitest';
import { bugunTarihi, gunEkle, haftaninGunu } from '../../../src/ortak/tarih';
import { KuralHatasi, type Hesap, type Sinav } from '../../../src/servis/tipler';
import { sunucuServisi as servis } from '../../../src/servis/sunucu';
import { gir, kimlik, sifreVer, tablo } from './yardimci';

const bugun = bugunTarihi();
const buHafta = gunEkle(bugun, -haftaninGunu(bugun));
const an = () => new Date().toISOString();
const id = crypto.randomUUID();
let elif = '';
let konular: Record<string, string> = {};

beforeAll(async () => {
  for (const k of ['elif', 'kerem', 'deniz', 'sevgi', 'nur']) await sifreVer(k);
  elif = await kimlik('elif');
  const [ders] = await tablo('ders?ad=eq.Matematik&sinav=eq.LGS');
  const l = await tablo('konu', 'POST', ['Üslü İfadeler', 'Kareköklü İfadeler', 'Veri Analizi'].map((ad, sira) => ({ ders_id: ders.id, program: '2018', sinif: '8', ad, sira: sira + 1, onaylayan: 'Örnek Öğretmen', onay_at: an() })));
  konular = Object.fromEntries(l.map((x: { ad: string; id: string }) => [x.ad, x.id]));
  await tablo('konu_takvimi', 'POST', { ogrenci_id: elif, hafta_basi: gunEkle(buHafta, -7), konu_id: konular['Üslü İfadeler'] });
  // Bu ve geçen hafta: üç günde birer uydurma görev, geçen haftadan biri yapılmış, biri yapılmamış.
  await tablo(`haftalik_program?ogrenci_id=eq.${elif}`, 'DELETE');
  for (const h of [gunEkle(buHafta, -7), buHafta]) {
    const [p] = await tablo('haftalik_program', 'POST', { ogrenci_id: elif, hafta_basi: h, aciklama: 'Uydurma açıklama' });
    const g = await tablo('gorev', 'POST', [0, 1, 2].map((i) => ({ program_id: p.id, ogrenci_id: elif, gun: gunEkle(h, i), tur: 'test', ders_id: ders.id, konu_id: konular['Üslü İfadeler'], baslik: 'Örnek', soru_sayisi: 12, sure_dk: 25, neden: 'Örnek' })));
    if (h !== buHafta) await tablo('gorev_isareti', 'POST', [{ gorev_id: g[0].id, ogrenci_id: elif, durum: 'yapildi', dogru: 10, yanlis: 1, bos: 1 }, { gorev_id: g[1].id, ogrenci_id: elif, durum: 'mazeretli', dogru: null, yanlis: null, bos: null }]);
    await tablo(`haftalik_program?id=eq.${p.id}`, 'PATCH', { gonderildi_at: `${gunEkle(h, -1)}T12:00:00+03:00`, aciklama_at: `${gunEkle(h, -1)}T12:00:00+03:00` });
  }
});

describe('öğrencinin denemeleri', () => {
  let h: Hesap;
  const bul = async (x = id) => (await servis.denemeleriOku(h)).sinavlar.find((s) => s.id === x) as Sinav;
  const kaydet = (dersler: Sinav['dersler'], ek: Partial<Sinav> = {}) => servis.denemeYaz(h, { tur: 'kaydet', an: an(), sinav: { id, yayin: 'Örnek Yayın', ad: 'Örnek 1', tarih: bugun, kapsam: 'tam', dersler, ...ek } });

  it('sınavın dersleri, konuları ve işlenenler gelir', async () => {
    h = await gir('elif');
    const v = await servis.denemeleriOku(h);
    expect(v).toMatchObject({ goturme: 3, esik: 6, veliBekleme: 24, tarih: bugun });
    expect(v.dersler.map((d) => [d.ad, d.soru])).toEqual([['Matematik', 20], ['Türkçe', 20]]);
    expect(v.dersler[0].konular).toEqual(['Onaylı konu', 'Üslü İfadeler', 'Kareköklü İfadeler', 'Veri Analizi']);
    expect(v.biten).toContain('Üslü İfadeler');
    expect(v.biten).not.toContain('Veri Analizi');
    expect(v.sinavlar.map((x) => x.ad)).toEqual(['Eski deneme', 'Yeni deneme']);
    expect(v.sinavlar[0]).toMatchObject({ paylasildi: true, izler: [{ metin: expect.stringContaining('Matematik 12,00 idi, 13,00 oldu.') }] });
  });

  it('girer, iki kez gelse de tek kayıt olur', async () => {
    await kaydet({ Matematik: [3, 2], 'Türkçe': [6, 0] });
    const v = await kaydet({ Matematik: [3, 2], 'Türkçe': [6, 0] });
    expect(v.sinavlar.filter((x) => x.ad === 'Örnek 1')).toHaveLength(1);
    expect(await bul()).toMatchObject({ dersler: { Matematik: [3, 2], 'Türkçe': [6, 0] }, isaret: [], secili: undefined, paylasildi: undefined, izler: undefined });
    await expect(kaydet({ Matematik: [15, 9] })).rejects.toThrow(new KuralHatasi('Bu derste 20 soru var'));
  });

  it('konularını seçer', async () => {
    await servis.denemeYaz(h, { tur: 'konular', id, isaret: ['Üslü İfadeler', 'Veri Analizi'], bilinmeyen: ['Türkçe'], oneri: ['Üslü İfadeler'], secili: ['Üslü İfadeler', 'Kareköklü İfadeler'] });
    const x = await bul();
    expect([[...x.isaret].sort(), x.bilinmeyen, x.oneri, [...x.secili!].sort()]).toEqual([['Veri Analizi', 'Üslü İfadeler'], ['Türkçe'], ['Üslü İfadeler'], ['Kareköklü İfadeler', 'Üslü İfadeler']]);
    expect((await servis.denemeYaz(h, { tur: 'islendi', konu: 'Veri Analizi' })).biten).toContain('Veri Analizi');
    await servis.denemeYaz(h, { tur: 'islendi', konu: 'Veri Analizi' });
  });

  it('veliye açılacak denemeyi önizler ve hemen paylaşır', async () => {
    const once = await servis.veliOku(h);
    expect(once.bekleyen?.sinav.id).toBe(id);
    expect(once.sinav.sinavlar.map((x) => x.id)).not.toContain(id);
    const sonra = await servis.denemePaylas(h, id);
    expect(sonra.sinav.sinavlar.map((x) => x.id)).toContain(id);
    expect(sonra.konular?.adlar.sort()).toEqual(['Kareköklü İfadeler', 'Üslü İfadeler']);
  });

  it('açılmış denemede düzeltme iz bırakır, silinen geri gelir', async () => {
    await kaydet({ Matematik: [6, 2] });
    expect((await bul()).izler).toEqual([{ tarih: bugun, metin: 'Matematik 14,00 idi, 10,00 oldu. Türkçe 12,00 idi, çözülmedi oldu.' }]);
    await servis.denemeYaz(h, { tur: 'sil', id, an: an() });
    expect((await bul()).silindi).toBe(bugun);
    await servis.denemeYaz(h, { tur: 'geriAl', id, an: an() });
    expect((await bul()).silindi).toBeUndefined();
  });

  it('başkasının denemesine dokunamaz', async () => {
    h = await gir('kerem');
    await expect(kaydet({ Matematik: [1, 1] })).rejects.toThrow(KuralHatasi);
    await expect(servis.denemeYaz(h, { tur: 'sil', id, an: an() })).rejects.toThrow(KuralHatasi);
    expect(await bul()).toBeUndefined();
  });
});

describe('velinin özeti', () => {
  it('yalnız kendi çocuğunu, sayıları ve günsüz planı görür', async () => {
    const h = await gir('sevgi');
    const v = await servis.veliOku(h);
    expect(v).toMatchObject({ cocuk: { id: elif, ad: 'Elif Naz', sinif: '8/A' }, koc: 'Deniz Hoca', bekleyen: undefined, kamplar: [{ ad: 'Örnek kamp' }] });
    expect(v.suren).toEqual({ hafta: buHafta, neden: 'Uydurma açıklama', gecGun: undefined, plan: [{ ders: 'Matematik', isler: Array(3).fill('Üslü İfadeler, 12 soru') }] });
    expect(v.gelecek).toEqual({ hafta: gunEkle(buHafta, 7), plan: undefined });
    // Pazartesi 18.00'den önce geçen haftanın özeti daha açılmamıştır.
    if (haftaninGunu(bugun) > 0) expect(v.biten).toMatchObject({ hafta: gunEkle(buHafta, -7), sonlar: { yapildi: 1, mazeret: 1, karar: 1, yarim: 0 } });
    expect(v.aciklama?.tarih).toBe(bugun);
    const x = v.sinav.sinavlar.find((y) => y.id === id)!;
    expect(x.izler).toHaveLength(1);
    expect(JSON.stringify(v)).not.toMatch(/Veri Analizi|Yeni deneme|Örnek 1/);
    expect(v.sinav.sinavlar).toHaveLength(2);
  });

  it('başka çocuğun numarasını yazınca kendi çocuğu gelir', async () => {
    const h = await gir('nur');
    const v = await servis.veliOku(h, elif);
    expect(v.cocuk.ad).toBe('Kerem');
    expect(v.sinav.sinavlar.map((x) => x.id)).not.toContain(id);
  });
});
