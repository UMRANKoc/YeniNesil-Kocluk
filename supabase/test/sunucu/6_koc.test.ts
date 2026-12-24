import { beforeAll, describe, expect, it } from 'vitest';
import { listeyiKur } from '../../../src/koc/mantik';
import { bugunTarihi, gunEkle, haftaninGunu } from '../../../src/ortak/tarih';
import type { KocIsareti, KocSatiri, KocVerisi, TopluVerisi } from '../../../src/servis/tipler';
import { KuralHatasi } from '../../../src/servis/tipler';
import { sunucuServisi as servis } from '../../../src/servis/sunucu';
import { gir, kimlik, sifreVer, tablo } from './yardimci';

let elif = '';
let kerem = '';
let yarim = '';
const bugun = bugunTarihi();
const dun = gunEkle(bugun, -1);

beforeAll(async () => {
  for (const k of ['elif', 'kerem', 'deniz', 'mine', 'sevgi']) await sifreVer(k);
  [elif, kerem] = [await kimlik('elif'), await kimlik('kerem')];
  await tablo('konusma_istegi?id=not.is.null', 'DELETE');
  await tablo('mesaj?id=not.is.null', 'DELETE');
  await tablo('takip?gun=not.is.null', 'DELETE');
  await tablo('randevu?id=not.is.null', 'DELETE');
  await tablo(`gorev?ogrenci_id=eq.${elif}`, 'DELETE');
  // Dünkü yarım test ve önümüzde boş günleri olan gönderilmiş programlar
  const pazartesi = (t: string) => gunEkle(t, -haftaninGunu(t));
  for (const h of new Set([dun, bugun, gunEkle(bugun, 7)].map(pazartesi))) {
    const [p] = await tablo(`haftalik_program?ogrenci_id=eq.${elif}&hafta_basi=eq.${h}`);
    if (!p) await tablo('haftalik_program', 'POST', { ogrenci_id: elif, hafta_basi: h, gonderildi_at: new Date().toISOString() });
    else if (!p.gonderildi_at) await tablo(`haftalik_program?id=eq.${p.id}`, 'PATCH', { gonderildi_at: new Date().toISOString() });
  }
  for (let n = 1; n <= 7; n++) {
    await tablo(`ogrenci_gunu?ogrenci_id=eq.${elif}&gun=eq.${gunEkle(bugun, n)}`, 'DELETE');
    await tablo('ogrenci_gunu', 'POST', { ogrenci_id: elif, gun: gunEkle(bugun, n), secim: 'calisir', ogrenci_secimi: 'calisir', yazan: 'ogrenci' });
  }
  const [p] = await tablo(`haftalik_program?ogrenci_id=eq.${elif}&hafta_basi=eq.${pazartesi(dun)}`);
  const [ders] = await tablo('ders?sinav=eq.LGS&sira=eq.2');
  [{ id: yarim }] = await tablo('gorev', 'POST', { program_id: p.id, ogrenci_id: elif, gun: dun, tur: 'test', ders_id: ders.id, baslik: 'Fiilimsiler testi', soru_sayisi: 12, sure_dk: 24, neden: 'Örnek', ek: { konu: 'Fiilimsiler', is: 'test', ders: 'Türkçe', soru: 12 } });
  await tablo('gorev_isareti', 'POST', { gorev_id: yarim, ogrenci_id: elif, durum: 'yarim', yapilan_soru: 7, neden: 'zaman_yetmedi' });
}, 60_000);

const satiri = (v: KocVerisi, id: string) => v.satirlar.find((s) => s.id === id) as KocSatiri;
const liste = (v: KocVerisi) => listeyiKur(v, v.isaretler, () => false, 'Yarın');

