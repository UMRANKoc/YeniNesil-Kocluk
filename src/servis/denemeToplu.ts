import { gunEkle } from '../ortak/tarih';
import type { TopluGorevi, TopluIsi, TopluVerisi } from './tipler';

/** Koçun bu cihazda yaptıkları. */
export interface TopluKaydi {
  sorulan: Record<string, string>;
  yazilan: string[];
  aciklamalar: Record<string, { ogrenciId: string; yazi: string }>;
}
export const bosToplu = (): TopluKaydi => ({ sorulan: {}, yazilan: [], aciklamalar: {} });

export function topluKur(tarih: string, k: TopluKaydi): Pick<TopluVerisi, 'ogrenciler' | 'aciklamalar'> {
  const g = (id: string, gun: number, ders: string, konu: string, soru: number | undefined, eksik: TopluGorevi['eksik']): TopluGorevi => ({ id, gun: gunEkle(tarih, -gun), ders, konu, soru, eksik });
  return {
    ogrenciler: [
      { id: 'elif.n27', ad: 'Elif Naz', sinif: '8/A', isler: [g('t1', 2, 'Fen', 'Basınç', 12, 'sonuc')] },
      { id: 'kerem.a27', ad: 'Kerem', sinif: '8. sınıf', isler: [g('t2', 3, 'Matematik', 'Üslü İfadeler', 12, 'isaret'), g('t3', 1, 'Türkçe', 'Fiilimsiler', 10, 'isaret'), g('t4', 1, 'Matematik', 'Kareköklü İfadeler', 12, 'sonuc')] },
      { id: 'selin', ad: 'Selin', sinif: '8/A', soruldu: gunEkle(tarih, -1), isler: [g('t5', 4, 'İnkılap Tarihi', 'Ders notu', undefined, 'isaret')] },
      { id: 'umut', ad: 'Umut', sinif: '12/C', isler: [g('t6', 2, 'Matematik', 'Türev', 15, 'isaret'), g('t7', 1, 'Fizik', 'Çembersel Hareket', 12, 'sonuc')] },
    ].map((o) => ({ ...o, soruldu: k.sorulan[o.id] ?? o.soruldu, isler: o.isler.filter((x) => !k.yazilan.includes(x.id)) })).filter((o) => o.isler.length),
    aciklamalar: [
      { ogrenciId: 'ege', ad: 'Ege', sinif: '8/C', enGec: gunEkle(tarih, -1), bekleyenDeneme: false },
      { ogrenciId: 'elif.n27', ad: 'Elif Naz', sinif: '8/A', enGec: gunEkle(tarih, 5), bekleyenDeneme: true },
    ].filter((a) => !Object.values(k.aciklamalar).some((x) => x.ogrenciId === a.ogrenciId)),
  };
}

export function topluUygula(k: TopluKaydi, is: TopluIsi, tarih: string) {
  if (is.tur === 'sor') for (const m of is.mesajlar) k.sorulan[m.ogrenciId] = tarih;
  else if (is.tur === 'isaret') k.yazilan.push(is.id);
  else if (is.tur === 'geriAl') k.yazilan = k.yazilan.filter((x) => x !== is.id);
  else if (is.tur === 'aciklama') k.aciklamalar[is.id] = { ogrenciId: is.ogrenciId, yazi: is.yazi };
  else delete k.aciklamalar[is.id];
}
