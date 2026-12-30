import { gunEkle, gunFarki } from '../ortak/tarih';
import type { KuralSurumu, Paket, PaketKaydi, YonetimVerisi } from '../yonetim/tipler';

// Bütün adlar, numaralar, fiyatlar ve koşullar uydurmadır.
const GUN = '2026-12-24';
const IADE = 'Örnek koşul: Kullanılmayan ayların ücreti geri ödenir. Son metni hukukçu onaylar.';
const tel = (n: number) => `050000000${String(n).padStart(2, '0')}`;
const donem = (ucret: number, bas: string, bit: string): PaketKaydi => ({ paket: 'donem', ad: 'Dönem Paketi', ucret, bas, bit, iade: IADE });
const G8 = '8. sınıf · 2018 programı · 2027 LGS';
const G7 = '7. sınıf · Maarif Modeli · 2028 LGS';
const ad = (...l: string[]) => l.map((x) => ({ ad: x }));

const lgs = (no: number, deneme: number): KuralSurumu => ({
  no, oran: 3, deneme,
  sure: [{ ad: 'Sözel oturum', dakika: 75 }, { ad: 'Sayısal oturum', dakika: 80 }],
  dersler: ([['Türkçe', 20, 4], ['İnkılap Tarihi', 10, 1], ['Din Kültürü', 10, 1], ['Yabancı Dil', 10, 1], ['Matematik', 20, 4], ['Fen Bilimleri', 20, 4]] as const).map(([a, soru, katsayi]) => ({ ad: a, soru, katsayi })),
});
const yks = (deneme: number): KuralSurumu => ({
  no: 1, oran: 4, deneme,
  sure: [{ ad: 'TYT', dakika: 165 }, { ad: 'AYT', dakika: 180 }],
  dersler: ([['TYT Türkçe', 40], ['TYT Sosyal', 20], ['TYT Matematik', 40], ['TYT Fen', 20], ['AYT, 4 testin her biri', 40]] as const).map(([a, soru]) => ({ ad: a, soru })),
});

