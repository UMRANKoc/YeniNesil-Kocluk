import { describe, expect, it } from 'vitest';
import { kapsamYazisi, netYaz, toplamNet } from '../ortak/net';
import type { Alan, DenemelerBilgisi, Sinav, SinavIsi } from '../servis';
import { ornekKarne, ornekSinavlar, sinavTemeli, yeniSinav } from '../servis/denemeSinav';
import { acilisYazisi, adOner, ayniDeneme, birlesecek, denetle, duzeltmeIzi, egilimCumlesi, iyiHaber, kapsamlari, karneFarki, konuAcilisi, konuNedeni, konuOner, sinavUygula, tamamla, veliyeAcik, veliyeGiden, velininGorecegi } from './mantik';
import { karneCoz } from './karne';

const PZT = '2026-12-21';
const temel = (id: string) => sinavTemeli(id, '2026-12-24', ornekSinavlar(id, PZT));
const elif = temel('elif.n27');
const kerem = temel('kerem.a27');
const yeni: Sinav = { ...yeniSinav('2026-12-24', '2026-12-24T17:15:00.000Z'), secili: undefined, oneri: undefined };
const ile = (b: DenemelerBilgisi, ...x: Sinav[]) => ({ ...b, sinavlar: [...b.sinavlar, ...x] });
const dort = ile(elif, yeni);
const AN = Date.parse('2026-12-24T18:00:00Z');
const SAAT = 3_600_000;
const iso = (ms: number) => new Date(ms).toISOString();
const isle = (v: DenemelerBilgisi, ...l: SinavIsi[]) => l.reduce(sinavUygula, v);
const al = (v: DenemelerBilgisi, id: string) => v.sinavlar.find((x) => x.id === id)!;

it('karardaki netler', () => {
  expect(dort.sinavlar.map((x) => netYaz(toplamNet(elif, x.dersler)))).toEqual(['52,33', '56,67', '55,33', '54,33']);
  expect(kerem.sinavlar.map((x) => netYaz(toplamNet(kerem, x.dersler)))).toEqual(['39,33', '18,00', '46,67']);
});

describe('3 konu', () => {
  it('işlenmemiş konu elenir, tekrar eden öne geçer', () => expect(konuOner(dort, yeni)).toEqual(['Üslü İfadeler', 'Parçada Anlam', 'DNA ve Genetik Kod']));
  it('önce her dersten bir, sonra en çok iki; kaçan yoksa önerilmez', () => {
    const x: Sinav = { ...yeni, isaret: ['Çarpanlar ve Katlar', 'Üslü İfadeler', 'Fiilimsiler', 'Kader İnancı'], dersler: { ...yeni.dersler, Din: [0, 0] } };
    expect(konuOner({ ...elif, sinavlar: [x] }, x)).toEqual(['Çarpanlar ve Katlar', 'Fiilimsiler', 'Üslü İfadeler']);
  });
  it('elle seçilen konu işaret değişince korunur', () => {
    const x = { ...yeni, oneri: ['Üslü İfadeler', 'Parçada Anlam', 'DNA ve Genetik Kod'], secili: ['Üslü İfadeler', 'Friendship', 'DNA ve Genetik Kod'] };
    expect(konuAcilisi(dort, x).secili).toEqual(x.secili);
    expect(konuAcilisi(dort, { ...x, isaret: ['Parçada Anlam', 'DNA ve Genetik Kod'] }).secili).toEqual(['Friendship', 'Parçada Anlam', 'DNA ve Genetik Kod']);
  });
  it('neden yazar', () => {
    expect(konuNedeni(dort, yeni, 'Üslü İfadeler')).toBe('Son denemelerinde de çıktı');
    expect(konuNedeni(dort, yeni, 'DNA ve Genetik Kod')).toBe('Bu derste 6 soru kaçtı');
    expect(konuNedeni(dort, yeni, 'Veri Analizi')).toBe('Önce konuyu öğreneceksin');
  });
  it('iyi haber', () => {
    expect(iyiHaber(dort, [...elif.sinavlar, { ...yeni, secili: [] }])).toBe('Geçen sefer seçtiğin Basınç bu kez işaretlenmedi.');
    expect(iyiHaber(dort, [...elif.sinavlar, { ...yeni, secili: [], bilinmeyen: ['Fen'] }])).toBe('');
  });
});

