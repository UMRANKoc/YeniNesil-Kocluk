import { describe, expect, it } from 'vitest';
import { programTemeli } from '../servis/denemeProgram';
import type { GunHali, ProgramTaslagi } from '../servis';
import { asanGun, dakika, farkliUygula, gonderEngeli, gorevSil, ilkBosGun, nedenYazisi, onerilenSayi, oneriKur, otomatikGerekce, sinir, siradaki, siraHatasi, tavan, yeniTaslak } from './mantik';

const elif = programTemeli('elif.n27', '2026-12-24');
const kerem = programTemeli('kerem.a27', '2026-12-24');
const gunler = (t: ProgramTaslagi) => [0, 1, 2, 3, 4, 5, 6].map((g) => t.gorevler.filter((x) => x.gun === g).map((x) => x.id).sort().join(''));
const karar = (t: ProgramTaslagi) => ({ ...t, kararVerildi: true, gorevler: [...t.gorevler, elif.bekleyen!.gorev] });

describe('öneri', () => {
  it('karardaki örnek haftayı kurar', () => {
    const e = yeniTaslak(elif);
    expect([tavan(elif, e), onerilenSayi(elif, e)]).toEqual([12, 9]);
    // Karar bekleyen işe yer ayrılır.
    expect(gunler(e)).toEqual(['ef', 'a', 'hij', 'b', '', 'c', '']);
    expect(ilkBosGun(elif, e)).toBe(0);
    const tam = karar(e);
    expect(tam.gorevler.reduce((n, x) => n + dakika(elif, x), 0)).toBe(175);
    const k = yeniTaslak(kerem);
    expect([tavan(kerem, k), onerilenSayi(kerem, k)]).toEqual([15, 9]);
    expect(gunler(k)).toEqual(['p1v2', 'o1t2', 'o2u', 'p2v3', '', 't3', '']);
  });

  it('kayıt azsa başlangıç yükünü, eksiksiz haftadan sonra bir fazlasını önerir', () => {
    const t = yeniTaslak(kerem);
    expect(onerilenSayi({ ...kerem, son2Hafta: { verilen: 3, yapilan: 3 } }, t)).toBe(10);
    expect(onerilenSayi({ ...kerem, son7GunEksiksiz: true }, t)).toBe(10);
    expect(onerilenSayi({ ...kerem, son2Hafta: { verilen: 20, yapilan: 1 } }, t)).toBe(4);
  });

  it('yenilenince elle konan kalır, silinen geri gelmez', () => {
    const e = yeniTaslak(elif);
    const t = { ...gorevSil(e, 'f').taslak, gorevler: gorevSil(e, 'f').taslak.gorevler.map((x) => (x.id === 'h' ? { ...x, gun: 0, elle: true } : x)) };
    const yeni = oneriKur(elif, t);
    expect(yeni.find((x) => x.id === 'h')?.gun).toBe(0);
    expect(yeni.some((x) => x.id === 'f')).toBe(false);
  });

  it('geçen güne görev koymaz', () => {
    const b = { ...kerem, ilkGun: 2 };
    expect(yeniTaslak(b).gorevler.every((x) => x.gun >= 2)).toBe(true);
  });
});

describe('sınır', () => {
  it('ders günü 2, öbür günler 3; az çalışılan gün yarısı', () => {
    const t = yeniTaslak(elif);
    expect([0, 1, 5, 6].map((g) => sinir(elif, t, g))).toEqual([3, 2, 2, 0]);
    expect(sinir(elif, { ...t, gunler: t.gunler.map((x, g) => (g ? x : 'az')) }, 0)).toBe(1);
  });

  it('"Az çalışır" haftayı büyütmez, dershane yoksa sınır çıkar', () => {
    const t = karar(yeniTaslak(elif));
    const uygula = (g: number, hal: GunHali) => farkliUygula(elif, t, g, hal)!.taslak;
    const y = uygula(2, 'az');
    expect(y.gorevler.filter((x) => x.gun === 2).length).toBe(1);
    expect(y.gorevler.length).toBeLessThanOrEqual(t.gorevler.length);
    expect(sinir(elif, uygula(1, 'calisir'), 1)).toBe(3);
    const d = uygula(2, 'dinlenme');
    expect([sinir(elif, d, 2), sinir(elif, d, 6)]).toEqual([0, 3]);
  });

  it('gönderme, karar verilmeden ve sınır aşılınca durur', () => {
    const t = yeniTaslak(elif);
    expect(gonderEngeli(elif, t)).toBe('Önce karar ver: Fiilimsiler, kalan 5 soru');
    expect(gonderEngeli(elif, karar(t))).toBe('');
    const fazla = { ...karar(t), gunler: t.gunler.map((x, g): GunHali => (g === 2 ? 'az' : x)) };
    expect(gonderEngeli(elif, fazla)).toBe('Çarşamba 3/1. Birini taşı ya da sil.');
    expect(asanGun({ ...elif, baslayan: ['h', 'i', 'j'] }, fazla)).toBeUndefined();
    expect(gonderEngeli(elif, { ...t, kararVerildi: true, gorevler: [] })).toContain('görev yok');
  });
});

it('gönderilmiş haftada geçen gün kilitlenir, taslakta taşınması istenir', () => {
  const t = karar(yeniTaslak(elif));
  const sali = { ...elif, ilkGun: 1 };
  expect(gonderEngeli(sali, t)).toBe('Pazartesi geçti. Görevlerini taşı ya da sil.');
  const gonderilmis = { ...sali, gonderim: { zaman: '2026-12-28T06:00:00Z', geriAlinir: false } };
  expect(asanGun(gonderilmis, t)).toBeUndefined();
  expect(oneriKur(gonderilmis, t).filter((x) => x.gun === 0).length).toBe(3);
});

describe('sıra', () => {
  const t = yeniTaslak(kerem);
  const tasi = (id: string, gun: number) => siraHatasi(t.gorevler, { ...t.gorevler.find((x) => x.id === id)!, gun });
  it('test konusundan, video öncekinden önce gelmez', () => {
    expect(tasi('t3', 2)).toContain('Perşembe ya da sonrasını seç');
    expect(tasi('v2', 2)).toContain('Önce testi taşı');
    expect(tasi('v3', 0)).toBe('');
    expect(siraHatasi(t.gorevler, { id: 'x', gun: 0, ders: 'Fen', konu: 'Basınç', is: 'test', no: 2, soru: 12 })).toContain('salı günü öğrenecek');
  });
  it('konu silinince testi de çıkar', () => {
    const s = gorevSil(t, 'v2');
    expect([s.testiDe, s.taslak.gorevler.some((x) => x.id === 't2')]).toEqual([true, false]);
  });
  it('programdaki test yeniden önerilmez', () => {
    const k = kerem.konular.Matematik[0];
    expect([siradaki(t, k, 'test'), siradaki(t, k, 'test', 4), siradaki(t, k, 'video')]).toEqual([4, 5, 4]);
  });
});

it('yazılar güne uyar', () => {
  const t = yeniTaslak(elif);
  const a = t.gorevler.find((x) => x.id === 'a')!;
  expect([1, 2, 3, 0].map((gun) => nedenYazisi(t, { ...a, gun }))).toEqual(['Bugünkü dersin tekrarı', 'Dünkü dersin tekrarı', 'Salı dersinin tekrarı', 'Salı dersine hazırlık']);
  // Veli de okur: öğrencinin günleri yazmaz.
  expect(otomatikGerekce(elif)).toBe('Kareköklü İfadeler sürüyor. Cuma tatil.');
});
