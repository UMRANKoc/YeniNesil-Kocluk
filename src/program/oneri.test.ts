import { describe, expect, it } from 'vitest';
import type { GunHali, KonuBilgisi } from '../servis';
import { DERSTE, DEVAM, EKSIK, oneriAdaylari, TAKVIM, type OneriGirdisi } from './oneri';

const D: GunHali[] = ['calisir', 'dershane', 'calisir', 'dershane', 'calisir', 'calisir', 'dinlenme'];
const C: GunHali[] = D.map((x) => (x === 'dershane' ? 'calisir' : x));
const k = (ad: string, siradakiTest = 1, sonTest = 5): KonuBilgisi => ({ ad, kitap: 'Örnek', siradakiTest, soru: 12, sonTest });
const temel: OneriGirdisi = { gunler: D, dersler: { 1: ['Türkçe'], 3: ['Matematik'] }, konular: { Matematik: [k('Üslü', 3), k('Çarpanlar')], Türkçe: [k('Paragraf', 6)] }, takvim: [], eksikler: [], calisilan: [] };
const yaz = (g: Partial<OneriGirdisi>) => oneriAdaylari({ ...temel, ...g }).map((x) => `${x.gun} ${x.is} ${x.konu}${x.no ? ' ' + x.no : ''}`);

describe('öneri kaynağı', () => {
  it('dershane gününe o dersin son konusundan test, konu bilinmiyorsa not koyar', () => {
    expect(yaz({ calisilan: [{ ders: 'Matematik', konu: 'Üslü' }] })).toEqual([`1 not ${DERSTE}`, '3 test Üslü 3', '0 test Üslü 4', '1 test Üslü 5']);
  });
  it('kitabındaki testler bittiyse not koyar, olmayan testi önermez', () => {
    expect(yaz({ dersler: { 1: ['Türkçe'] }, takvim: [{ ders: 'Türkçe', konu: 'Paragraf' }] })).toEqual(['1 not Paragraf']);
  });
  it('dershaneye gidilmeyen hafta ders tekrarı koymaz, takvimdeki yeni konuyu önce öğretir', () => {
    const l = oneriAdaylari({ ...temel, gunler: C, takvim: [{ ders: 'Matematik', konu: 'Çarpanlar' }] });
    expect(l.map((x) => [x.is, x.gun, x.neden])).toEqual([['ogren', 1, TAKVIM], ['test', 2, 'Öğrendiğin konunun testi']]);
    expect(l[1].once).toBe(l[0].id);
  });
  it('dershaneye giden öğrencide yeni konuyu takvim açmaz', () => {
    expect(yaz({ dersler: {}, takvim: [{ ders: 'Matematik', konu: 'Çarpanlar' }] })).toEqual([]);
  });
  it('denemede eksik çıkan konu en çok üçtür ve aynı test iki kez önerilmez', () => {
    const l = oneriAdaylari({ ...temel, dersler: {}, eksikler: [{ ders: 'Matematik', konu: 'Üslü' }, { ders: 'Matematik', konu: 'Çarpanlar' }], calisilan: [{ ders: 'Matematik', konu: 'Üslü' }] });
    expect(l.filter((x) => x.neden === EKSIK).map((x) => x.is)).toEqual(['test', 'ogren']);
    expect(l.filter((x) => x.neden === DEVAM).map((x) => x.no)).toEqual([4, 5]);
    expect(new Set(l.map((x) => x.id)).size).toBe(l.length);
  });
});
