import { describe, expect, it } from 'vitest';
import { netYaz, toplamNet } from '../ortak/net';
import type { KarneDosyasi, KocKarneIsi } from '../servis';
import { DERSLER, KARNE_KISILERI, ornekKarne, ornekSayfalar, ornekSinavlar, sinavTemeli } from '../servis/denemeSinav';
import { dersSorunu, dosyaBitti, dosyaKur, dosyaUygula, eslestir, karneCoz, kazanimAnahtari, kazanimBagla, kesit, konusuzKazanimlar, okunanSayi, sayfaDersleri, sayfaDurumu, toplamTutuyor } from './karne';
import { gecerliKazanimlar, konuNedeni, konuOner, sinavUygula } from './mantik';

const B = { dersler: DERSLER, goturme: 3 };
const TARIH = '2026-12-24';
const AN = '2026-12-24T17:15:00.000Z';
const elif = karneCoz(B, ornekKarne('elif.n27', 'karne.pdf', TARIH))!;

describe('okuma', () => {
  it('okunamayan sayı tahmin edilmez', () => {
    expect(elif.karne).toMatchObject({ yayin: 'Örnek Dershane', ad: 'Örnek Deneme 4', tarih: TARIH, toplam: 54.33 });
    expect(kesit(elif.karne.dersler.Matematik)).toBe('11 doğru, ? yanlış, 3 boş, 9,00 net');
    expect(okunanSayi(elif.karne.dersler.Matematik)).toBeUndefined();
  });
  it('TC kimlik no, sıralama ve okul numarası karneye girmez', () => {
    const { karne } = karneCoz(B, ornekSayfalar(TARIH)[1])!;
    expect(ornekSayfalar(TARIH)[1]).toContain('00000000000');
    expect(JSON.stringify([karne, elif])).not.toMatch(/00000000000|1203|"101"/);
  });
  it('karne olmayan yazı tanınır', () => expect(karneCoz(B, 'Okul gezisi izin belgesi')).toBeNull());
});

describe('sayı denetimi', () => {
  const m = elif.karne.dersler.Matematik;
  it('doğru sayısı ve net birlikte tutmalı', () => {
    expect(dersSorunu(B, 'Matematik', m, undefined)).toBe('eksik');
    expect(dersSorunu(B, 'Matematik', m, [6, 3])).toBe('');
    expect(dersSorunu(B, 'Matematik', m, [7, 3])).toBe('tutmuyor');
    expect(dersSorunu(B, 'Matematik', m, [18, 3])).toBe('fazla');
    // Net aynı, doğru farklı: 2 yanlış 5 boş ile 5 yanlış 1 boş.
    expect(dersSorunu(B, 'Fen', { dogru: 13, net: 12.33 }, [5, 1])).toBe('tutmuyor');
    // Netsiz karnede doğru, yanlış ve boş soru sayısını verir.
    expect(dersSorunu(B, 'Din', { dogru: 9 }, [1, 0])).toBe('');
  });
  it('toplam', () => {
    const d = { ...Object.fromEntries(DERSLER.map((x) => [x.ad, okunanSayi(elif.karne.dersler[x.ad]) ?? [6, 3]])) } as Record<string, [number, number]>;
    expect([toplamTutuyor(B, elif.karne, d), toplamTutuyor(B, elif.karne, { ...d, Din: [0, 2] })]).toEqual([true, false]);
  });
});

describe('kazanım', () => {
  it('cümlede geçen tek konuya bağlanır, kalanı koçta bekler', () => {
    const konu = Object.fromEntries(kazanimBagla(B, {}, elif.karne).kazanimlar.map((k) => [k.cumle, k.konu]));
    expect(Object.values(konu)).toEqual(['Üslü İfadeler', 'Veri Analizi', 'Kareköklü İfadeler', 'Çarpanlar ve Katlar', 'Parçada Anlam', 'Fiilimsiler', 'DNA ve Genetik Kod', 'Mevsimler ve İklim', 'Friendship', undefined]);
    const kerem = karneCoz(B, ornekKarne('kerem.a27', 'a.pdf', TARIH))!;
    expect(kazanimBagla(B, {}, kerem.karne).kazanimlar[3].konu).toBe('Basınç');
  });
  it('koçun bağı önce gelir, "bağlanmasın" da hatırlanır', () => {
    const [uslu, son] = [elif.karne.kazanimlar[0], elif.karne.kazanimlar[9]];
    const baglar = { [kazanimAnahtari('Örnek Dershane', son)]: 'Millî Uyanış', [kazanimAnahtari('Örnek Dershane', uslu)]: null };
    const l = kazanimBagla(B, baglar, elif.karne).kazanimlar;
    expect([l[0].konu, l[9].konu]).toEqual([undefined, 'Millî Uyanış']);
  });
  it('toplamı dersinkini aşan kazanımlar kullanılmaz', () => expect(gecerliKazanimlar({ Fen: [1, 0], Din: [1, 0] }, [{ ders: 'Fen', cumle: 'a', yanlis: 2, bos: 0 }, { ders: 'Din', cumle: 'b', yanlis: 1, bos: 0 }]).length).toBe(1));
  it('karardaki puanlarla 3 konu', () => {
    const v = sinavTemeli('elif.n27', TARIH, ornekSinavlar('elif.n27', '2026-12-21'));
    const k = kazanimBagla(B, {}, elif.karne);
    const dersler = Object.fromEntries(DERSLER.map((x) => [x.ad, okunanSayi(k.dersler[x.ad]) ?? [6, 3]])) as Record<string, [number, number]>;
    const s = sinavUygula(v, { tur: 'kaydet', karne: true, an: AN, sinav: { id: 'n', yayin: k.yayin, ad: k.ad, tarih: k.tarih, kapsam: 'tam', dersler, kazanimlar: k.kazanimlar } });
    const x = s.sinavlar[3];
    expect(konuOner(s, x)).toEqual(['Üslü İfadeler', 'Parçada Anlam', 'DNA ve Genetik Kod']);
    expect(konuNedeni(s, x, 'Üslü İfadeler')).toBe('Bu denemede 3 soru kaçtı, öncekilerde de çıktı');
  });
});

