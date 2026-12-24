import { beforeAll, describe, expect, it, vi } from 'vitest';
import { jetonBekle, oturumBitince, type BitisNedeni } from '../../../src/ortak/jeton';
import { sunucuServisi as servis } from '../../../src/servis/sunucu';
import { al, vt } from '../../../src/servis/sunucu/baglanti';
import { adi, anahtarlar, cik, gir, jeton, kimlik, SIFRE, sifreVer, tablo, uygulamaKodu } from './yardimci';

const YENI = 'yeşil fincan sessiz tren';
const davetUret = async (kim: string, k: string) => {
  await gir(kim);
  const [d] = await al<{ jeton: string }[]>(vt.rpc('davet_uret', { p_hesap: await kimlik(k) }));
  return d.jeton;
};

beforeAll(async () => {
  for (const k of ['elif', 'kerem', 'toprak', 'sevgi', 'nur', 'hakan', 'deniz', 'mine', 'yonetici']) await sifreVer(k);
});

describe('giriş', () => {
  it('öğrenci girer ve yalnız kendini görür', async () => {
    expect(await gir('elif')).toMatchObject({ kullaniciAdi: 'elif.n27', rol: 'ogrenci' });
    expect(await al(vt.from('ogrenci').select('id'))).toEqual([{ id: await kimlik('elif') }]);
  });
  it('kullanıcı adı büyük harf ve Türkçe harfle de olur, şifre ayrık kodlanmış olabilir', async () => {
    expect((await servis.girisYap(' ELİF.N27 ', SIFRE.normalize('NFD'))).tur).toBe('tamam');
  });
  it('kayıtlı olmayan ad, yanlış şifreyle aynı yanıtı alır', async () => {
    expect(await servis.girisYap('kimse.yok', SIFRE)).toEqual({ tur: 'uymadi' });
    expect(await servis.girisYap('kerem.a27', 'yanlis bir sifre cumlesi')).toEqual({ tur: 'uymadi' });
  });
  it('beşinci yanlışta bekleme başlar, doğru şifre de açmaz', async () => {
    for (const ad of ['mert.t27', 'toprak.i27']) {
      let s;
      for (let i = 0; i < 5; i++) s = await servis.girisYap(ad, 'yanlis bir sifre cumlesi');
      expect(s).toMatchObject({ tur: 'bekle', bekleme: { dakika: 1 } });
      expect((await servis.girisYap(ad, SIFRE)).tur).toBe('bekle');
    }
  });
  it('koç ikinci adımı geçmeden hiçbir şey alamaz', async () => {
    cik();
    const s = await servis.girisYap('deniz.koc', SIFRE);
    expect(s).toMatchObject({ tur: 'kod', kur: { resim: expect.stringContaining('data:image/svg+xml'), adres: expect.stringContaining('otpauth://') } });
    expect(JSON.stringify(s)).not.toContain('erisim');
    if (s.tur !== 'kod') throw new Error();
    anahtarlar.deniz = s.kur!.anahtar;
    expect(await servis.kodDogrula(s.islem, '000000')).toEqual({ tur: 'uymadi' });
    expect((await servis.kodDogrula(s.islem, uygulamaKodu(s.kur!.anahtar))).tur).toBe('tamam');
    expect((await al<unknown[]>(vt.from('ogrenci').select('id'))).length).toBe(2);
    // Kurulduktan sonra anahtar bir daha verilmez.
    const t = await servis.girisYap('deniz.koc', SIFRE);
    expect(t.tur).toBe('kod');
    expect(t).not.toHaveProperty('kur');
    await expect(servis.kodDogrula('uydurma.islem', '123456')).rejects.toThrow();
  });
  it('çıkınca sunucudaki oturum da kapanır', async () => {
    await gir('nur');
    const j = jeton()!;
    cik();
    jetonBekle(j);
    const { sunucudanCik } = await import('../../../src/servis/sunucu/baglanti');
    await sunucudanCik(j);
    jetonBekle({ ...j, bitis: 0 });
    const bitti = vi.fn();
    oturumBitince(bitti);
    await expect(al(vt.from('ogrenci').select('id'))).rejects.toThrow();
    expect(bitti).toHaveBeenCalledWith(undefined);
  });
  it('süresi dolan jeton kendiliğinden yenilenir', async () => {
    await gir('nur');
    const eski = jeton()!;
    jetonBekle({ ...eski, bitis: Date.now() });
    await al(vt.from('ogrenci').select('id'));
    expect(jeton()!.yenileme).not.toBe(eski.yenileme);
    expect(jeton()!.bitis).toBeGreaterThan(Date.now() + 3_000_000);
  });
});

