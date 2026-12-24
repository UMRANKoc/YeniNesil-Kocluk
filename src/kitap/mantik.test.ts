import { describe, expect, it } from 'vitest';
import { KITAP_AYARI as A, KITAP_KONULARI, ORNEK_RAF, ornekExcel, ornekOgrenciler } from '../servis/denemeKitap';
import type { KitapIsi, KitaplarBilgisi, KocKitapIsi, KocKitapVerisi } from '../servis';
import { azalinca, azaltOnerisi, bekleyenler, farklar, isler, kartlar, kartTesti, kocUygula, konuyaKat, kontrolOnerisi, onceSiniri, ozet, planlilar, sahipsizKonular, siradaki, testSayisi, uygula } from './mantik';

const G = '2026-12-24';
const kisiler = ornekOgrenciler(G);
const elif = kisiler[0];
const kerem = kisiler[1];
const ogr = (o = elif): KitaplarBilgisi => ({ tarih: G, kitaplar: o.kitaplar, onay: o.onay, sor: o.sor, raf: ORNEK_RAF, program: [{ konu: 'Kareköklü İfadeler', no: o === elif ? 4 : 2 }] });
const koc = (): KocKitapVerisi => ({ alindi: '', tarih: G, ayar: A, ogrenciler: kisiler, toplam: 34, raf: ORNEK_RAF, konular: KITAP_KONULARI });
const yap = (v: KitaplarBilgisi, ...l: KitapIsi[]) => l.reduce(uygula, v);
const kyap = (...l: KocKitapIsi[]) => l.reduce((v, x) => kocUygula(v, x, 'yeni'), koc());
const konu = (v: { kitaplar: typeof elif.kitaplar }, kitap: string, ad: string) => v.kitaplar.find((k) => k.id === kitap)!.konular.find((c) => c.ad === ad)!;
const coz = (kitap: string, ad: string, no: number): KitapIsi => ({ tur: 'test', kitap, konu: ad, no, tarih: G, sonuc: { durum: 'cozuldu', dogru: 8, yanlis: 2 } });

describe('koçun gördüğü sayılar', () => {
  it('Elif Naz: 108 testin 27 tanesi, gereken 3,8, son 3', () => {
    expect(ozet(elif, A, G)).toMatchObject({ planli: 108, cozulen: 27, sonuclu: 19, once: 8, bekliyor: 2, yarim: 1, atlandi: 1, kalan: 79, hafta: 21, gereken: 3.8, son: 3, fazla: 16, konu: 11, bakilan: 5, sonKontrol: '2026-12-22' });
    expect(azalinca(79, 16, 21)).toBe(3);
  });
  it('Kerem: gereken 3,1, son 2,5, 13 test yeter', () => {
    expect(ozet(kerem, A, G)).toMatchObject({ planli: 90, cozulen: 24, kalan: 65, gereken: 3.1, son: 2.5, fazla: 13 });
  });
  it('kayıt azsa ve sınava az kalınca hız yazılmaz', () => {
    expect(ozet({ ...elif, ilkKayit: '2026-12-10' }, A, G)).toMatchObject({ son: undefined, fazla: 0 });
    expect(ozet(elif, A, '2027-06-01')).toMatchObject({ gereken: undefined, fazla: 0 });
  });
  it('azaltma önerisi eksik konulara dokunmaz ve karardaki sayıları verir', () => {
    const l = azaltOnerisi(elif, A, 16);
    expect(Object.fromEntries(l.filter((x) => x.n).map((x) => [x.konu, x.n]))).toEqual({ 'Kareköklü İfadeler': 3, 'Çarpanlar ve Katlar': 1, 'Veri Analizi': 3, 'DNA ve Genetik Kod': 1, 'Cümlenin Ögeleri': 3, Fiilimsiler: 2, 'Millî Uyanış': 2, Friendship: 1 });
  });
  it('fark uyarısı yalnız Elif Naz için çıkar, kapanınca gider', () => {
    expect(farklar(elif, A, G)).toMatchObject([{ konu: 'Üslü İfadeler', dogru: 48, soru: 60, denemeDogru: 2, denemeSoru: 6 }]);
    expect(farklar(kerem, A, G)).toEqual([]);
    expect(farklar(kyap({ tur: 'farkKapat', kisi: 'elif.n27', konu: 'Üslü İfadeler' }).ogrenciler[0], A, G)).toEqual([]);
  });
  it('önerilen iki kontrol: Üslü 5 ve Paragraf 5', () => {
    expect(kontrolOnerisi(elif, G).slice(0, 2).map((t) => t.konu + t.no)).toEqual(['Paragraf5', 'Üslü İfadeler5']);
  });
  it('işler', () => {
    expect(isler(elif, A, G).map((x) => x.ad)).toEqual(['Yeni kitap adı onay bekliyor', 'DNA ve Genetik Kod, Test 3 atlandı', 'Üslü İfadeler: testte iyi, denemede zor']);
    expect(isler(kerem, A, G).map((x) => x.kisa)).toEqual(['takıldığı 1 test', '9 gündür bekleyen sonuç', 'kaldığı test', 'yeni eklediği kitap']);
  });
});