describe('koçun listesi', () => {
  it('yarım işi ilk uygun güne koyar, geri alır', async () => {
    const h = await gir('deniz');
    let v = await servis.kocVerisi(h);
    expect(v).toMatchObject({ tarih: bugun, mesajlarEksik: false, ayar: { enCokOgrenci: 5 } });
    const id = 'is-' + yarim;
    const s = satiri(v, id);
    expect(s).toMatchObject({ ad: 'Elif Naz', sinif: '8/A', neden: 'Fiilimsiler testi yarım: 12 sorunun 7\'si yapıldı. Neden: Zaman yetmedi' });
    if (s.is.tur !== 'plan') throw new Error('plan değil');
    const [koy] = s.is.secenekler;
    // İlk uygun gün: yarın doluysa sonraki.
    expect([1, 2, 3].map((n) => 'koy ' + gunEkle(bugun, n))).toContain(koy.kod);
    const karar: KocIsareti = { is: 'secim', secim: koy.ad, sonuc: koy.sonuc, kod: koy.kod };
    await servis.kocIsaretGonder(h, bugun, id, karar);
    v = await servis.kocVerisi(h);
    expect(liste(v).kapanan.find((x) => x.satir.id === id)?.durum).toMatchObject({ yazi: koy.sonuc, geriAlinir: true });
    // Öğrencinin haftasında kalan 5 soru, sitenin kendi görevi gibi
    const o = await gir('elif');
    const hf = await servis.haftamOku(o);
    const gorev = [...(hf.bu.gorevler ?? []), ...(hf.gelecek.gorevler ?? [])].find((x) => x.id === 'kalan-' + yarim);
    expect(gorev).toMatchObject({ konu: 'Fiilimsiler', soru: 5, kalan: true });
    await gir('deniz');
    await servis.kocIsaretGonder(h, bugun, id, null);
    v = await servis.kocVerisi(h);
    expect(v.isaretler[id]).toBeUndefined();
    expect(liste(v).kapanan).toEqual([]);
    expect(satiri(v, id)).toBeDefined();
    await expect(servis.kocIsaretGonder(h, bugun, id, { ...karar, kod: 'koy ' + dun })).rejects.toThrow(KuralHatasi);
  });

  it('konuşma isteği en üste düşer, görüşünce kapanır', async () => {
    const o = await gir('elif');
    const y = (await servis.mesajlariOku(o)).yazismalar[0].id;
    await servis.mesajYaz(o, { tur: 'konus', yazisma: y, an: Date.now() });
    const h = await gir('deniz');
    let v = await servis.kocVerisi(h);
    const id = 'konus-' + y;
    expect(satiri(v, id)).toMatchObject({ grup: 'once', neden: 'Seninle konuşmak istiyor', is: { tur: 'ara', telefon: expect.stringMatching(/^\+/) } });
    await servis.kocIsaretGonder(h, bugun, id, { is: 'ulasilamadi', saat: '14.10' });
    expect(liste(await servis.kocVerisi(h)).once[0].isler[0].durum.yazi).toContain('Ulaşılamadı, 14.10');
    await servis.kocIsaretGonder(h, bugun, id, { is: 'gorustu' });
    v = await servis.kocVerisi(h);
    expect(liste(v).kapanan.map((x) => x.satir.id)).toEqual([id]);
    expect(satiri(v, id).is).toMatchObject({ telefon: expect.stringMatching(/^\+/) });
    await servis.kocIsaretGonder(h, bugun, id, null);
    expect(liste(await servis.kocVerisi(h)).once).toHaveLength(1);
    await servis.kocIsaretGonder(h, bugun, id, { is: 'gorustu' });
  });

  it('yoklama: okundu, görüşecek, görüştü', async () => {
    const h = await gir('deniz');
    let v = await servis.kocVerisi(h);
    const y = v.yoklamalar[0];
    expect(y).toMatchObject({ ad: expect.any(String), telefon: expect.any(String) });
    await servis.kocIsaretGonder(h, bugun, y.id, { is: 'gorusecek' });
    v = await servis.kocVerisi(h);
    expect(v.isaretler[y.id]).toEqual({ is: 'gorusecek' });
    await servis.kocIsaretGonder(h, bugun, 'gorus-' + y.id, { is: 'haberVerildi', kime: 'Velisi' });
    expect(liste(await servis.kocVerisi(h)).once.some((o) => o.isler[0].durum.yazi.startsWith('Velisi haberdar'))).toBe(true);
    await servis.kocIsaretGonder(h, bugun, 'gorus-' + y.id, { is: 'gorustu' });
    v = await servis.kocVerisi(h);
    expect(v.isaretler['gorus-' + y.id]).toEqual({ is: 'gorustu' });
    expect(liste(v).once).toEqual([]);
    await servis.kocIsaretGonder(h, bugun, 'gorus-' + y.id, null);
    expect((await servis.kocVerisi(h)).isaretler[y.id]).toEqual({ is: 'gorusecek' });
    await servis.kocIsaretGonder(h, bugun, y.id, { is: 'okundu' });
  });

  it('hesabını açan öğrenciyi onaylar', async () => {
    await tablo(`ogrenci?id=eq.${kerem}`, 'PATCH', { koc_onayi_at: null });
    const h = await gir('deniz');
    const id = 'onay-' + kerem;
    expect(satiri(await servis.kocVerisi(h), id)).toMatchObject({ is: { tur: 'onay', yazilanAd: 'Kerem Akın' } });
    await servis.kocIsaretGonder(h, bugun, id, { is: 'onayla' });
    expect((await tablo(`ogrenci?id=eq.${kerem}`))[0].koc_onayi_at).not.toBeNull();
    expect(liste(await servis.kocVerisi(h)).kapanan.find((x) => x.satir.id === id)?.durum.yazi).toBe('Kerem onaylandı, görevleri açıldı');
  });

  it('velinin istediği bağlantıyı hazırlar', async () => {
    await servis.yeniBaglantiIste('sevgi.v26');
    const h = await gir('deniz');
    const s = (await servis.kocVerisi(h)).satirlar.find((x) => x.is.tur === 'baglanti')!;
    expect(s).toMatchObject({ ogrenciId: elif, neden: 'Velisi yeni giriş bağlantısı istedi' });
    if (s.is.tur !== 'baglanti') return;
    globalThis.location ??= { origin: 'https://ornek.invalid' } as Location;
    const adres = new URL(await servis.baglantiHazirla(h, s.is.hesapId, false));
    expect(adres.host).toBe('wa.me');
    const jeton = /davet\/(\w+)$/.exec(adres.searchParams.get('text')!)![1];
    expect(await servis.davetOku(jeton)).toMatchObject({ tur: expect.stringMatching(/yenileme/i) });
    await servis.kocIsaretGonder(h, bugun, s.id, { is: 'secim', secim: 'gonder', sonuc: 'Hazırlandı' });
    await servis.kocIsaretGonder(h, bugun, s.id, null);
    expect((await servis.kocVerisi(h)).satirlar.some((x) => x.is.tur === 'baglanti')).toBe(true);
  });

  it('toplu işler: sorar, sonucu yazar, geri alır, veliye açıklama yazar', async () => {
    const h = await gir('deniz');
    const [{ program_id, ders_id }] = await tablo(`gorev?id=eq.${yarim}`);
    const [{ id }] = await tablo('gorev', 'POST', { program_id, ogrenci_id: elif, gun: dun, tur: 'test', ders_id, baslik: 'Paragraf', soru_sayisi: 10, sure_dk: 20, neden: 'Örnek' });
    const kisi = (v: TopluVerisi) => v.ogrenciler.find((o) => o.id === elif);
    let v = await servis.topluIsler(h);
    expect(kisi(v)?.isler).toMatchObject([{ id, gun: dun, ders: 'Türkçe', konu: 'Paragraf', soru: 10, eksik: 'isaret' }]);
    expect((await servis.kocVerisi(h)).toplu).toContainEqual({ n: v.ogrenciler.flatMap((o) => o.isler).filter((g) => g.eksik === 'isaret').length, ad: 'işaretsiz görev' });
    v = await servis.topluYaz(h, { tur: 'sor', mesajlar: [{ id: crypto.randomUUID(), ogrenciId: elif, yazi: 'Paragraf testini yazar mısın?' }] });
    expect(kisi(v)?.soruldu).toBe(bugun);
    v = await servis.topluYaz(h, { tur: 'isaret', id, durum: 'yapildi' });
    expect(kisi(v)?.isler).toMatchObject([{ id, eksik: 'sonuc' }]);
    v = await servis.topluYaz(h, { tur: 'isaret', id, durum: 'yapildi', yanlis: 2, bos: 1 });
    expect(kisi(v)).toBeUndefined();
    await expect(servis.topluYaz(h, { tur: 'isaret', id, durum: 'yapilmadi' })).rejects.toThrow('kendisi yazdı');
    v = await servis.topluYaz(h, { tur: 'geriAl', id, eksik: 'sonuc' });
    expect(kisi(v)?.isler).toMatchObject([{ eksik: 'sonuc' }]);

    const e = await gir('elif');
    expect((await servis.mesajlariOku(e)).yazismalar.flatMap((y) => y.mesajlar).at(-1)?.yazi).toBe('Paragraf testini yazar mısın?');
    await expect(servis.topluIsler(e)).rejects.toThrow();

    const d = await gir('deniz');
    await tablo(`koc_aciklamasi?ogrenci_id=eq.${elif}`, 'DELETE');
    await tablo('koc_aciklamasi', 'POST', { ogrenci_id: elif, koc_id: await kimlik('deniz'), govde: 'Eski', yazildi_at: gunEkle(bugun, -25) + 'T09:00:00Z' });
    const bekler = (x: TopluVerisi) => x.aciklamalar.find((y) => y.ogrenciId === elif);
    expect(bekler(await servis.topluIsler(d))?.enGec).toBe(gunEkle(bugun, 3));
    const a = crypto.randomUUID();
    expect(bekler(await servis.topluYaz(d, { tur: 'aciklama', id: a, ogrenciId: elif, yazi: 'Paragraf tekrarı sürüyor.' }))).toBeUndefined();
    expect(bekler(await servis.topluYaz(d, { tur: 'aciklamaSil', id: a }))).toBeDefined();
    await tablo(`gorev?id=eq.${id}`, 'DELETE');
  });
  it('listeyi yalnız koç okur, başka koçta bu öğrenciler yoktur', async () => {
    const v = await servis.kocVerisi(await gir('mine'));
    expect(v.satirlar.some((s) => [elif, kerem].includes(s.ogrenciId))).toBe(false);
    await expect(servis.kocVerisi(await gir('elif'))).rejects.toThrow(KuralHatasi);
  });
});