it('eğilim cümlesinde netler yazar, itiraz edilen girmez', () => {
  expect(egilimCumlesi(dort)).toBe('Son 3 denemede belirgin değişim yok: 56,67\u00a0· 55,33\u00a0· 54,33.');
  expect(egilimCumlesi(ile(elif, { ...yeni, itiraz: { neden: 'sayi', an: iso(AN) } }))).toContain('52,33');
  expect(egilimCumlesi(kerem)).toBe('Eğilim için aynı yayından 3 tam deneme gerekiyor. Şu an 2 var (Örnek Yayın A).');
  expect(egilimCumlesi({ ...elif, sinavlar: [] })).toContain('Şu an hiç yok.');
});

describe('elle giriş', () => {
  it('biri yazılınca öteki 0 olur, ikisi boşsa sorulur', () => {
    expect(tamamla({ Din: ['3', ''] }, 'Din').Din).toEqual(['3', '0']);
    expect(denetle(elif, ['Din', 'Fen'], { Din: ['3', '0'] })).toEqual({ tur: 'bos', ders: 'Fen' });
    expect(denetle(elif, ['Din', 'Fen'], {})).toEqual({ tur: 'hicYok' });
    expect(denetle(elif, ['Din', 'Fen'], { Din: ['8', '3'], Fen: ['1', '1'] })).toEqual({ tur: 'fazla', ders: 'Din' });
    expect(denetle(elif, ['Din', 'Fen'], { Din: 'yok', Fen: ['1', '1'] })).toEqual({ tur: 'tamam', dersler: { Fen: [1, 1] } });
  });
  it('sıradaki ad ve aynı deneme', () => {
    expect([adOner(elif.sinavlar, 'Örnek Dershane', 'tam', ''), adOner(kerem.sinavlar, 'Örnek Yayın B', 'sayisal', ''), adOner([], 'X', 'tek', 'Fen')]).toEqual(['Örnek Deneme 4', 'Örnek Sayısal 2', 'Fen 1']);
    const t = { tarih: '2026-12-12', ad: 'Z', yayin: 'Z' };
    expect(ayniDeneme(kerem.sinavlar, t, ['Fen'])?.id).toBe('k2');
    expect(ayniDeneme(kerem.sinavlar, t, ['Türkçe'])).toBeUndefined();
  });
  it('çözülmeyen dersli deneme tam sayılmaz', () => {
    const { Din: _, ...dersler } = yeni.dersler;
    expect(kapsamYazisi(elif, { ...yeni, dersler })).toBe('5 ders');
  });
});

describe('veli', () => {
  it('24 saat sonra açılır, paylaşınca hemen', () => {
    expect([veliyeAcik(dort, yeni, AN), veliyeAcik(dort, { ...yeni, paylasildi: true }, AN), veliyeAcik(dort, yeni, AN + 24 * SAAT)]).toEqual([false, true, true]);
    expect(acilisYazisi(dort, yeni, AN)).toBe("yarın 20.15'te");
  });
  it('itiraz saati durdurur, kapanınca kalan süre işler', () => {
    const itirazli = isle(dort, { tur: 'itiraz', id: 'e4', an: iso(AN), neden: 'sayi', ders: 'Fen' });
    expect(veliyeAcik(dort, al(itirazli, 'e4'), AN + 100 * SAAT)).toBe(false);
    const kapandi = isle(itirazli, { tur: 'itirazGeri', id: 'e4', an: iso(AN + 10 * SAAT) });
    expect(acilisYazisi(dort, al(kapandi, 'e4'), AN + 10 * SAAT)).toBe("yarın 06.15'te");
  });
  it('gördükten sonra itiraz gelirse sayılar geri çekilir', () => {
    const v = isle(dort, { tur: 'itiraz', id: 'e4', an: iso(AN + 30 * SAAT), neden: 'benimDegil' });
    expect(veliyeGiden(v, v.sinavlar, AN + 31 * SAAT).at(-1)).toMatchObject({ kontrolde: true, dersler: {} });
    // Görülmüş karnenin saati yeniden başlamaz.
    expect(al(isle(v, { tur: 'itirazGeri', id: 'e4', an: iso(AN + 40 * SAAT) }), 'e4').bekledi).toBeUndefined();
  });
  it('açılmadan silineni veli bilmez, açılınca silinen yazar', () => {
    const once = isle(dort, { tur: 'sil', id: 'e4', an: iso(AN) });
    expect(veliyeGiden(once, once.sinavlar, AN + 99 * SAAT).length).toBe(3);
    const sonra = isle(dort, { tur: 'sil', id: 'e4', an: iso(AN + 30 * SAAT) });
    expect(veliyeGiden(sonra, sonra.sinavlar, AN + 31 * SAAT).at(-1)).toMatchObject({ silindi: '2026-12-26', dersler: {} });
    expect(al(isle(sonra, { tur: 'geriAl', id: 'e4', an: iso(AN) }), 'e4').silindi).toBeUndefined();
  });
  it('önizleme o saate dek açılacak öbür denemeyi de sayar', () => {
    const once = { ...yeni, id: 'z', kayit: '2026-12-24T16:00:00.000Z' };
    expect(velininGorecegi({ ...elif, sinavlar: [once, yeni] }, yeni, AN).length).toBe(2);
    expect(velininGorecegi({ ...elif, sinavlar: [once, yeni] }, once, AN).length).toBe(1);
  });
});