const ORNEK: YonetimVerisi = {
  tarih: GUN,
  ben: 'selin',
  // Yıldan bağımsız resmî tatiller. Dinî bayramlar her yıl eklenmelidir.
  tatiller: ['01-01', '04-23', '05-01', '05-19', '07-15', '08-30', '10-29'],
  tatilListesi: [{ gun: '2027-03-09', ad: 'Ramazan Bayramı, 1. gün' }],
  sorumlu: 'selin',
  izinliler: [],
  hesaplar: [
    { id: 'selin', tur: 'yonetici', ad: 'Selin Hoca', koc: true, brans: 'Rehberlik', tel: tel(1) },
    { id: 'deniz', tur: 'koc', ad: 'Deniz Hoca', koc: true, brans: 'Türkçe', tel: tel(3) },
    { id: 'mert', tur: 'koc', ad: 'Mert Hoca', koc: true, brans: 'Matematik', tel: tel(2), girisBekler: true },
    { id: 'burcu', tur: 'koc', ad: 'Burcu Hoca', brans: 'Fen', tel: tel(4), kapali: '2026-12-18' },
    { id: 'elif', tur: 'ogrenci', ad: 'Elif Naz', sinif: '8/A', kocu: 'deniz', kul: 'elif.n27', kayit: donem(12000, '2026-09-01', '2027-02-01') },
    { id: 'kerem', tur: 'ogrenci', ad: 'Kerem', sinif: '8. sınıf', kocu: 'mert', kul: 'kerem.a27', kayit: donem(12000, '2026-10-05', '2027-03-05'), girisIstegi: 26 },
    { id: 'ada', tur: 'ogrenci', ad: 'Ada', sinif: '7. sınıf', kocu: 'selin', gecici: true, kul: 'ada.m28', kayit: donem(13500, '2026-11-09', '2027-04-09') },
    { id: 'toprak', tur: 'ogrenci', ad: 'Toprak', sinif: '12. sınıf', kocu: 'deniz', kul: 'toprak.s27', girisKodu: 'bekliyor', kayit: donem(12000, '2026-08-22', '2027-01-22') },
    { id: 'yagiz', tur: 'ogrenci', ad: 'Yağız', sinif: '8/B', kocu: 'mert', kul: 'yagiz.d27', kayit: { paket: 'aylik', ad: 'Aylık Koçluk', ucret: 3000, bas: '2026-12-01', bit: '2026-12-31', iade: IADE }, kapanacak: '2026-12-31', neden: 'Kayıt bitti' },
    { id: 'sevgi', tur: 'veli', ad: 'Sevgi', kul: 'sevgi.v27', ogr: 'elif', tel: tel(21) },
    { id: 'derya', tur: 'veli', ad: 'Derya', ogr: 'kerem', tel: tel(22) },
    { id: 'aylin', tur: 'veli', ad: 'Aylin', ogr: 'ada', tel: tel(23) },
    { id: 'hale', tur: 'veli', ad: 'Hale', ogr: 'toprak', tel: tel(24) },
    { id: 'orhan', tur: 'veli', ad: 'Orhan', ogr: 'yagiz', tel: tel(25) },
  ],
  paketler: [
    { id: 'aylik', ad: 'Aylık Koçluk', fiyat: 3000, beri: '2026-09-01', ay: 1, gorusme: 4, icerik: 'Haftalık program\nDeneme takibi', iade: IADE, gor: 'kapali', yayin: true },
    { id: 'donem', ad: 'Dönem Paketi', fiyat: 13500, beri: '2026-11-01', ay: 5, gorusme: 20, icerik: 'Haftalık program\nDeneme takibi\nAyda bir veli görüşmesi', iade: IADE, gor: 'baglanti', link: 'ornekfiyat', yayin: true, ileri: { fiyat: 15000, tarih: '2027-02-01' } },
    { id: 'sinav', ad: 'Sınava Kadar', fiyat: 17000, ay: 6, gorusme: 24, icerik: 'Haftalık program\nDeneme takibi\nAyda bir veli görüşmesi\nSınav haftası planı', iade: '', gor: 'kapali', yayin: false },
  ],
  istekler: [
    { id: 'hakan', ad: 'Hakan', kim: 'Veli', sinif: '8. sınıf', tel: tel(11), geldi: '2026-12-22', durum: 'Yeni' },
    { id: 'nur', ad: 'Nur', kim: 'Veli', sinif: '7. sınıf', eposta: 'nur@ornek.com', geldi: '2026-12-24', durum: 'Yeni' },
    { id: 'gulsen', ad: 'Gülşen', kim: 'Veli', sinif: '12. sınıf', tel: tel(12), geldi: '2026-12-21', durum: 'Dönüldü', teklif: { paket: 'donem', ad: 'Dönem Paketi', fiyat: 13500, son: '2027-01-05' } },
  ],
  uniteler: [
    {
      id: 'fen7', ders: 'Fen', ad: 'Elektriklenme', grup: G7, kaynak: 'MEB, Fen Bilimleri 7 program sayfası', esleme: true, plan: [], kalkan: { ad: 'Örnek eski konu 5' },
      konular: [1, 2, 3, 4, 5].map((n) => ({ ad: `Örnek konu ${n}`, eski: n < 5 ? `Örnek eski konu ${n}` : undefined })),
    },
    {
      id: 'mat7', ders: 'Matematik', ad: 'Sayılar ve Nicelikler', grup: G7, kaynak: 'MEB, Matematik 7 program sayfası', esleme: true, plan: ['ada'], onay: { kim: 'Mert Hoca', gun: '2026-12-21' },
      konular: [{ ad: 'Örnek konu 1', fark: 'Aynı' }, { ad: 'Örnek konu 2', fark: 'Aynı' }, { ad: 'Örnek konu 3', fark: 'Kısmen', not: 'günlük yaşam problemleri eklendi' }, { ad: 'Örnek konu 4', fark: 'Yeni' }],
    },
    { id: 'carpan', ders: 'Matematik', ad: 'Çarpanlar ve Katlar', grup: G8, kaynak: 'MEB, Matematik 8 kazanım tablosu', plan: ['kerem', 'yagiz'], onay: { kim: 'Mert Hoca', gun: '2026-10-12' }, konular: ad('Pozitif tam sayı çarpanları', 'Asal çarpanlar', 'EBOB', 'EKOK', 'EBOB ve EKOK problemleri', 'Aralarında asal sayılar') },
    { id: 'uslu', ders: 'Matematik', ad: 'Üslü İfadeler', grup: G8, kaynak: 'MEB, Matematik 8 kazanım tablosu', plan: ['elif', 'kerem', 'yagiz'], onay: { kim: 'Mert Hoca', gun: '2026-10-12' }, konular: ad('Tam sayı kuvvetleri', 'Negatif üs', 'Üslü ifade kuralları', 'Ondalık gösterimin çözümlenmesi', '10’un farklı kuvvetleri', 'Bilimsel gösterim') },
    { id: 'fiil', ders: 'Türkçe', ad: 'Fiilimsiler', grup: G8, kaynak: 'MEB, Türkçe 8 kazanım tablosu', plan: ['elif', 'yagiz'], onay: { kim: 'Deniz Hoca', gun: '2026-10-14' }, konular: [...ad('İsim-fiil', 'Sıfat-fiil', 'Zarf-fiil'), { ad: 'Kalıcı isimler', ayri: 'Kaynak eksik' }] },
  ],
  kurallar: [
    { id: 'lgs27', ad: 'LGS 2027', durum: 'gecici', surumler: [lgs(1, 12)] },
    { id: 'yks27', ad: 'YKS 2027', durum: 'gecici', agirliksiz: true, surumler: [yks(5)] },
    { id: 'lgs28', ad: 'LGS 2028', durum: 'taslak', surumler: [lgs(0, 0)] },
    { id: 'lgs26', ad: 'LGS 2026', durum: 'kesin', kaynak: '2026 LGS kılavuzu', surumler: [lgs(1, 0)] },
  ],
  kayit: [
    { gun: '2026-12-24', saat: '09.20', kim: 'Selin Hoca, yönetici', tur: 'Hesap', hesap: 'elif', yazi: 'dosyası açıldı' },
    { gun: '2026-12-24', saat: '09.05', kim: 'Selin Hoca, yönetici', tur: 'Hesap', hesap: 'yagiz', yazi: 'kapanış günü seçildi, neden: Kayıt bitti' },
    { gun: '2026-12-24', saat: '08.45', kim: 'Deniz Hoca, koç', tur: 'Hesap', hesap: 'toprak', yazi: 'yeni giriş bağlantısı' },
    { gun: '2026-12-23', saat: '17.30', kim: 'Selin Hoca, yönetici', tur: 'Fiyat', yazi: 'Dönem Paketi: tarihli fiyat kuruldu, 15.000 TL' },
    { gun: '2026-12-22', saat: '16.10', kim: 'Selin Hoca, yönetici', tur: 'Fiyat', yazi: 'Bir bilgi isteğine 13.500 TL yazılı fiyat verildi' },
    { gun: '2026-12-21', saat: '11.15', kim: 'Mert Hoca, matematik öğretmeni', tur: 'Konu', yazi: 'Sayılar ve Nicelikler: 4 konu onaylandı' },
    { gun: '2026-12-20', saat: '14.00', kim: 'Selin Hoca, yönetici', tur: 'Fiyat', yazi: 'Hafta Sonu Paketi: çöp kutusuna atıldı' },
    { gun: '2026-12-18', saat: '18.00', kim: 'Selin Hoca, yönetici', tur: 'Hesap', hesap: 'burcu', yazi: 'ayrıldı' },
  ],
  talepler: [{ id: 'talep1', ogr: 'kerem', isteyen: 'Velisi Derya', tur: 'indirme', gun: '2026-12-22', son: '2027-01-21' }],
  cop: [{ gun: '2026-12-20', paket: { id: 'hafta', ad: 'Hafta Sonu Paketi', fiyat: 2000, ay: 1, gorusme: 2, icerik: 'Deneme takibi', iade: IADE, gor: 'kapali', yayin: false } satisfies Paket }],
};

/** Örnek günler bugüne kaydırılır ki "yarın bitiyor" gibi hâller hep görünsün. */
export function yonetimOrnegi(bugun: string, bos = false): YonetimVerisi {
  const fark = gunFarki(GUN, bugun);
  const v = JSON.parse(JSON.stringify(ORNEK).replace(/\d{4}-\d\d-\d\d/g, (t) => gunEkle(t, fark))) as YonetimVerisi;
  return bos ? { ...v, hesaplar: v.hesaplar.slice(0, 1), paketler: [], istekler: [], uniteler: [], kayit: [], talepler: [], cop: [] } : v;
}