describe('öğrencinin kitapları', () => {
  it('kartlarda programdaki kitap önde, yarım test kendi kartında', () => {
    const l = kartlar(ogr());
    expect(l[0]).toMatchObject({ kitap: { id: 'mat' }, siradaki: { program: true, test: { no: 4 } } });
    expect(kartTesti(elif.kitaplar[2])).toMatchObject({ konu: { ad: 'Fiilimsiler' }, test: { no: 2, durum: 'yarim' } });
    expect(bekleyenler(elif.kitaplar).map((x) => x.konu + x.no)).toEqual(['Kareköklü İfadeler3', 'Millî Uyanış2']);
  });
  it('ileri test çözülünce aradaki atlanır, boş kalmayınca sıraya döner', () => {
    const v = yap(ogr(kerem), coz('mat', 'Üslü İfadeler', 10));
    const k = konu(v, 'mat', 'Üslü İfadeler');
    expect(k.testler.filter((t) => t.durum === 'atlandi').map((t) => t.no)).toEqual([5, 6, 7, 8, 9]);
    expect(siradaki(k)!.no).toBe(5);
    const s = yap(v, { tur: 'test', kitap: 'mat', konu: 'Üslü İfadeler', no: 7, tarih: G, sonuc: { durum: 'neden', neden: 'Sonra çözeceğim' } });
    expect(siradaki(konu(s, 'mat', 'Üslü İfadeler'))!.no).toBe(7);
  });
  it('geri alınca konu eski hâline döner', () => {
    const v = yap(ogr(), coz('mat', 'Kareköklü İfadeler', 6), { tur: 'geri', kitap: 'mat', konu: konu(elif, 'mat', 'Kareköklü İfadeler') });
    expect(konu(v, 'mat', 'Kareköklü İfadeler')).toEqual(konu(elif, 'mat', 'Kareköklü İfadeler'));
  });
  it('koçun baktığı test değişmez', () => {
    expect(konu(yap(ogr(), coz('mat', 'Üslü İfadeler', 3)), 'mat', 'Üslü İfadeler').testler[2].dogru).toBe(10);
  });
  it('"Bunu çözmedim" denen test önceden çözülenlere girmez', () => {
    const v = yap(ogr(), { tur: 'test', kitap: 'mat', konu: 'Çarpanlar ve Katlar', no: 3, tarih: G, sonuc: { durum: 'cozmedi' } });
    expect(onceSiniri(konu(v, 'mat', 'Çarpanlar ve Katlar'))).toEqual({ ilk: 6, enCok: 5, simdi: 5 });
    const w = yap(v, { tur: 'once', kitap: 'mat', konu: 'Çarpanlar ve Katlar', n: 5 });
    expect(konu(w, 'mat', 'Çarpanlar ve Katlar').testler.slice(0, 5).map((t) => t.durum)).toEqual(['once', 'once', 'atlandi', 'once', 'once']);
  });
  it('kütüphanedeki kitap yedek eklenir, olmayan onay bekler, iki kez eklenmez', () => {
    const v = yap(ogr(), { tur: 'ekle', ad: 'Örnek Geometri Soru Bankası' }, { tur: 'ekle', ad: 'örnek geometri soru bankasi' }, { tur: 'ekle', ad: 'Bilinmeyen Kitap' });
    expect(v.kitaplar).toHaveLength(10);
    expect(v.kitaplar[9]).toMatchObject({ tur: 'yedek', yeni: true });
    expect(siradaki(v.kitaplar[9].konular[0])!.no).toBe(1);
    expect(v.onay.map((x) => x.ad)).toEqual(['Örnek Dershane Matematik Kitabı', 'Bilinmeyen Kitap']);
  });
  it('onaysız kitaba yazılan test düzeltilir ve silinir', () => {
    const ad = elif.onay[0].ad;
    const v = yap(ogr(), { tur: 'yaz', ad, test: { konu: 'uslu ifadeler', no: 1, soru: 12, dogru: 9, yanlis: 1 } });
    expect(v.onay[0].testler).toMatchObject([{ dogru: 9 }]);
    expect(yap(v, { tur: 'yazSil', ad, konu: 'Üslü İfadeler', no: 1 }).onay[0].testler).toEqual([]);
  });
});

