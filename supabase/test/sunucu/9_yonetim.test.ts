import { beforeAll, describe, expect, it } from 'vitest';
import { bul } from '../../../src/yonetim/mantik';
import type { PaketAlani, YonetimIsi, YonetimSonucu, YonetimVerisi } from '../../../src/yonetim/tipler';
import { sunucuServisi as servis } from '../../../src/servis/sunucu';
import { anahtarlar, cik, gir, kimlik, SIFRE, sifreVer, tablo, uygulamaKodu } from './yardimci';

const PAKET: PaketAlani = { ad: 'Deneme Paketi', fiyat: 5000, ay: 2, gorusme: 8, icerik: 'Haftalık program\nDeneme takibi', iade: 'Örnek koşul', gor: 'baglanti' };
const bekle = (ms: number) => new Promise((r) => setTimeout(r, ms));
let ben: Awaited<ReturnType<typeof gir>>;
let v: YonetimVerisi;

/** Kod sorulursa yazar. */
async function yap(is: YonetimIsi): Promise<YonetimSonucu> {
  let y = await servis.yonetimIsi(ben, is);
  if (y.hal === 'kod') {
    // Her iş yeni bir saniyede girilmiş kod ister.
    await bekle(1100);
    y = await servis.yonetimIsi(ben, is, uygulamaKodu(anahtarlar.yonetici));
  }
  if (y.hal !== 'tamam') throw new Error(`${is.tur}: ${y.hal} ${'neden' in y ? y.neden : ''}`);
  v = y.veri;
  return y.sonuc;
}
const paketi = () => v.paketler.find((k) => k.ad === PAKET.ad)!;
const davet = (link?: string) => link!.replace('davet/', '');

beforeAll(async () => {
  for (const k of ['yonetici', 'deniz', 'kerem']) await sifreVer(k);
  ben = await gir('yonetici');
  v = await servis.yonetimVerisi(ben);
}, 60_000);

