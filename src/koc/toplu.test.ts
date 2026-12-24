import { describe, expect, it } from 'vitest';
import type { TopluGorevi, TopluOgrencisi } from '../servis';
import { beklenir, gecikmeYazisi, soruMesaji, sorulmaYazisi, topluOzeti } from './toplu';

const g = (n: number, eksik: TopluGorevi['eksik']): TopluGorevi => ({ id: 'g' + n, gun: '2026-12-2' + n, ders: 'Fen', konu: 'Basınç', soru: 12, eksik });
const o = (isler: TopluGorevi[], soruldu?: string): TopluOgrencisi => ({ id: 'e', ad: 'Elif Naz', sinif: '8/A', isler, soruldu });

describe('toplu işler', () => {
  it('mesaj yalnız eksik olanı sorar, uzun listeyi keser', () => {
    expect(soruMesaji(o([g(1, 'sonuc')]))).toBe('Merhaba Elif Naz.\n\nBunların doğru ve yanlış sayısını yazar mısın?\n- 21 Aralık: Fen, Basınç, 12 soru');
    const uzun = soruMesaji(o([1, 2, 3, 4, 5, 6].map((n) => g(n, 'isaret'))));
    expect(uzun).toContain('ve 2 görev daha');
    expect(uzun).not.toContain('yanlış');
  });
  it('sorulan öğrenci 2 iş günü beklenir, hafta sonu sayılmaz', () => {
    expect(beklenir(o([]), '2026-12-28')).toBe(false);
    expect(beklenir(o([], '2026-12-25'), '2026-12-28')).toBe(true);
    expect(beklenir(o([], '2026-12-25'), '2026-12-29')).toBe(false);
    expect(beklenir(o([], '2026-12-25'), '2026-12-29', ['2026-12-28'])).toBe(true);
    expect(sorulmaYazisi('2026-12-27', '2026-12-28')).toBe('Dün soruldu');
  });
  it('süre yazısı ve özet', () => {
    expect(gecikmeYazisi('2026-12-20', '2026-12-24')).toContain('Gecikti');
    expect(gecikmeYazisi('2026-12-24', '2026-12-24')).toBe('Bugün son gün.');
    expect(topluOzeti({ isaretsiz: 2, sonucsuz: 0, aciklama: 1, kitap: 0, kamp: 0 })).toEqual([{ n: 2, ad: 'işaretsiz görev' }, { n: 1, ad: 'veli açıklama bekliyor' }]);
  });
});
