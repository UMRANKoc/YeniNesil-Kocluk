import { describe, expect, it } from 'vitest';
import type { Hesap, RandevuIsi } from '../servis';
import { guncelle, ornekRandevular, RANDEVU_AYARI as A, randevuUygula, randevuVer, type RandevuKaydi } from '../servis/denemeRandevu';
import { acilisSaati, baslangic, doluluk, ogrenciKartlari, hakVar, katilim, odaAdresi, tasimaOnerisi, yerleriBol } from './mantik';

const an = (s: string) => Date.parse(`${s.replace(' ', 'T')}:00+03:00`);
const SIMDI = an('2026-12-24 11:00');
const KOC: Hesap = { kullaniciAdi: 'deniz.koc', rol: 'koc' };
const KEREM: Hesap = { kullaniciAdi: 'kerem.a27', rol: 'ogrenci' };
const ELIF: Hesap = { kullaniciAdi: 'elif.n27', rol: 'ogrenci' };
const VELI: Hesap = { kullaniciAdi: 'derya.v27', rol: 'veli' };
const yap = (k: RandevuKaydi, is: RandevuIsi, h: Hesap, simdi = SIMDI) => randevuUygula(k, is, h, simdi, ['kerem.a27']);
const bul = (k: RandevuKaydi | null, id: string) => k!.randevular.find((r) => r.id === id)!;
const yerler = (k: RandevuKaydi | null) => k!.yerler.map((y) => y.id);
const temel = ornekRandevular(SIMDI);

describe('görüşme adresi', () => {
  it('yalnız Meet ve Zoom geçer, https eklenir', () => {
    expect(odaAdresi(' meet.google.com/abc-defg-hij ')).toBe('https://meet.google.com/abc-defg-hij');
    expect(odaAdresi('http://us02web.zoom.us/j/123?pwd=a')).toBe('https://us02web.zoom.us/j/123?pwd=a');
    for (const x of ['', 'yok', 'https://meet.google.com/', 'https://zoom.us.ornek.com/j/1', 'javascript:alert(1)', 'https://ornek.com/meet.google.com/a']) expect(odaAdresi(x)).toBeNull();
  });
});

describe('kurallar', () => {
  it('katılma düğmesi 15 dakika önce açılır, bitişten 10 dakika sonra kapanır', () => {
    const r = bul(temel, 'gorusme-kerem');
    expect(acilisSaati(A, r)).toBe('19.15');
    expect(['19:14', '19:15', '19:55', '19:56'].map((s) => katilim(A, r, an('2026-12-24 ' + s)))).toEqual(['erken', 'acik', 'acik', 'bitti']);
  });

  it('yer açarken dolu saatin üstüne binmez, 21.00’i geçmez', () => {
    expect(yerleriBol(A, '18.00', '19.30', ['18.30'])).toEqual({ yeni: ['18.00', '18.50', '19.10'], atlanan: ['18.30'] });
    expect(yerleriBol(A, '19.00', '20.00', ['19.30']).yeni).toEqual(['19.00']);
    expect(yerleriBol(A, '20.20', '22.00', []).yeni).toEqual(['20.20', '20.40']);
  });

  it('tatil önerisi boş yerlerden kurulur, yetmezse kimin açıkta kaldığını söyler', () => {
    const t = temel.randevular.filter((r) => r.id.startsWith('tatil-'));
    expect(t.map((r) => r.tarih)).toEqual(Array(6).fill('2027-01-01'));
    const { oneriler, acikta } = tasimaOnerisi(temel.yerler, t);
    expect(oneriler.map((o) => o.yer.id)).toEqual(['2026-12-28 16.30', '2026-12-28 16.50', '2026-12-29 15.10', '2026-12-29 15.30', '2026-12-30 15.10', '2026-12-30 15.30']);
    expect(acikta).toEqual([]);
    expect(tasimaOnerisi(temel.yerler.slice(0, 3), t).acikta.map((r) => r.ogrenci)).toEqual(['Özgür', 'Nehir', 'Doruk']);
  });

  it('haftanın doluluğu: 48 yerin 35’i', () => {
    const d = doluluk(randevuVer(temel, KOC, SIMDI, [], ''));
    expect(d).toMatchObject({ bas: '2026-12-28', son: '2026-12-31', dolu: 35, hepsi: 48 });
    expect(d.satirlar.map((s) => `${s.dolu}/${s.hepsi}`)).toEqual(['24/24', '3/12', '5/7', '3/5']);
  });

  it('iptal edilen haftalık görüşmenin kartı durur, haftaya olan ayrıca yazmaz', () => {
    const kartlar = (k: RandevuKaydi) => ogrenciKartlari(A, randevuVer(k, KEREM, SIMDI, [], '').randevular, SIMDI).map((r) => r.id + ' ' + r.durum);
    expect(kartlar(temel)).toEqual(['gorusme-kerem var']);
    expect(kartlar(yap(temel, { tur: 'iptal', id: 'gorusme-kerem' }, KEREM)!)).toEqual(['gorusme-kerem iptal']);
  });

  it('sabit saat dışında bir randevu hakkı vardır', () => {
    const kerem = temel.randevular.filter((r) => r.ogrenciId === 'kerem.a27');
    expect(hakVar(A, kerem, SIMDI, false)).toBe(true);
    const iki = yap(temel, { tur: 'al', id: 'a', yer: '2026-12-29 17.10' }, KEREM)!;
    expect(yap(iki, { tur: 'al', id: 'b', yer: '2026-12-30 16.50' }, KEREM)).toBeNull();
  });
});

