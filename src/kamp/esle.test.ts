import { describe, expect, it } from 'vitest';
import { LISTELER } from '../servis/denemeKamp';
import { videolariEsle, type GelenVideo } from './esle';
import { bosEkleme, dersi, kampKonulari, secilebilir, secilenler, type Ekleme } from './mantik';

const KONULAR = [
  ...['Üslü İfadeler', 'Kareköklü İfadeler', 'Çarpanlar ve Katlar', 'Eşlik ve Benzerlik'].map((ad) => ({ ders: 'Matematik', ad })),
  ...['Basınç', 'DNA ve Genetik Kod', 'Mevsimler ve İklim'].map((ad) => ({ ders: 'Fen', ad })),
];
const v = (id: string, baslik: string, ek: Partial<GelenVideo> = {}): GelenVideo => ({ id, baslik, sn: 900, gomulebilir: true, cocuk: false, ...ek });
const esle = (videolar: GelenVideo[], ad = 'Kamp') => videolariEsle({ ad, kanal: 'Örnek', videolar }, KONULAR);

describe('başlıktan konu', () => {
  it('ek almış ve büyük yazılmış konu adını tanır, sırasını sayar', () => {
    const l = esle([v('a', 'ÜSLÜ İFADELER 1'), v('b', '8. Sınıf Üslü İfadelerde Çarpma', { cocuk: true }), v('c', 'Kareköklü İfadeler', { gomulebilir: false }), v('d', 'Merhaba')]);
    expect(l.ders).toBe('Matematik');
    expect(l.videolar).toEqual([{ id: 'a', konu: 'Üslü İfadeler', no: 1, dk: 15 }, { id: 'b', konu: 'Üslü İfadeler', no: 2, dk: 15, izleme: 'cocuk' }, { id: 'c', konu: 'Kareköklü İfadeler', no: 1, dk: 15, izleme: 'youtube' }]);
    expect(l.konusuz).toEqual([{ id: 'd', ad: 'Merhaba', dk: 15 }]);
  });
  it('iki konu birden geçiyorsa koça sorar', () => {
    expect(esle([v('a', 'Üslü İfadeler'), v('b', 'Üslü İfadeler ve Çarpanlar Katlar tekrar')]).konusuz.map((x) => x.id)).toEqual(['b']);
  });
  it('listenin dersi dışındaki konuyu bağlamaz', () => {
    const l = esle([v('a', 'Basınç 1'), v('b', 'Sıvı Basıncı'), v('c', 'Üslü İfadeler')]);
    expect([l.ders, l.videolar.map((x) => x.konu), l.konusuz.map((x) => x.id)]).toEqual(['Fen', ['Basınç', 'Basınç'], ['c']]);
  });
  it('koçun önceki kararı başlıktan önce gelir', () => {
    expect(esle([v('a', 'Hiç benzemez', { ders: 'Fen', konu: 'Basınç' })]).videolar[0].konu).toBe('Basınç');
  });
  it('ders anlaşılmazsa koç bütün konulardan seçer, dersi seçtiği konu belirler', () => {
    const l = esle([v('a', 'Tanıtım'), v('b', 'Çözüm')]);
    expect(l.ders).toBe('');
    let e: Ekleme = { ...bosEkleme(), liste: l };
    expect(secilebilir(e)).toHaveLength(KONULAR.length);
    e = { ...e, kararlar: { a: 'Basınç', b: null }, secili: ['a'] };
    expect([dersi(e), kampKonulari(e), secilebilir(e).length]).toEqual(['Fen', ['Basınç'], 3]);
    expect(secilenler(e)).toEqual([{ id: 'a', konu: 'Basınç', no: 1, dk: 15 }]);
  });
  it('hazır listede seçilebilecek konular listedekilerdir', () => {
    expect(secilebilir({ ...bosEkleme(), liste: LISTELER.fen }).map((x) => x.ad)).toContain('Basınç');
  });
});
