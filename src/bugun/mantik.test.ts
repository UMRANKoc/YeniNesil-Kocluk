import { describe, expect, it } from 'vitest';
import { HESAPLAR } from '../servis/denemeVerisi';
import { sonucHesapla } from '../ortak/Sonuc';
import { durumYazisi, gunSonu, gunuOzetle } from './mantik';

const elif = HESAPLAR['elif.n27'].program!;
const kerem = HESAPLAR['kerem.a27'].program!;
const ozet = (p: typeof kerem, i: Parameters<typeof gunuOzetle>[1], one: string | null = null) => gunuOzetle(p.gorevler, i, one);

describe('günün sırası', () => {
  it('videonun testi, "Anladım" denene dek açılmaz', () => {
    expect(ozet(kerem, {}).simdi?.id).toBe('v');
    expect(ozet(kerem, {}, 'm').simdi?.id).toBe('v');
    expect(ozet(kerem, { v: { durum: 'yapildi' } }).simdi?.id).toBe('t');
    expect(ozet(kerem, { v: { durum: 'yapildi', anladi: true } }).simdi?.id).toBe('m');
  });

  it('videoda takılınca test koça geçer, sıradaki görev açılır', () => {
    const o = ozet(kerem, { v: { durum: 'yapildi', takildi: true } });
    expect(o.simdi?.id).toBe('t');
    expect(o.kocta.map((g) => g.id)).toEqual(['m']);
    expect(o.sonra).toEqual([]);
    expect(o.sayac).toBe('1 bitti, 1 kaldı, 1 koçunda.');
  });

  it('öne alınan görev karta geçer', () => {
    expect(ozet(elif, {}, 'f').simdi?.id).toBe('f');
  });

  it('dershanede çözülen testin sonucu eksik sayılmaz', () => {
    expect(ozet(elif, { m: { durum: 'yapildi' } }).sayac).toBe('1 bitti, 1 kaldı. 1 testin sonucu eksik.');
    expect(ozet(elif, { m: { durum: 'yapildi', dershane: true } }).sayac).toBe('1 bitti, 1 kaldı.');
  });
});

describe('gün sonu', () => {
  const bitti = { m: { durum: 'yapildi', yanlis: 2, bos: 1 }, f: { durum: 'yapildi' } } as const;
  it('iş kalmadıysa telefonu bıraktırır', () => {
    expect(gunSonu(ozet(elif, bitti), false)).toEqual({ baslik: 'Bugünlük bu kadar.', metin: 'Telefonu bırakabilirsin.' });
  });
  it('görüşme veya eksik sonuç varken bıraktırmaz', () => {
    expect(gunSonu(ozet(elif, bitti), false, '19.30').metin).toContain('19.30');
    expect(gunSonu(ozet(elif, { ...bitti, m: { durum: 'yapildi' } }), false).metin).toBe('1 testin sonucu eksik.');
  });
  it('yarım iş koça kalır', () => {
    expect(gunSonu(ozet(elif, { ...bitti, m: { durum: 'yarim', kac: 7 } }), false)).toEqual({ baslik: 'Bugünü işaretledin.', metin: 'Kalanını koçun planlayacak.' });
  });
});

describe('sonuç girişi', () => {
  it('doğruyu hesaplar, testi aşan sayıyı kabul etmez', () => {
    expect(sonucHesapla(12, { dogru: '9', yanlis: '2' }).sonuc).toEqual({ dogru: 9, yanlis: 2, bos: 1 });
    expect(sonucHesapla(12, { dogru: '12', yanlis: '0' }).sonuc?.bos).toBe(0);
    expect(sonucHesapla(12, { dogru: '10', yanlis: '3' }).hata).toContain('12 soruyu geçiyor');
    expect(sonucHesapla(12, { dogru: '', yanlis: '1' }).hata).toContain('Doğru sayısını yaz');
  });
});

describe('durum yazısı', () => {
  const video = kerem.gorevler[0];
  it('gönderilmeden "koçuna haber verdik" demez', () => {
    expect(durumYazisi(video, { durum: 'yapildi', takildi: true }, true)).toBe('İzlendi, takıldığın yer var. Bağlanınca gönderilecek.');
    expect(durumYazisi(video, { durum: 'yapildi', takildi: true }, false)).toContain('haber verdik');
  });
  it('yarım işte sayıyı yazar', () => {
    expect(durumYazisi(elif.gorevler[0], { durum: 'yarim', kac: 7 }, false)).toBe('12 sorunun 7 tanesi yapıldı. Kalanını koçun planlayacak.');
  });
});