describe('yönetim paneli', () => {
  it('yalnız yöneticiye açılır', async () => {
    expect(bul(v, await kimlik('elif'))).toMatchObject({ tur: 'ogrenci', kul: 'elif.n27', kocu: await kimlik('deniz') });
    await expect(servis.yonetimVerisi(await gir('deniz'))).rejects.toThrow();
    ben = await gir('yonetici');
  });

  it('fiyat değişikliği kod ister, 10 dakika yeniden sormaz', async () => {
    // Girişte yazılan kod da sayılır; burada yalnız yanlış kodun reddi ve yayın denenir.
    expect(await servis.yonetimIsi(ben, { tur: 'paketYayinla', id: '', alan: PAKET }, '000000')).toMatchObject({ hal: 'kod', uymadi: true });
    expect(await servis.yonetimIsi(ben, { tur: 'paketYayinla', id: '', alan: { ...PAKET, iade: '' } })).toMatchObject({ hal: 'red' });
    await yap({ tur: 'paketYayinla', id: '', alan: PAKET });
    expect(paketi()).toMatchObject({ fiyat: 5000, yayin: true, gor: 'baglanti', link: expect.any(String) });
  });

  it('tatil ve sorumlu girilir, koç sorumluyu bilir', async () => {
    const gun = `${Number(v.tarih.slice(0, 4)) + 1}-02-03`;
    await yap({ tur: 'tatilEkle', gun, ad: 'Örnek tatil' });
    expect(v.tatilListesi).toContainEqual({ gun, ad: 'Örnek tatil' });
    await yap({ tur: 'tatilSil', gun });
    expect(v.tatiller).not.toContain(gun);
    await yap({ tur: 'sorumluSec', id: v.ben });
    expect(v.sorumlu).toBe(v.ben);
    expect((await servis.kocVerisi(await gir('deniz'))).sorumlu).toBe(bul(v, v.ben)!.ad);
    ben = await gir('yonetici');
  });

  it('ziyaretçi fiyatı yalnız bağlantıyla görür, bilgi ister ve bilgisini siler', async () => {
    const link = paketi().link!;
    cik();
    const acik = await servis.paketleriGor();
    expect(acik.paketler.find((k) => k.ad === PAKET.ad)).toEqual(expect.objectContaining({ fiyat: undefined, icerik: ['Haftalık program', 'Deneme takibi'] }));
    expect(JSON.stringify(acik)).not.toContain(link);
    expect((await servis.paketleriGor(link)).paketler).toEqual([expect.objectContaining({ ad: PAKET.ad, fiyat: expect.objectContaining({ tutar: 5000 }) })]);
    const kod = await servis.bilgiIste({ ad: 'Hakan', iletisim: '0500 000 00 11', kim: 'Veli', sinif: '8', tanitim: false });
    const kod2 = await servis.bilgiIste({ ad: 'Nur', iletisim: 'nur@ornek.com', kim: 'Veli', sinif: '7', tanitim: true });
    await servis.bilgiSil(kod2);
    ben = await gir('yonetici');
    v = await servis.yonetimVerisi(ben);
    expect(v.istekler).toEqual([expect.objectContaining({ ad: 'Hakan', tel: '05000000011', sinif: '8. sınıf', durum: 'Yeni' })]);
    expect(JSON.stringify(v)).not.toContain(kod);
    await yap({ tur: 'teklif', id: v.istekler[0].id, paket: paketi().id });
    // Söz verildikten sonra zam gelse de kayıt sözdeki fiyattan açılır.
    await yap({ tur: 'paketYayinla', id: paketi().id, alan: { ...PAKET, fiyat: 6000 } });
  });

  let ogrenci = '';
  it('öğrenci ve velisinin hesabı açılır; veli kodla girer, sonra öğrenci', async () => {
    const s = await yap({ tur: 'hesapAc', hesap: { tur: 'ogrenci', ad: 'Can Örnek', sinif: '8', kocu: await kimlik('deniz'), paket: paketi().id, veliAd: 'Hakan Örnek', veliTel: '05000000011', istek: v.istekler[0].id } });
    expect(s).toMatchObject({ kul: 'can.o27', veliLink: expect.stringContaining('davet/'), veliKod: expect.stringMatching(/^\d{6}$/), link: undefined });
    ogrenci = s.id!;
    expect(bul(v, ogrenci)).toMatchObject({ ad: 'Can Örnek', sinif: '8. sınıf', davet: true, kayit: { ucret: 5000 } });
    expect(v.istekler[0].durum).toBe('Kapandı');
    // Veli onayı olmadan öğrencinin bağlantısı çıkmaz.
    expect(await servis.yonetimIsi(ben, { tur: 'baglanti', id: ogrenci })).toMatchObject({ hal: 'red', neden: expect.stringContaining('veli onayı') });

    cik();
    expect(await servis.davetDogrula(davet(s.veliLink), s.veliKod!)).toMatchObject({ tur: 'tamam', ogrenciAdi: 'Can' });
    await servis.veliOnayla(davet(s.veliLink), true);
    const veli = (await servis.sifreBelirle(davet(s.veliLink), SIFRE))!;
    expect(veli).toMatchObject({ rol: 'veli' });
    const izin = { ad: 'Can', hesap: true, yoklama: true, yoklamaHazir: true };
    expect(await servis.veliIzinleri(veli)).toMatchObject([izin]);
    expect(await servis.veliIzniYaz(veli, ogrenci, 'yoklama', false)).toMatchObject([{ ...izin, yoklama: false }]);

    ben = await gir('yonetici');
    const { link } = await yap({ tur: 'baglanti', id: ogrenci });
    expect(bul(v, ogrenci)!.girisKodu).toBe('bekliyor');
    const { kod } = await yap({ tur: 'ogrenciKodu', id: ogrenci, nasil: 'yuz' });
    cik();
    expect(await servis.davetDogrula(davet(link), kod!)).toMatchObject({ tur: 'tamam', kullaniciAdi: 'can.o27' });
    const can = (await servis.sifreBelirle(davet(link), SIFRE))!;
    expect(can).toMatchObject({ rol: 'ogrenci' });
    // Onayını geri alan velinin çocuğu giremez, veli yeniden onaylayınca kurum açar.
    cik();
    const g = await servis.girisYap(veli.kullaniciAdi, SIFRE);
    if (g.tur !== 'tamam') throw new Error('veli giremedi');
    expect(await servis.veliIzniYaz(g.hesap, ogrenci, 'hesap', false)).toMatchObject([{ hesap: false, kapali: true }]);
    cik();
    expect(await servis.girisYap(can.kullaniciAdi, SIFRE)).toMatchObject({ tur: 'uymadi' });
    ben = await gir('yonetici');
    v = await servis.yonetimVerisi(ben);
    expect(bul(v, ogrenci)).toMatchObject({ kapali: v.tarih, neden: 'Veli onayını geri aldı' });
    expect(await servis.yonetimIsi(ben, { tur: 'yenidenAc', id: ogrenci })).toMatchObject({ hal: 'red', neden: expect.stringContaining('Veli onayı') });
    const g2 = await servis.girisYap(veli.kullaniciAdi, SIFRE);
    if (g2.tur !== 'tamam') throw new Error('veli giremedi');
    await servis.veliIzniYaz(g2.hesap, ogrenci, 'hesap', true);
    ben = await gir('yonetici');
    await yap({ tur: 'yenidenAc', id: ogrenci });
    expect(bul(v, ogrenci)!.kapali).toBeUndefined();
  });

  it('yeni koç kendi doğrulamasını kurar, girişi yenilenince yeniden kurar', async () => {
    ben = await gir('yonetici');
    const s = await yap({ tur: 'hesapAc', hesap: { tur: 'koc', ad: 'Ece Hoca', brans: 'Fen', tel: '05000000012' } });
    cik();
    // Koçun bağlantısında kullanıcı adı sorulur.
    expect(await servis.davetDogrula(davet(s.link), s.kul!)).toMatchObject({ tur: 'tamam' });
    await servis.sifreBelirle(davet(s.link), SIFRE);
    const g = await servis.girisYap(s.kul!, SIFRE);
    if (g.tur !== 'kod' || !g.kur) throw new Error('ikinci adım kurulmadı');
    expect(await servis.kodDogrula(g.islem, uygulamaKodu(g.kur.anahtar))).toMatchObject({ tur: 'tamam' });
    ben = await gir('yonetici');
    await yap({ tur: 'girisYenile', id: s.id! });
    cik();
    // Eski uygulama silindi: kurulum yeniden istenir.
    expect(await servis.girisYap(s.kul!, SIFRE)).toMatchObject({ tur: 'kod', kur: expect.anything() });
    // Koçu olmayan işte erişimi kesilir.
    ben = await gir('yonetici');
    await yap({ tur: 'kes', id: s.id! });
    expect(bul(v, s.id)!.kapali).toBe(v.tarih);
    expect(await servis.girisYap(s.kul!, SIFRE)).toMatchObject({ tur: 'uymadi' });
  });

  it('kapatma geri alınır, kalıcı silme her şeyi siler', async () => {
    ben = await gir('yonetici');
    await yap({ tur: 'kapat', id: ogrenci, neden: 'Yanlış açıldı' });
    expect(bul(v, ogrenci)!.kapali).toBe(v.tarih);
    await yap({ tur: 'geriAl' });
    expect(bul(v, ogrenci)!.kapali).toBeUndefined();
    expect(await servis.yonetimIsi(ben, { tur: 'veriSil', id: ogrenci, kim: 'veli', dogrulandi: true, haber: true, ad: 'Can' })).toMatchObject({ hal: 'red' });
    await yap({ tur: 'veriSil', id: ogrenci, kim: 'veli', dogrulandi: true, haber: true, ad: 'can örnek' });
    expect(bul(v, ogrenci)).toBeUndefined();
    expect(await tablo(`hesap?id=eq.${ogrenci}`)).toEqual([]);
    expect(await tablo('giris_bilgisi?kullanici_adi=eq.can.o27')).toEqual([]);
    expect(v.hesaplar.some((h) => h.ad === 'Hakan Örnek')).toBe(false);
    expect(v.kayit[0]).toMatchObject({ tur: 'Hesap', yazi: 'veli isteğiyle kalıcı silindi', hesap: ogrenci });
  });

  it('branş öğretmeni bağlantıyla onaylar, öğrenci bilgisi görmez', async () => {
    const [ders] = await tablo('ders?ad=eq.Matematik&sinav=eq.LGS');
    const [u] = await tablo('konu', 'POST', { ders_id: ders.id, program: 'maarif', sinif: '7', ad: 'Örnek ünite' });
    for (const [i, ad] of ['Alt 1', 'Alt 2'].entries()) await tablo('konu', 'POST', { ders_id: ders.id, ust_id: u.id, program: 'maarif', sinif: '7', ad, sira: i });
    await yap({ tur: 'uniteGonder', id: u.id, kim: 'Örnek Öğretmen' });
    const { link } = v.uniteler.find((x) => x.id === u.id)!.gonder!;
    cik();
    const s = (await servis.onaySayfasi(link))!;
    expect(s).toMatchObject({ kim: 'Örnek Öğretmen', unite: { ad: 'Örnek ünite', konular: [{ ad: 'Alt 1' }, { ad: 'Alt 2' }] } });
    expect(s.unite).not.toHaveProperty('plan');
    expect(await servis.onayGonder(link, { konular: [{ fark: 'Yeni' }, { ayri: 'Kaynak eksik' }] })).toBe(true);
    expect(await servis.onaySayfasi(link)).toBeNull();
    ben = await gir('yonetici');
    v = await servis.yonetimVerisi(ben);
    expect(v.uniteler.find((x) => x.id === u.id)).toMatchObject({ onay: { kim: 'Örnek Öğretmen' }, konular: [{ ad: 'Alt 1', fark: 'Yeni' }, { ad: 'Alt 2', ayri: 'Kaynak eksik' }] });
  });

  it('sınav kuralı değişince eski denemeler kaybolmaz', async () => {
    const k = v.kurallar.find((x) => x.ad === 'LGS 2027')!;
    const s = k.surumler.at(-1)!;
    const once = (await servis.denemeleriOku(await gir('kerem'))).sinavlar.map((x) => [x.id, x.dersler]);
    expect(once.length).toBeGreaterThan(0);
    ben = await gir('yonetici');
    await yap({ tur: 'kuralKesinlestir', id: k.id, kaynak: 'Örnek kılavuz', sayilar: { oran: s.oran, sure: [], soru: s.dersler.map((d) => d.soru + 5), katsayi: s.dersler.map((d) => d.katsayi) } });
    const yeni = (await servis.denemeleriOku(await gir('kerem'))).sinavlar;
    expect(yeni.map((x) => x.id)).toEqual(once.map(([id]) => id));
    ben = await gir('yonetici');
    await yap({ tur: 'geriAl' });
  });
});
