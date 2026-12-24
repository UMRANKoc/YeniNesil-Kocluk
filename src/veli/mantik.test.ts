import { describe, expect, it } from 'vitest';
import type { VeliBilgisi } from '../servis';
import { ornekSinavlar, yeniSinav } from '../servis/denemeSinav';
import { planKur, veliKur } from '../servis/denemeVeli';
import { programTemeli } from '../servis/denemeProgram';
import { oneriKur, yeniTaslak } from '../program/mantik';
import { anYazisi, bekleyenOzet, dersDers, egilimYazisi, haftaSonucu, kocYazisi } from './mantik';

const AN = Date.parse('2026-12-24T18:00:00Z');
const yeni = yeniSinav('2026-12-24', '2026-12-24T17:15:00.000Z');
const dort = [...ornekSinavlar('elif.n27', '2026-12-21'), yeni];
const kur = (id: string, hal = 'normal', ek: Partial<Parameters<typeof veliKur>[0]> = {}) =>
  veliKur({ id, kisiler: [id], onizleme: false, bugun: '2026-12-24', hal, sinavlar: ornekSinavlar(id, '2026-12-21'), an: AN, ilkHaftada: false, kamplar: [], gorusmeler: [], program: () => undefined, ...ek });
const elif = kur('elif.n27');
const kerem = kur('kerem.a27');
const sonuc = (v: VeliBilgisi) => {
  const s = haftaSonucu(v)!;
  return [s.baslik, ...s.durumlar.map((d) => d.yazi)];
};

describe('haftanın sayıları', () => {
  it('toplam tutar', () => {
    expect(sonuc(elif)).toEqual(['12 görevin 8\'i yapıldı.', "1'i bitti, sonucu girilmedi", "1'i yarım", "1'i bu haftaya devredildi", "1'i mazeretli"]);
    expect(sonuc(kerem)[0]).toBe("11 görevin 6'sı yapıldı.");
    expect(haftaSonucu(kerem)!.kutular.length).toBe(11);
  });
  it('eski özette hafta tarihiyle yazar', () => expect(sonuc(kur('elif.n27', 'bekliyor'))).toContain("1'i 21-27 Aralık haftasına devredildi"));
  it('sıfır yapılan yazılmaz', () => {
    const v = (sonlar: NonNullable<VeliBilgisi['biten']>['sonlar']) => haftaSonucu({ ...elif, biten: { hafta: '2026-12-14', sonlar } })!.baslik;
    expect([v({ mazeret: 4 }), v({ yapildi: 4 }), v({})]).toEqual(['4 görev vardı.', '4 görevin hepsi yapıldı.', 'Bu hafta görev yoktu.']);
  });
});

it('pazartesi özet açılana dek önceki özet görünür', () => {
  expect(bekleyenOzet(kur('elif.n27', 'bekliyor'))).toBe('21-27 Aralık');
  expect([bekleyenOzet(elif), bekleyenOzet(kur('elif.n27', 'gec'))]).toEqual(['', '']);
});

it('koç yazmadıysa söylenir', () => {
  expect(kocYazisi(elif)).toEqual({ baslik: 'Deniz Hoca ayrıca açıklama yazmadı', metin: 'Son açıklaması: 14 Aralık. Sonraki en geç 11 Ocak.' });
  expect(kocYazisi(kerem)).toMatchObject({ baslik: "Deniz Hoca'nın açıklaması", alt: '21 Aralık' });
  expect(kocYazisi(kur('elif.n27', 'ilk')).metin).toBe("İlk açıklaması en geç 18 Ocak'ta gelir.");
  expect(kocYazisi({ ...elif, tarih: '2027-01-12' }).metin).toBe("Son açıklaması: 14 Aralık. Açıklama gecikti, Deniz Hoca'ya hatırlatıldı.");
  expect(kocYazisi({ ...elif, suren: { ...elif.suren, gecGun: 1 } }).metin).toContain('nedenini henüz yazmadı');
});

describe('denemeler', () => {
  it('bekleyen deneme veliye hiç gitmez', () => {
    const veli = kur('elif.n27', 'normal', { sinavlar: dort });
    expect(JSON.stringify(veli)).not.toContain('e4');
    expect(veli).toMatchObject({ bekleyen: undefined });
    const oniz = kur('elif.n27', 'normal', { onizleme: true, sinavlar: dort });
    expect(oniz.bekleyen?.sinav.id).toBe('e4');
    expect(oniz.sinav.sinavlar.length).toBe(3);
  });
  it('paylaşılınca ya da süresi dolunca açılır', () => {
    expect(kur('elif.n27', 'normal', { sinavlar: [...dort.slice(0, 3), { ...yeni, paylasildi: true }] }).sinav.sinavlar.at(-1)!.tarih).toBe('2026-12-24');
    expect(kur('elif.n27', 'gec').sinav.sinavlar.length).toBe(4);
  });
  it('konu, işaret ve ad veliye gitmez', () => {
    const v = kur('elif.n27', 'normal', { sinavlar: [...dort.slice(0, 3), { ...yeni, paylasildi: true }] });
    expect(Object.keys(v.sinav.sinavlar[3]).sort()).toEqual(['dersler', 'id', 'izler', 'kapsam', 'tarih', 'yayin', 'yukleme']);
    expect(v.konular?.adlar).toEqual(['Üslü İfadeler', 'Parçada Anlam', 'DNA ve Genetik Kod']);
  });
  it('eğilim cümlesi', () => {
    expect(egilimYazisi(elif.sinav).metin).toBe('Son 3 denemede belirgin bir değişim yok.');
    expect(egilimYazisi(kerem.sinav).metin).toBe('Eğilim için aynı yayından 3 tam deneme gerekiyor. Şu an 2 var (Örnek Yayın A).');
    expect(egilimYazisi(kur('elif.n27', 'ilk').sinav).metin).toContain('Henüz açılmış tam deneme yok');
  });
});

it('plan yarım kalan görevi ele vermez', () => {
  const b = programTemeli('elif.n27', '2026-12-24');
  const t = yeniTaslak(b);
  const plan = planKur({ ...t, gorevler: [...oneriKur(b, t), b.bekleyen!.gorev] });
  expect(plan.find((d) => d.ders === 'Türkçe')!.isler).toContain('Fiilimsiler, 5 soru');
  expect(Object.keys(plan[0])).toEqual(['ders', 'isler']);
  expect(JSON.stringify(plan)).not.toMatch(/kalan|eksik/i);
});

it('plan ders ders yazar', () => {
  expect(dersDers([{ ders: 'Türkçe', konu: 'Paragraf', is: 'test', soru: 10 }, { ders: 'Fen', konu: null, is: 'not' }, { ders: 'Türkçe', konu: 'Fiilimsiler', is: 'video' }, { ders: 'Türkçe', is: 'deneme' }])).toEqual([
    { ders: 'Türkçe', isler: ['10 paragraf sorusu', 'Fiilimsiler, video', 'Deneme sınavı'] }, { ders: 'Fen', isler: ['Ders notunu gözden geçir'] },
  ]);
});

it('açılış anı', () => {
  expect(anYazisi('2026-12-25T17:15:00.000Z', '2026-12-24')).toBe("yarın 20.15'te");
  expect(anYazisi('2026-12-28T15:00:00.000Z', '2026-12-24')).toBe("28 Aralık 18.00'de");
});