describe('eşleştirme', () => {
  const es = (ad: string, sinif?: string, okulNo?: string) => eslestir({ ad, sinif, okulNo }, KARNE_KISILERI.map((k) => (k.id === 'baran' ? { ...k, okulNo: '7' } : k)));
  it('ad, soyad ve sınıf tek kişiyi göstermeli', () => {
    expect(es('MERT AYDIN', '8/B').kisi).toBe('mert-b');
    expect(es('MERT AYDIN')).toEqual({ adaylar: ['mert-a', 'mert-b'], neden: 'Aynı adda iki öğrenci var, karnede sınıf yazmıyor' });
    expect(es('Z. KAYA', '8/B')).toEqual({ adaylar: ['zeynep', 'zehra'], neden: 'Zeynep mi, Zehra mı?' });
    expect(es('ALP KURT').kisi).toBeUndefined();
    expect(es('ALP KURT', '8/B').neden).toBe('Karnede sınıfı 8/B, sende 8/A');
    expect(es('BARAN ŞAHİN', '8/A', '9').neden).toBe('Karnedeki okul numarası farklı');
    expect(es('Kimse Yok', '8/A')).toEqual({ adaylar: [], neden: 'Bu adda öğrencin yok' });
  });
});

describe('toplu dosya', () => {
  const dosya = dosyaKur(B, ornekSayfalar(TARIH), KARNE_KISILERI, AN);
  const isle = (d: KarneDosyasi, ...l: KocKarneIsi[]) => l.reduce((x, is) => dosyaUygula(B, x, is, AN), d);
  const durumlar = (d: KarneDosyasi) => d.sayfalar.map((s) => sayfaDurumu(B, s));
  const say = (d: KarneDosyasi, x: string) => durumlar(d).filter((y) => y === x).length;
  it("32 karnenin 28'i hazır, 4'ü bekliyor", () => {
    expect(dosya.sayfalar.length).toBe(32);
    expect([say(dosya, 'hazir'), ...durumlar(dosya).slice(28)]).toEqual([28, 'kisi', 'kisi', 'sayi', 'elle']);
    expect(dosya.sayfalar.slice(0, 3).map((s) => netYaz(toplamNet(B, sayfaDersleri(B, s)!)))).toEqual(['54,33', '60,33', '46,67']);
    expect(konusuzKazanimlar({ ...B, baglar: {}, dosya })).toMatchObject([{ kac: 19, ders: 'İnkılap' }]);
  });
  it('bir kişiye iki karne düşerse ikisi de sorulur', () => {
    const s = ornekSayfalar(TARIH)[1];
    expect(durumlar(dosyaKur(B, [s, s], KARNE_KISILERI, AN))).toEqual(['kisi', 'kisi']);
  });
  it('tutmayan sayı ancak "karnede böyle" ile geçer', () => {
    const fen = (y: number, b: number, boyle?: boolean) => sayfaDurumu(B, isle(dosya, { tur: 'sayi', sayfa: 's30', dersler: { ...Object.fromEntries(DERSLER.map((d) => [d.ad, okunanSayi(dosya.sayfalar[30].okunan.dersler[d.ad])!])), Fen: [y, b] }, boyle }).sayfalar[30]);
    expect([fen(5, 1), fen(4, 2), fen(4, 2, true)]).toEqual(['hazir', 'sayi', 'hazir']);
  });
  it('kaydet, ayır ve yalnız son kaydı geri al', () => {
    let d = isle(dosya, { tur: 'kaydet' }, { tur: 'kisi', sayfa: 's28', kisi: 'mert-a' }, { tur: 'kaydet' });
    expect(d.kayitlar.map((k) => k.sayfalar.length)).toEqual([28, 1]);
    d = isle(d, { tur: 'ayir', sayfa: 's28' }, { tur: 'ayir', sayfa: 's3' });
    expect([d.kayitlar.map((k) => k.sayfalar.length), sayfaDurumu(B, d.sayfalar[28]), sayfaDurumu(B, d.sayfalar[3])]).toEqual([[27], 'kisi', 'ayrildi']);
    expect(isle(d, { tur: 'sonKaydiGeri' }).kayitlar).toEqual([]);
    expect(dosyaBitti(B, d)).toBe(false);
  });
  it('aynı öğrenciye ikinci karne verilmez', () => expect(isle(dosya, { tur: 'kisi', sayfa: 's28', kisi: 'mert-a' }, { tur: 'kisi', sayfa: 's29', kisi: 'mert-a' }).sayfalar[29].kisi).toBeUndefined());
});