describe('sunucu', () => {
  it('kapılan saat ikinci kişiye verilmez', () => {
    const k = yap(temel, { tur: 'al', id: 'a', yer: '2026-12-29 17.10' }, KEREM)!;
    expect(yerler(k)).not.toContain('2026-12-29 17.10');
    expect(yap(k, { tur: 'degistir', id: 'elif-randevu', yer: '2026-12-29 17.10' }, ELIF)).toBeNull();
  });

  it('öğrenci başkasının ya da kendine açılmamış yeri alamaz', () => {
    expect(yap(temel, { tur: 'al', id: 'a', yer: '2026-12-28 16.30' }, KEREM)).toBeNull();
    expect(yap(temel, { tur: 'iptal', id: 'elif-randevu' }, KEREM)).toBeNull();
    expect(yap(temel, { tur: 'iptal', id: 'gorusme-kerem' }, VELI)).toBeNull();
    expect(yap(temel, { tur: 'al', id: 'a', yer: '2026-12-28 18.10', cocuk: 'elif.n27', katilan: 'veli' }, VELI)).toBeNull();
  });

  it('saat değişince konu kalır, eski saat geri alınır', () => {
    let k = yap(temel, { tur: 'al', id: 'a', yer: '2026-12-29 17.10', konu: 'Programım' }, KEREM)!;
    k = yap(k, { tur: 'degistir', id: 'a', yer: '2026-12-30 16.50' }, KEREM)!;
    expect(bul(k, 'a')).toMatchObject({ konu: 'Programım', saat: '16.50' });
    expect(yerler(k)).toContain('2026-12-29 17.10');
    k = yap(k, { tur: 'geriAl', id: 'a' }, KEREM)!;
    expect(bul(k, 'a').saat).toBe('17.10');
    expect(yerler(k)).toContain('2026-12-30 16.50');
    expect(yerler(k)).not.toContain('2026-12-29 17.10');
  });

  it('2 saatten az kala boşalan yer yeniden açılmaz', () => {
    const iptal = (simdi: number) => yerler(yap(temel, { tur: 'iptal', id: 'gorusme-kerem' }, KEREM, simdi));
    expect(iptal(an('2026-12-24 17:00'))).toContain('2026-12-24 19.30');
    expect(iptal(an('2026-12-24 18:00'))).not.toContain('2026-12-24 19.30');
  });

  it('davet 24 saat yer tutar, "Şimdi istemiyorum" yeri hemen açar', () => {
    const k = yap(temel, { tur: 'davet', id: 'd', yer: '2026-12-30 15.10', ogrenciId: 'kerem.a27', konu: 'Denemelerin' }, KOC)!;
    expect(guncelle(k, SIMDI + 24 * 3_600_000)).toBe(k);
    const gecti = guncelle(k, SIMDI + 25 * 3_600_000);
    expect(bul(gecti, 'd').durum).toBe('dustu');
    expect(yerler(gecti)).toContain('2026-12-30 15.10');
    expect(yerler(yap(k, { tur: 'yanit', id: 'd', yanit: 'istemiyorum' }, KEREM))).toContain('2026-12-30 15.10');
  });

  it('veliye konu, not, davet ve "rahat konuşamıyorum" gitmez', () => {
    let k = yap(temel, { tur: 'al', id: 'a', yer: '2026-12-29 17.10', konu: 'Özel konuşmak istiyorum' }, KEREM)!;
    k = yap(k, { tur: 'davet', id: 'd', yer: '2026-12-30 15.10', ogrenciId: 'kerem.a27', konu: 'Denemelerin' }, KOC)!;
    k = yap(k, { tur: 'yardim', id: 'gorusme-kerem', ne: 'rahat' }, KEREM)!;
    const v = JSON.stringify(randevuVer(k, VELI, SIMDI, [{ id: 'kerem.a27', ad: 'Kerem', sinif: '8. sınıf' }], '0500'));
    expect(v).toContain('17.10');
    for (const gizli of ['Özel', 'Denemelerin', 'rahat', 'Kareköklü', '0500', 'elif']) expect(v).not.toContain(gizli);
  });

  it('koçun iptali öğrenciye bir dakika sonra gider, o ana dek geri alınır', () => {
    const k = yap(temel, { tur: 'iptal', id: 'gorusme-kerem' }, KOC)!;
    const gordugu = (simdi: number) => randevuVer(k, KEREM, simdi, [], '').randevular.find((r) => r.id === 'gorusme-kerem')!.durum;
    expect([gordugu(SIMDI + 30_000), gordugu(SIMDI + 61_000)]).toEqual(['var', 'kocIptal']);
    expect(bul(yap(k, { tur: 'geriAl', id: 'gorusme-kerem' }, KOC), 'gorusme-kerem').durum).toBe('var');
  });

  it('öğrenci koçun iptalini geri alamaz', () => {
    const k = yap(temel, { tur: 'iptal', id: 'gorusme-kerem' }, KOC)!;
    expect(yap(k, { tur: 'geriAl', id: 'gorusme-kerem' }, KEREM)).toBeNull();
    expect(bul(yap(k, { tur: 'degistir', id: 'gorusme-kerem', yer: '2026-12-29 17.10' }, KEREM), 'gorusme-kerem')).toMatchObject({ durum: 'var', saat: '17.10' });
  });

  it('tatil önerisi yanıtsız kalırsa görüşme yine taşınmayı bekler', () => {
    const { oneriler } = tasimaOnerisi(temel.yerler, temel.randevular.filter((r) => r.tarih === '2027-01-01'));
    const k = yap(temel, { tur: 'tasi', oneriler: oneriler.map((o) => ({ id: o.r.id, yer: o.yer.id })) }, KOC)!;
    expect(bul(k, 'tatil-yagmur')).toMatchObject({ durum: 'davet', tarih: '2026-12-28', saat: '16.30' });
    const gecti = guncelle(k, SIMDI + 25 * 3_600_000);
    expect(bul(gecti, 'tatil-yagmur')).toMatchObject({ durum: 'var', tarih: '2027-01-01' });
    expect(yerler(gecti)).toContain('2026-12-28 16.30');
  });

  it('dershaneliye ders saatine denk gelen yer gösterilmez', () => {
    expect(randevuVer(temel, ELIF, SIMDI, [], '').yerler.map((y) => y.id)).toEqual(['2026-12-30 16.50']);
    expect(randevuVer(temel, KEREM, SIMDI, [], '').yerler.every((y) => baslangic(y) > SIMDI)).toBe(true);
  });
});