describe('koçun kararları', () => {
  const E = { kisi: 'elif.n27' };
  it('ana ve yedek arasında gidip dönünce plan değişmez', () => {
    const ilk = ozet(elif, A, G);
    for (const [kitap, eski] of [['fen2', 'yedek'], ['mat2', 'ara'], ['fen', 'ana']] as const) {
      const git = { tur: 'kitapTuru', ...E, kitap, yeni: eski === 'ana' ? 'yedek' : 'ana' } as const;
      const v = kyap(git);
      expect(ozet(v.ogrenciler[0], A, G)).not.toEqual(ilk);
      expect(ozet(kyap(git, { tur: 'kitapTuru', ...E, kitap, yeni: eski }).ogrenciler[0], A, G)).toEqual(ilk);
    }
    expect(sahipsizKonular(kyap({ tur: 'kitapTuru', ...E, kitap: 'fen', yeni: 'yedek' }).ogrenciler[0])).toEqual(['Basınç', 'DNA ve Genetik Kod']);
  });
  it('sıraya alınan test önerilir, konusu açılır, azaltmada çıkmaz', () => {
    const v = kyap({ tur: 'test', ...E, kitap: 'mat', konu: 'Kareköklü İfadeler', no: 10, ne: 'sirada' }, { tur: 'azalt', ...E, sayilar: { 'mat|Kareköklü İfadeler': 3 } });
    const k = konu(v.ogrenciler[0], 'mat', 'Kareköklü İfadeler');
    expect(siradaki(k)!.no).toBe(10);
    expect(k.testler.filter((t) => t.plan).map((t) => t.no)).toEqual([1, 2, 3, 4, 5, 6, 10]);
    expect(konu(kyap({ tur: 'test', ...E, kitap: 'mat', konu: 'Veri Analizi', no: 1, ne: 'sirada' }).ogrenciler[0], 'mat', 'Veri Analizi').gelmedi).toBeUndefined();
  });
  it('onaylanan yeni kitap yedek olur, yazdığı test işlenir, plan değişmez', () => {
    const x = ornekExcel('Matematik');
    const v = kyap({ tur: 'rafaEkle', onay: { ...E, ad: elif.onay[0].ad }, kitap: { ad: elif.onay[0].ad, ders: 'Matematik', yayin: '', yil: '2026', sinif: '8. sınıf', program: '2018', konular: x.konular, belirsiz: x.belirsiz } });
    const o = v.ogrenciler[0];
    expect(testSayisi(v.raf.at(-1)!)).toBe(42);
    expect(o.onay).toEqual([]);
    expect(o.kitaplar.at(-1)).toMatchObject({ tur: 'yedek', konular: [{ ad: 'Üslü İfadeler', testler: [{ durum: 'cozuldu', dogru: 8, yanlis: 3, kendi: true }, {}, {}, {}, {}, {}, {}, {}, {}, {}, {}, {}, {}, {}] }, {}, {}] });
    expect(ozet(o, A, G)).toEqual(ozet(elif, A, G));
    const w = kocUygula(v, { tur: 'konusuBelli', raf: 'yeni', secilen: [{ ad: 'Karma test 1', konu: 'Üslü İfadeler' }] });
    expect(testSayisi(w.raf.at(-1)!)).toBe(43);
    expect(w.raf.at(-1)!.belirsiz).toHaveLength(2);
    expect(w.ogrenciler[0].kitaplar.at(-1)!.konular[0].testler).toHaveLength(15);
  });
  it('kitapta olmayan konuya yazılan test de kaybolmaz', () => {
    const v = koc();
    v.ogrenciler = [{ ...elif, onay: [{ ad: 'X', testler: [{ konu: 'Başka Konu', no: 3, soru: 20, dogru: 15, yanlis: 2 }] }] }];
    const k = kocUygula(v, { tur: 'onay', ...E, ad: 'X', raf: 'geo' }).ogrenciler[0].kitaplar.at(-1)!;
    expect(k.konular.at(-1)).toMatchObject({ ad: 'Başka Konu', testler: [{ durum: 'atlandi' }, { durum: 'atlandi' }, { durum: 'cozuldu', dogru: 15 }] });
  });
  it('eklenmeyen kitap işlerden çıkar, öğrenciye konuşulacağı yazar', () => {
    const o = kyap({ tur: 'onay', ...E, ad: elif.onay[0].ad }).ogrenciler[0];
    expect(o.onay[0].konusacak).toBe(true);
    expect(isler(o, A, G)).toHaveLength(2);
  });
  it('kaldığı test ve eski program kitabı', () => {
    const v = kyap({ tur: 'kaldigi', kisi: 'kerem.a27', konu: 'Basınç', n: 3 }, { tur: 'eskiKitap', kisi: 'ada.m28', konular: ['Örnek konu 1', 'Örnek konu 2'] });
    expect(siradaki(konu(v.ogrenciler[1], 'fen', 'Basınç'))!.no).toBe(4);
    expect(v.ogrenciler[1].sor).toEqual([]);
    expect(v.ogrenciler[2].kitaplar[0].konular).toHaveLength(2);
    expect(isler(v.ogrenciler[2], A, G)).toEqual([]);
  });
  it('plandaki testler bitince yedekteki boş testler hatırlatılır', () => {
    const v = koc();
    const bitti = planlilar(elif.kitaplar).filter((t) => t.konu === 'Basınç').reduce((a, t) => uygula(a, coz('fen', 'Basınç', t.no)), ogr());
    v.ogrenciler = [{ ...elif, kitaplar: bitti.kitaplar }];
    expect(isler(v.ogrenciler[0], A, G).at(-1)).toMatchObject({ kisa: 'biten konu', not: 'Yedekte 6 boş test var.' });
  });
  it('konusu seçilen belirsiz test sayıya katılır', () => {
    const x = ornekExcel('Fen');
    expect(testSayisi(x)).toBe(42);
    expect(konuyaKat(x.konular, x.belirsiz, [{ ad: 'Tarama testi', konu: 'Basınç' }]).konular[0].sayi).toBe(22);
  });
});
