import { isGunuSonra, sonrakiGunAdi, uzunTarih } from '../ortak/tarih';
import type { KocSatiri, KocVerisi, Secenek, YoklamaYaniti } from './tipler';

// Bütün adlar ve numaralar uydurmadır. Şube yazan öğrenci dershanelidir.

const TELEFON = '0500 000 00 00';

export function satirlar(tarih: string): KocSatiri[] {
  const yarin = uzunTarih(isGunuSonra(tarih));
  const obur = uzunTarih(isGunuSonra(tarih, 2));
  const gunAdi = sonrakiGunAdi(tarih);
  const ertele: Secenek = { ad: gunAdi === 'Yarın' ? 'Yarına koy' : 'Pazartesiye koy', alt: yarin, sonuc: gunAdi === 'Yarın' ? 'Yarına kondu' : 'Pazartesiye kondu' };
  const bol = (alt: string): Secenek => ({ ad: 'Böl', alt, sonuc: 'Bölündü' });
  const sil = (alt: string): Secenek => ({ ad: 'Sil', alt, sonuc: 'Programdan çıkarıldı' });
  const incele = { tur: 'incele' as const, secenekler: [
    { ad: `${yarin}, 12.30`, alt: 'Öğle arası', sonuc: `Görüşme kondu: ${yarin}, 12.30` },
    { ad: `${obur}, 16.30`, alt: 'Okul çıkışı', sonuc: `Görüşme kondu: ${obur}, 16.30` },
  ] };
  return [
    { id: 'deniz', ogrenciId: 'deniz', ad: 'Deniz', sinif: '8/B', grup: 'once', neden: 'Seninle konuşmak istiyor', sure: 'Bugün 10.40', gun: 0, is: { tur: 'ara', telefon: TELEFON } },
    { id: 'toprak', ogrenciId: 'toprak', ad: 'Toprak', sinif: '12. sınıf', grup: 'sira', neden: 'Veli mesajı, yanıt için 3 saat kaldı', sure: 'Dün 14.10', gun: 1, is: { tur: 'yanit', mesaj: 'Cumartesi denemesinin saati değişti mi? Bir de bu hafta neden daha az ödev var?', soz: '14.10' } },
    { id: 'yagmur', ogrenciId: 'yagmur', ad: 'Yağmur', sinif: '8. sınıf', grup: 'sira', neden: 'Üslü İfadeler videosunda takıldı, testi bekliyor', sure: '2 iş günüdür', gun: 2, is: { tur: 'soru', dugme: 'Takıldığı yeri sor', hazir: 'Üslü İfadeler videosunda hangi dakikada takıldın? Yaz, birlikte bakalım.', test: 'Üslü İfadeler testi' } },
    { id: 'umut', ogrenciId: 'umut', ad: 'Umut', sinif: '12/C', grup: 'sira', neden: '5 gündür işaret yok, nedeni bilinmiyor', sure: '2 iş günüdür', gun: 2, is: { tur: 'soru', dugme: 'Halini sor', hazir: 'Birkaç gündür işaret görmedim. Nasıl gidiyor?' } },
    { id: 'elif', ogrenciId: 'elif.n27', ad: 'Elif Naz', sinif: '8/A', grup: 'sira', neden: 'Fiilimsiler testi yarım: 12 sorunun 7’si yapıldı. Neden: Zaman yetmedi', sure: 'Dünden beri', gun: 1, is: { tur: 'plan', baslik: 'Kalan 5 soru ne olsun?', bilgi: 'Fiilimsiler testi. Bugün 2 görevi var.', secenekler: [ertele, bol('3 soru ve 2 soru, iki ayrı güne'), sil('Kalan sorular programdan çıkar')] } },
    { id: 'mert', ogrenciId: 'mert', ad: 'Mert', sinif: '8/B', grup: 'sira', neden: 'Hesabını açtı, onayını bekliyor', sure: 'Bugün 09.15', gun: 0, is: { tur: 'onay', yazilanAd: 'Mert Aksoy', acilis: 'Bugün 09.15' } },
    { id: 'derya', ogrenciId: 'derya', ad: 'Derya', sinif: '8. sınıf', grup: 'sira', neden: 'İngilizce kelime görevi 2 kez devredildi', sure: 'Bugün', gun: 0, is: { tur: 'plan', baslik: 'Bu görev ne olsun?', bilgi: 'İngilizce, 20 kelime. 2 kez devredildiği için bir daha devredilemez.', secenekler: [bol('İki güne 10’ar kelime'), { ad: 'Değiştir', alt: 'Yerine başka bir görev seç', sonuc: '', ozel: 'degistir' }, sil('Görev programdan çıkar')], yerine: [
      { ad: '10 kelimelik kısa test', alt: yarin, sonuc: 'Yerine kondu: 10 kelimelik kısa test' },
      { ad: 'Kelime videosu, 8 dakika', alt: yarin, sonuc: 'Yerine kondu: Kelime videosu' },
    ] } },
    { id: 'ege', ogrenciId: 'ege', ad: 'Ege', sinif: '8/C', grup: 'sira', neden: 'Fen’de üst üste 3 ödev yapılmadı. Neden: Konuyu anlamadım', sure: 'Bugün', gun: 0, is: { tur: 'plan', baslik: 'Bu 3 ödev ne olsun?', bilgi: 'Fen. Ege’nin yazdığı neden: Konuyu anlamadım.', konusunca: 'Konuyu konuştunuz. 3 ödev planlanmayı bekliyor', secenekler: [
      { ad: 'Önce konuyu konuşalım', alt: 'Ege’ye mesaj gider, ödevler bekler', sonuc: '', hazir: 'Fen ödevlerinde neresi zor geldi? Uygun olunca konuşalım.', ozel: 'konus' },
      { ...ertele, alt: 'Yalnız ilki, kalanı sonraki boş günlere' }, bol('Daha kısa parçalara ayır'), sil('Üçü de programdan çıkar'),
    ] } },
    { id: 'cinar', ogrenciId: 'cinar', ad: 'Çınar', sinif: '12/A', grup: 'sira', neden: 'Son 3 deneme birlikte incelenmeli', sure: 'Bugün', gun: 0, is: incele },
    { id: 'umut2', ogrenciId: 'umut', ad: 'Umut', sinif: '12/C', grup: 'sira', neden: 'Son 3 deneme birlikte incelenmeli', sure: 'Bugün', gun: 0, is: incele },
    { id: 'ruzgar', ogrenciId: 'ruzgar', ad: 'Rüzgâr', sinif: '8/D', grup: 'uzun', neden: '16 gündür konuşmadınız', gun: 0, is: { tur: 'soru', dugme: 'Mesaj yaz', hazir: '' } },
    { id: 'ozgur', ogrenciId: 'ozgur', ad: 'Özgür', sinif: '12. sınıf', grup: 'uzun', neden: '15 gündür konuşmadınız', gun: 0, is: { tur: 'soru', dugme: 'Mesaj yaz', hazir: '' } },
    { id: 'selin', ogrenciId: 'selin', ad: 'Selin', sinif: '8/A', grup: 'bekleyen', neden: 'Dün soruldu', gun: 1, is: { tur: 'soru', dugme: 'Mesaj yaz', hazir: '' } },
    { id: 'doruk', ogrenciId: 'doruk', ad: 'Doruk', sinif: '12. sınıf', grup: 'bekleyen', neden: 'Bugün 09.40 soruldu', gun: 0, is: { tur: 'soru', dugme: 'Mesaj yaz', hazir: '' } },
  ];
}