describe('öğrencinin bağlantısı', () => {
  it('koç bağlantıyı, kurum kodu verir; ikisiyle şifre belirlenir', async () => {
    const davet = await davetUret('deniz', 'kerem');
    const id = await kimlik('kerem');
    await expect(al(vt.rpc('ogrenci_kodu_ver', { p_ogrenci: id, p_nasil: 'yuz_yuze' }))).rejects.toThrow('yetkin yok');
    expect(await servis.davetOku(davet)).toEqual({ durum: 'gecerli', tur: 'yenileme' });
    expect(await servis.davetDogrula(davet, '123456')).toEqual({ tur: 'kodBekliyor' });
    await expect(servis.sifreBelirle(davet, YENI)).rejects.toThrow('gecersiz');

    await sifreVer('yonetici');
    await gir('yonetici');
    const kod = await al<string>(vt.rpc('ogrenci_kodu_ver', { p_ogrenci: id, p_nasil: 'yuz_yuze' }));
    cik();
    expect(await servis.davetDogrula(davet, kod === '111111' ? '222222' : '111111')).toEqual({ tur: 'uymadi', kalan: 4 });
    expect(await servis.davetDogrula(davet, kod)).toEqual({ tur: 'tamam', kullaniciAdi: 'kerem.a27', ogrenciAdi: 'Kerem', hitap: '' });
    await expect(servis.sifreBelirle(davet, 'kısa')).rejects.toThrow('sifre');
    await expect(servis.sifreBelirle(davet, 'mavi defter kedi yağmur')).rejects.toThrow('sifre');
    expect(await servis.sifreBelirle(davet, YENI)).toMatchObject({ kullaniciAdi: 'kerem.a27', rol: 'ogrenci' });
    expect(await al(vt.from('ogrenci').select('id'))).toEqual([{ id }]);
    expect(await servis.davetOku(davet)).toEqual({ durum: 'kullanilmis', tur: 'yenileme' });
    await expect(servis.sifreBelirle(davet, SIFRE)).rejects.toThrow('gecersiz');
  });
  it('eski şifre söylenir, "ben değiştirmedim" yöneticiye düşer', async () => {
    const s = await servis.girisYap('kerem.a27', SIFRE);
    expect(s).toMatchObject({ tur: 'eski', an: expect.any(String) });
    if (s.tur !== 'eski') throw new Error();
    await servis.sifreBildir({ islem: s.islem });
    expect(await tablo(`arama_istegi?tur=eq.degistirmedi&hesap_id=eq.${await kimlik('kerem')}`)).toHaveLength(1);
    expect((await gir('kerem', YENI)).rol).toBe('ogrenci');
  });
  it('bozuk bağlantı süresi dolmuş görünür', async () => {
    expect(await servis.davetOku('yokboylebirsey')).toEqual({ durum: 'dolmus', tur: 'ogrenci' });
  });
});

