import { bugunTarihi, gunEkle, haftaninGunu } from '../ortak/tarih';
import type { Mesaj, MesajAyari, MesajVerisi, Yazisma } from './tipler';

// Bütün adlar ve yazışmalar uydurmadır.

export const MESAJ_AYARI: MesajAyari = {
  acilis: 9, kapanis: 18, aramaSiniri: 17, aramaSaati: 12, tatiller: ['2026-10-28', '2026-10-29', '2027-01-01'],
  duzeltDakika: 15, vazgecSaniye: 10, ekMb: 10, ekSayisi: 3,
};
export const ALICILAR: MesajVerisi['alicilar'] = {
  veli: { hepsi: 118, dershaneli: 71, dershanesiz: 47 },
  ogrenci: { hepsi: 120, dershaneli: 72, dershanesiz: 48 },
};

export type MesajHali = 'normal' | 'bos' | 'gecikti' | 'gorusme';

/** Örnek yazışmalar şimdiye göre kurulur: söz süreleri hep canlı kalsın. */
export function ornekYazismalar(simdi: number, hal: MesajHali = 'normal'): Yazisma[] {
  const bugun = bugunTarihi(new Date(simdi));
  /** n iş günü önce, saat 14.10 gibi. */
  const isGunu = (n: number) => {
    let t = bugun;
    while (n > 0) {
      t = gunEkle(t, -1);
      if (haftaninGunu(t) < 5 && !MESAJ_AYARI.tatiller.includes(t)) n--;
    }
    return t;
  };
  const an = (n: number, saat: string) => Date.parse(`${isGunu(n)}T${saat}:00+03:00`);
  /** Bugünün saati daha gelmediyse biraz öncesi. */
  const bugunAn = (saat: string, dk: number) => (an(0, saat) < simdi ? an(0, saat) : simdi - dk * 60_000);
  // Toprak'ın velisine verilen sözün bugün dolmasına yaklaşık 3 saat kalır.
  const dakika = Math.min(Math.max(new Date(simdi + 3 * 3_600_000).getUTCHours() * 60 + new Date(simdi).getUTCMinutes() + 185, 9 * 60 + 30), 17 * 60 + 50);
  const dun = an(1, `${String(Math.floor(dakika / 60)).padStart(2, '0')}:${String(dakika % 60).padStart(2, '0')}`);

  let n = 0;
  const m = (kim: Mesaj['kim'], ne: number, yazi: string, okundu?: number, ek?: Partial<Mesaj>): Mesaj => ({ id: 'm' + ++n, kim, an: ne, yazi, okundu, ...ek });
  const y = (id: string, ogrenci: string, sinif: string, mesajlar: Mesaj[] = [], ek?: Partial<Yazisma>): Yazisma => ({ id, ogrenciId: id, ogrenci, sinif, mesajlar, ...ek });

  const l = [
    y('nehir', 'Nehir', '8/B', [
      m('koc', an(3, '15:30'), 'Cuma testin nasıl geçti?', an(3, '19:05')),
      m('karsi', an(3, '19:10'), 'İyiydi, 9 doğru.', an(2, '09:05')),
      m('koc', an(2, '09:10'), 'Güzel. 3 yanlışa perşembe bakalım.', an(2, '16:00')),
    ], { konus: bugunAn('10:40', 25) }),
    y('kerem.a27', 'Kerem', '8. sınıf', [
      m('koc', an(2, '16:15'), 'Kamp videosunu perşembeye aldım. Önce konuyu izle, testi sonra çöz.', an(2, '18:40')),
      m('karsi', an(1, '20:15'), 'Bu paragraf sorusunda iki şık arasında kaldım.', undefined, { ekler: [{ id: 'ek-paragraf', ad: 'paragraf-sorusu.jpg', boyut: 2_100_000, foto: true }] }),
    ], { gorusme: '19.30' }),
    y('derya', 'Derya', '8. sınıf', [
      m('koc', an(3, '11:00'), 'Kelime görevini ikiye böleyim mi?', an(3, '17:00')),
      m('karsi', bugunAn('08:50', 60), 'Böler misin? 20 kelime bir günde çok geliyor.'),
    ]),
    y('elif.n27', 'Elif Naz', '8/A', [
      m('karsi', an(1, '16:40'), 'Fiilimsiler testini bitiremedim, 5 soru kaldı.', an(1, '17:15')),
      m('koc', an(1, '17:20'), 'Birlikte planlarız. Nerede zorlandın?', an(1, '18:05')),
      m('karsi', bugunAn('10:50', 20), 'Sıfat-fiille zarf-fiili karıştırıyorum.', bugunAn('11:02', 8)),
    ]),
    y('yagmur', 'Yağmur', '8. sınıf', [
      m('karsi', an(3, '18:30'), 'Üslü İfadeler videosunda takıldım.', an(2, '10:00')),
      m('koc', an(2, '10:05'), 'Hangi videoda takıldın? Yaz, birlikte bakalım.', an(2, '17:00')),
      m('karsi', an(2, '17:05'), '3. videoda.', an(1, '09:10')),
      m('koc', an(1, '09:15'), 'Tamam, bakıp yazacağım.', an(1, '12:40')),
    ]),
    y('toprak.s27', 'Toprak', '12. sınıf', [], { ogrenciId: 'toprak' }),
    y('ege', 'Ege', '8/C'),
    y('umut', 'Umut', '12/C'),
    y('ruzgar', 'Rüzgâr', '8/D'),
    y('ozgur', 'Özgür', '12. sınıf'),
    y('selin', 'Selin', '8/A'),
    y('doruk', 'Doruk', '12. sınıf'),
    y('v_toprak', 'Toprak', '12. sınıf', [
      m('koc', an(2, '10:05'), 'Toprak cumartesi denemeye girecek.', an(2, '12:30')),
      m('karsi', dun, 'Cumartesi denemesinin saati değişti mi? Bir de bu hafta neden daha az ödev var?'),
    ], { ogrenciId: 'toprak', veli: 'Aylin Örnek' }),
    y('v_ege', 'Ege', '8/C', [m('karsi', an(1, '22:40'), 'Ege’nin randevusunu cumaya alabilir miyiz?')], { ogrenciId: 'ege', veli: 'Murat Örnek' }),
    y('sevgi.v27_elif.n27', 'Elif Naz', '8/A', [
      m('karsi', an(3, '12:00'), 'Haftalık özet ne zaman açılıyor?', an(3, '13:00')),
      m('koc', an(3, '13:05'), 'Pazartesi 18.00’de açılır.', an(3, '13:30')),
    ], { ogrenciId: 'elif.n27', veli: 'Sevgi Nalbant' }),
    y('derya.v27_kerem.a27', 'Kerem', '8. sınıf', [], { ogrenciId: 'kerem.a27', veli: 'Derya Akın' }),
  ];
  if (hal === 'bos') return l.map((x) => ({ ...x, konus: undefined, mesajlar: [], gorusme: undefined }));
  if (hal === 'gecikti')
    return l.map((x) => (x.id === 'kerem.a27' || x.id === 'sevgi.v27_elif.n27' ? { ...x, mesajlar: [m('koc', an(4, '10:00'), 'Olur, bakarım.', an(4, '12:00')), m('karsi', an(3, '10:00'), x.veli ? 'Toplantı günü belli oldu mu?' : 'Bu soruyu çözemedim, bakar mısın?', an(3, '11:00'))] } : x));
  if (hal === 'gorusme')
    return l.map((x) => (x.id === 'elif.n27' ? { ...x, gorus: simdi - 120_000, mesajlar: [...x.mesajlar, m('koc', simdi - 120_000, 'Yazdığını okudum. Bugün seninle konuşmak istiyorum. Rahat konuşabilir misin?', undefined, { gorusme: true })] } : x));
  return l;
}

export const velininYazismasi = (veli: string, ad: string, ogrenciId: string, ogrenci: string, sinif: string): Yazisma => ({ id: `${veli}_${ogrenciId}`, ogrenciId, ogrenci, sinif, veli: ad, mesajlar: [] });