/** Örnek öğrenci ilk girişini bu cihazda yaptıysa onayı da koçun listesine düşer. */
export const elifOnayi: KocSatiri = { id: 'onay-elif.n27', ogrenciId: 'elif.n27', ad: 'Elif Naz', sinif: '8/A', grup: 'sira', neden: 'Hesabını açtı, onayını bekliyor', sure: 'Bugün', gun: 0, is: { tur: 'onay', yazilanAd: 'Elif Naz Nalbant', acilis: 'Bugün' } };

export const GORUSMELER: KocVerisi['gorusmeler'] = [
  { id: 'gorusme-irmak', saat: '16.00', ad: 'Irmak', sinif: 'Mezun', alt: 'Yüz yüze', dugme: 'not' },
  { id: 'gorusme-kerem', saat: '19.30', ad: 'Kerem', sinif: '8. sınıf', alt: 'Türkçe paragraf 1 kez devredildi', dugme: 'katil' },
];

export const TOPLU: KocVerisi['toplu'] = [
  { ad: '4 işaretsiz ödev', alt: 'Kontrol et' },
  { ad: '3 testin sonucu eksik', alt: 'Öğrenci henüz girmedi' },
  { ad: '1 boş bırakılan test', alt: 'Kitaplıktan' },
  { ad: '1 geciken kamp', alt: 'Bitiş tarihi yenilendi' },
  { ad: '1 kitap onayı', alt: 'Öğrenci ekledi' },
];

const HAM: [string, string, string, number[]][] = [
  ['toprak', 'Toprak', '12. sınıf', [7, 6, 5, 5, 6, 7, 6, 6]],
  ['derya', 'Derya', '8. sınıf', [8, 7, 3, 4, 7, 6, 7, 7]],
  ['selin', 'Selin', '8/A', [6, 5, 4, 6, 6, 6, 5, 5]],
  ['ege', 'Ege', '8/C', [7, 8, 4, 4, 5, 6, 6, 6]],
  ['ruzgar', 'Rüzgâr', '8/D', [8, 8, 2, 3, 8, 7, 7, 8]],
  ['doruk', 'Doruk', '12. sınıf', [6, 6, 6, 5, 7, 7, 5, 6]],
];
export const YOKLAMALAR: KocVerisi['yoklamalar'] = HAM.map(([id, ad, sinif]) => ({ id: 'yoklama-' + id, ogrenciId: id, ad, sinif, telefon: TELEFON }));
export const YOKLAMA_YANITLARI: YoklamaYaniti[] = HAM.map(([id, , , n]) => ({
  id: 'yoklama-' + id,
  yanitlar: ['Uyku', 'Stres', 'Odak', 'Motivasyon'].map((ad, i) => ({ ad, once: n[i * 2], simdi: n[i * 2 + 1] })),
}));