describe('veli', () => {
  it('yedek kod alır, onunla kısıtsız yeniler; açık kalan oturum kapanır', async () => {
    const h = await gir('sevgi');
    expect(await servis.veliHesabi(h)).toEqual({ tur: 'tamam', hesap: { hitap: 'Sevgi' } });
    expect(await servis.yedekKodAl(h, 'yanlis bir sifre cumlesi')).toEqual({ tur: 'uymadi' });
    const y = await servis.yedekKodAl(h, SIFRE);
    if (y.tur !== 'tamam') throw new Error(y.tur);
    const acikKalan = jeton()!;
    // Oturumun açıldığı an saniyeyle tutulur.
    await new Promise((r) => setTimeout(r, 1100));
    cik();
    expect((await servis.yedekKodGir(adi('sevgi'), 'ABCD EFGH JKMN')).tur).toBe('uymadi');
    const k = await servis.yedekKodGir(adi('sevgi'), y.kod.toLowerCase());
    if (k.tur !== 'tamam') throw new Error(k.tur);
    const yeni = await servis.sifreYenile({ islem: k.islem }, YENI);
    expect(await servis.veliHesabi(yeni)).toEqual({ tur: 'tamam', hesap: { hitap: 'Sevgi' } });

    cik();
    jetonBekle(acikKalan);
    let neden: BitisNedeni;
    oturumBitince((n) => void (neden = n));
    await expect(servis.veliHesabi(h)).rejects.toThrow();
    expect(neden).toMatchObject({ yol: 'kod', islem: expect.any(String) });
    await servis.sifreBildir({ islem: neden!.islem });
    cik();
    const t = await gir('sevgi', YENI);
    expect(await servis.veliHesabi(t)).toMatchObject({ hesap: { kisitli: true, bildirdi: true } });
  });

  it('koçun bağlantısıyla yenileyen kısıtlı açılır, kurum arayınca açılır', async () => {
    await servis.yeniBaglantiIste(adi('hakan'));
    await servis.yeniBaglantiIste('kimse.yok');
    await gir('hakan');
    expect(await servis.veliHesabi({ kullaniciAdi: '', rol: 'veli' })).toMatchObject({ hesap: { istek: expect.any(String) } });
    const davet = await davetUret('mine', 'hakan');
    cik();
    expect(await servis.davetOku(davet)).toEqual({ durum: 'gecerli', tur: 'veliYenileme' });
    expect(await servis.davetDogrula(davet, 'baska.v26')).toEqual({ tur: 'uymadi', kalan: 4 });
    expect(await servis.davetDogrula(davet, 'Hakan.v26')).toMatchObject({ tur: 'tamam', ogrenciAdi: 'Toprak' });
    const h = (await servis.sifreBelirle(davet, YENI))!;
    expect(await servis.veliHesabi(h)).toEqual({ tur: 'tamam', hesap: { hitap: 'Hakan', kisitli: true } });
    expect((await servis.yedekKodAl(h, YENI).catch((e) => e.message))).toBe('gecersiz');
    const s = await servis.veliHesapYaz(h, 'aramaIste');
    const sayi = s.tur === 'tamam' && s.hesap.sayi!;
    expect(sayi).toMatch(/^\d{4}$/);

    const id = await kimlik('hakan');
    await gir('yonetici');
    const [i] = await al<{ telefon: string }[]>(vt.from('iletisim').select('telefon').eq('hesap_id', id));
    await al(vt.rpc('numara_dogrula', { p_veli: id, p_telefon: i.telefon }));
    const [a] = await al<{ id: string }[]>(vt.from('arama_istegi').select('id').eq('hesap_id', id).eq('tur', 'dogrula'));
    expect(await al(vt.rpc('arama_dogrula', { p_istek: a.id, p_sayi: sayi }))).toBe(true);
    await gir('hakan', YENI);
    expect(await servis.veliHesabi(h)).toEqual({ tur: 'tamam', hesap: { hitap: 'Hakan', acildi: true } });
    expect(await servis.veliHesapYaz(h, 'acildiGordum')).toEqual({ tur: 'tamam', hesap: { hitap: 'Hakan' } });
  });

  it('açık kalan telefondan yeniler', async () => {
    const h = await gir('nur');
    await expect(servis.sifreYenile({ hesap: h }, YENI)).rejects.toThrow('gecersiz');
    await servis.yeniBaglantiIste(adi('nur'));
    const y = await servis.sifreYenile({ hesap: h }, YENI);
    expect(await servis.veliHesabi(y)).toEqual({ tur: 'tamam', hesap: { hitap: 'Nur', kisitli: true } });
  });
});

it('koç hesabının bağlantısı oturum açmaz', async () => {
  const davet = await davetUret('yonetici', 'mine');
  cik();
  expect(await servis.davetOku(davet)).toEqual({ durum: 'gecerli', tur: 'koc' });
  expect((await servis.davetDogrula(davet, 'mine.koc')).tur).toBe('tamam');
  expect(await servis.sifreBelirle(davet, YENI)).toBeNull();
  expect((await gir('mine', YENI)).rol).toBe('koc');
});