describe('kayıt', () => {
  const kaydet = (dersler: Sinav['dersler'], ek: Partial<Extract<SinavIsi, { tur: 'kaydet' }>> = {}, id = 'n1'): SinavIsi => ({ tur: 'kaydet', an: iso(AN), sinav: { id, yayin: 'Örnek Dershane', ad: 'Örnek Deneme 4', tarih: '2026-12-24', kapsam: 'tam', dersler }, ...ek });
  it('açılmadan düzeltme iz bırakmaz, açılınca bırakır; iki kez gelirse bir kez işlenir', () => {
    const son = elif.sinavlar[2];
    const { id, yayin, ad, tarih, kapsam } = son;
    const is: SinavIsi = { tur: 'kaydet', an: iso(AN), sinav: { id, yayin, ad, tarih, kapsam, dersler: { ...son.dersler, Matematik: [6, 3] } } };
    const v = isle(elif, is, is);
    expect(al(v, 'e3').izler).toEqual([{ tarih: '2026-12-24', metin: 'Matematik 8,00 idi, 9,00 oldu.' }]);
    expect(al(v, 'e3').kayit).toBe(son.kayit);
    expect(al(isle(elif, kaydet(yeni.dersler), kaydet({ ...yeni.dersler, Din: [0, 0] })), 'n1').izler).toBeUndefined();
  });
  it('karne, öğrencinin girdiğiyle birleşir ve ilk saati korur', () => {
    const v = isle(elif, kaydet({ ...yeni.dersler, Matematik: [5, 3] }));
    const k = isle(v, kaydet(yeni.dersler, { karne: true, an: iso(AN + SAAT) }, 'n2'));
    expect(k.sinavlar.length).toBe(4);
    expect(al(k, 'n1')).toMatchObject({ kayit: iso(AN), dersler: { Matematik: [6, 3] }, yukleme: '2026-12-24' });
    expect(birlesecek(v.sinavlar, { id: 'n2', yayin: 'Örnek Dershane', tarih: '2026-12-24' })?.id).toBe('n1');
    expect(karneFarki(al(v, 'n1'), yeni.dersler)).toBe('Bu denemeyi sen de girmiştin. Matematik yanlışı sende 5, karnede 6. Karnedekini yazdık.');
  });
  it('kaçan yoksa konu sorulmaz', () => expect(al(isle(elif, kaydet({ Din: [0, 0] })), 'n1').secili).toEqual([]));
  it('düzeltme izi yayını da yazar', () => expect(duzeltmeIzi(elif, elif.sinavlar[2], { ...elif.sinavlar[2], yayin: 'B' })).toBe('Yayını Örnek Dershane idi.'));
});

describe('AYT', () => {
  const v = (alan: Alan) => sinavTemeli('irmak.y27/ayt', '2026-12-24', ornekSinavlar('irmak.y27/ayt', '2026-12-21'), alan);
  it('her alan 80 soru çözer, 4 yanlış 1 doğruyu götürür', () => {
    for (const a of ['sayisal', 'esit_agirlik', 'sozel'] as const) expect(v(a).dersler.reduce((n, d) => n + d.soru, 0)).toBe(80);
    const b = v('sayisal');
    expect(netYaz(toplamNet(b, b.sinavlar[1].dersler))).toBe('42,00');
  });
  it('bölüm yalnız iki bölümü olan alanda sorulur', () => {
    expect(kapsamlari(v('sayisal')).map(([k]) => k)).toEqual(['tam', 'tek']);
    expect(kapsamlari(v('esit_agirlik'))).toHaveLength(4);
  });
  it('sayısal öğrencisinin karnesinden yalnız kendi dersleri alınır', () => {
    const k = karneCoz(v('sayisal'), ornekKarne('irmak.y27/ayt', 'karne.pdf', '2026-12-24'))!.karne;
    expect(Object.keys(k.dersler)).toEqual(['Matematik', 'Fizik', 'Kimya', 'Biyoloji']);
  });
});
