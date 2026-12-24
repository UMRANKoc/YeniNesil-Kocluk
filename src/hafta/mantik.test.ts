import { describe, expect, it } from 'vitest';
import { PROFILLER } from '../servis/denemeHafta';
import type { GunHali, HaftamBilgisi, OgrenciHaftasi, ProgramGorevi } from '../servis';
import { farkYazisi, gorevleriTasi, gunDegistir, gunSec, haftaSinirlari, hazirGunler, kartCikar, kartYazisi, kocaDusen, sureYazisi, toplam, uygula } from './mantik';

const ELIF = [1, 3, 5];
const elif = hazirGunler(ELIF);
const bos = hazirGunler([]);
const irmak = bos.map((x, g): GunHali => (g === 2 ? 'az' : x));
const { sinir } = PROFILLER['elif.n27'];
const ata = (gunler: GunHali[], d: Partial<Record<number, GunHali>>) => gunler.map((x, g) => d[g] ?? x);

describe('günlük sınır', () => {
  // 1 Ocak cuma tatil.
  const say = (id: string, gunler: GunHali[], tatiller: number[]) => haftaSinirlari(PROFILLER[id].sinir, { gunler, tatiller });
  it('karardaki haftaları verir', () => {
    expect(say('elif.n27', elif, [4])).toEqual([3, 2, 3, 2, 0, 2, 0]);
    expect(toplam(say('elif.n27', bos, []))).toBe(18);
    expect(toplam(say('kerem.a27', bos, [4]))).toBe(15);
    expect(say('irmak.y27', irmak, [4])).toEqual([6, 6, 3, 6, 0, 6, 0]);
    expect(toplam(say('irmak.y27', bos, []))).toBe(36);
  });
  it('süreyi yazar', () => expect([sureYazisi(240), sureYazisi(80), sureYazisi(40)]).toEqual(['yaklaşık 4 saat', 'yaklaşık 1 saat 20 dk', 'yaklaşık 40 dk']));
});

describe('dinlenme günü', () => {
  it('pazar dolunca cumartesiye geçer, pazar boşalınca döner', () => {
    const a = gunSec({ gunler: bos }, 6, 'calisir', 0, [])!;
    expect([a.dinlenme, a.gunler[5], a.gunler[6]]).toEqual([5, 'dinlenme', 'calisir']);
    const b = gunSec(a, 6, 'calisamaz', 0, [])!;
    expect([b.dinlenme, b.gunler]).toEqual([6, bos]);
  });
  it('uygun gün kalmadıysa değiştirmez', () => {
    const dolu = ata(elif, { 0: 'dershane', 2: 'dershane', 4: 'dershane' });
    expect(gunSec({ gunler: dolu }, 6, 'dershane', 0, [])).toBeNull();
  });
  it('geçen güne ve tatile taşınmaz', () => {
    expect(gunSec({ gunler: bos }, 6, 'calisir', 4, [5])!.dinlenme).toBe(4);
    expect(gunSec({ gunler: bos }, 6, 'calisir', 5, [5])).toBeNull();
  });
});

const g = (id: string, gun: number, is: ProgramGorevi['is'] = 'test', konu = id): ProgramGorevi => ({ id, gun, ders: 'Fen', konu, is, no: 1, soru: 12 });

describe('görevleri taşıma', () => {
  it('ilk uygun güne geçer, başlanan kalır', () => {
    const t = gorevleriTasi([g('a', 1), g('b', 1), g('c', 2)], [], [3, 1, 1, 2, 0, 0, 0], 1, (x) => x.id === 'b');
    expect(t.gorevler.find((x) => x.id === 'a')?.gun).toBe(3);
    expect(t.gorevler.find((x) => x.id === 'b')?.gun).toBe(1);
  });
  it('test, konusunun notundan önceye düşmez; notu sığmazsa o da bekler', () => {
    const l = [g('not', 1, 'not', 'Basınç'), g('test', 2, 'test', 'Basınç')];
    const kay = gorevleriTasi(l, [], [0, 0, 1, 2, 0, 0, 0], 1, () => false);
    expect(kay.gorevler.map((x) => [x.id, x.gun])).toEqual([['not', 3], ['test', 3]]);
    const yok = gorevleriTasi(l, [], [0, 0, 0, 0, 0, 0, 0], 1, () => false);
    expect([yok.gorevler.length, yok.sigmayan.length]).toEqual([0, 2]);
  });
  it('sığmayan, yer açılınca döner', () => {
    const t = gorevleriTasi([], [g('a', 1)], [0, 0, 3, 0, 0, 0, 0], 1, () => false);
    expect([t.gorevler[0].gun, t.sigmayan.length, t.tasinan[0].geri]).toEqual([2, 0, true]);
  });
});

const hafta = (d: Partial<OgrenciHaftasi> = {}): OgrenciHaftasi => ({ hafta: '2026-12-28', gunler: elif, kocunGunleri: [], tatiller: [4], ilkGun: 0, sigmayan: [], baslayan: [], ...d });

describe('gün değiştirme', () => {
  const h = hafta({ ilkGun: 1, kocunGunleri: [2], gorevler: [g('Basınç', 2), g('DNA', 3)] });
  it('görevi taşır, ne olduğunu söyler', () => {
    const s = gunDegistir(sinir, h, 2, 'calisamaz');
    expect(s.mesaj).toBe('Çarşamba boş günün oldu. Basınç testi salıya geçti.');
    expect(s.hafta.kocunGunleri).toEqual([]);
    expect(s.hafta.once?.gorevler).toBe(h.gorevler);
  });
  it('geçen gün ve tatil değişmez', () => {
    expect(gunDegistir(sinir, h, 0, 'az').hafta).toBe(h);
    expect(gunDegistir(sinir, h, 4, 'az').hafta).toBe(h);
  });
});

describe('öğrencinin işi', () => {
  const v: HaftamBilgisi = { tarih: '2026-12-30', sinif: '', sinifYanlis: false, ilkKez: false, dersProgrami: true, sinir, kart: true, kitapYok: [], bu: hafta({ gorevler: [g('a', 3)], ilkGun: 3 }), gelecek: hafta({ hafta: '2027-01-04', tatiller: [] }) };
  it('yanıt kartı kapatır, geri al günü döndürür', () => {
    const y = uygula(v, { tur: 'yanit', hafta: '2027-01-04', yanit: 'boyle', gunler: bos });
    expect([y.kart, y.gelecek.yanit, y.gelecek.gunler]).toEqual([false, 'boyle', bos]);
    const d = uygula(v, { tur: 'gun', hafta: '2026-12-28', gun: 3, hal: 'calisamaz' });
    expect(d.bu.gorevler![0].gun).toBe(5);
    expect(uygula(d, { tur: 'geriAl', hafta: '2026-12-28' }).bu.gorevler![0].gun).toBe(3);
  });
  it('programı gelmiş haftanın günlerini geç gelen yanıt bozmaz', () => {
    expect(uygula(v, { tur: 'yanit', hafta: '2026-12-28', yanit: 'boyle', gunler: bos })).toBe(v);
  });
});

it('haftalık kart çarşamba çıkar, günleri düz dershanesiz öğrenciye çıkmaz', () => {
  expect([1, 2, 6].map((x) => kartCikar(x, true, elif, {}))).toEqual([false, true, true]);
  expect([kartCikar(3, false, bos, {}), kartCikar(3, false, irmak, {}), kartCikar(3, true, elif, { yanit: 'ayni' })]).toEqual([false, true, false]);
  expect(kartYazisi(elif)).toBe('Dershane: salı, perşembe, cumartesi.');
  expect(kartYazisi(irmak)).toBe('Dershane yok. Az çalışırım: çarşamba.');
  expect(farkYazisi(elif, ata(elif, { 1: 'calisir' }))).toBe('Salı: Dershane → Çalışır');
});

it('iki hafta dershanesiz ya da çok "Çalışamam" koça düşer', () => {
  const uc = ata(bos, { 0: 'calisamaz', 1: 'calisamaz', 2: 'calisamaz' });
  const dort = ata(uc, { 3: 'calisamaz' });
  expect(kocaDusen(ELIF, bos, bos)).toBe('dershane');
  expect(kocaDusen(ELIF, elif, bos)).toBeNull();
  // Dershane günü çalışamamak dershaneyi bırakmak değildir.
  expect(kocaDusen(ELIF, ata(bos, { 1: 'calisamaz' }), bos)).toBeNull();
  expect(kocaDusen([], bos, bos)).toBeNull();
  expect([kocaDusen([], bos, uc), kocaDusen([], uc, uc), kocaDusen([], bos, dort)]).toEqual([null, 'calisamaz', 'calisamaz']);
});
