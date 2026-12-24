import type { DavetTuru, Program, Rol } from './tipler';

// Buradaki bütün kişiler uydurmadır. Gerçek öğrenci bilgisi yazılmaz.

export interface DenemeHesabi {
  rol: Rol;
  ad: string;
  program?: Program;
  /** Velinin öğrencileri. */
  cocuklar?: string[];
}

export const HESAPLAR: Record<string, DenemeHesabi> = {
  'elif.n27': {
    rol: 'ogrenci',
    ad: 'Elif Naz Nalbant',
    program: {
      satir: ['Bugün derste:', 'Matematik, Fen'],
      dershane: true,
      gorevler: [
        { id: 'm', tur: 'test', soru: 12, ders: 'Matematik', gorev: 'Kareköklü İfadeler, 12 soru', kisa: '12 soru', kaynak: 'Matematik soru bankası, test 4, sayfa 52', sure: 25, neden: 'Bugünkü dersin tekrarı', test: { konu: 'Kareköklü İfadeler', no: 4 } },
        { id: 'f', tur: 'not', ders: 'Fen', gorev: 'Ders notunu gözden geçir', kisa: 'ders notu', kaynak: 'Bugünkü ders defterin', sure: 10, neden: 'Bugünkü dersin tekrarı' },
      ],
    },
  },
  'kerem.a27': {
    rol: 'ogrenci',
    ad: 'Kerem Akın',
    program: {
      satir: ['Bu hafta:', 'Kareköklü İfadeler'],
      dershane: false,
      gorevler: [
        { id: 'v', tur: 'video', ders: 'Matematik', gorev: 'Kareköklü İfadeler videosunu izle', kisa: 'konu videosu', kaynak: 'Video 17 dakika, kalanı not alman için', sure: 25, neden: 'Takvimde sıradaki konu' },
        { id: 'm', tur: 'test', soru: 12, bagli: 'v', ders: 'Matematik', gorev: 'Kareköklü İfadeler, 12 soru', kisa: '12 soru', kaynak: 'Matematik soru bankası, test 2, sayfa 48', sure: 25, neden: 'İzlediğin videonun testi', test: { konu: 'Kareköklü İfadeler', no: 2 } },
        { id: 't', tur: 'test', soru: 10, devir: true, ders: 'Türkçe', gorev: '10 paragraf sorusu', kisa: '10 paragraf', kaynak: 'Paragraf kitabı, test 3, sayfa 15', sure: 20, neden: 'Son denemede eksik çıktı', test: { konu: 'Paragraf', no: 3 } },
      ],
    },
  },
  'ada.m28': { rol: 'ogrenci', ad: 'Ada Yurt' },
  'toprak.s27': { rol: 'ogrenci', ad: 'Toprak Erim' },
  'irmak.y27': { rol: 'ogrenci', ad: 'Irmak Sayar' },
  'sevgi.v27': { rol: 'veli', ad: 'Sevgi Nalbant', cocuklar: ['elif.n27'] },
  'derya.v27': { rol: 'veli', ad: 'Derya Akın', cocuklar: ['kerem.a27'] },
  'ikiz.v27': { rol: 'veli', ad: 'İpek Örnek', cocuklar: ['elif.n27', 'kerem.a27'] },
  'oya.v27': { rol: 'veli', ad: 'Oya Sayar', cocuklar: ['irmak.y27'] },
  'deniz.koc': { rol: 'koc', ad: 'Deniz Hoca' },
  'selin.yonetim': { rol: 'yonetici', ad: 'Selin Hoca' },
};

export const DAVETLER: Record<string, { tur: DavetTuru; kullaniciAdi: string; durum?: 'dolmus' | 'kullanilmis' }> = {
  ogrenci: { tur: 'ogrenci', kullaniciAdi: 'elif.n27' },
  veli: { tur: 'veli', kullaniciAdi: 'sevgi.v27' },
  yenileme: { tur: 'yenileme', kullaniciAdi: 'elif.n27' },
  /** Yönetici panelinden kod verilince açılır. */
  'ogrenci-kod': { tur: 'yenileme', kullaniciAdi: 'toprak.s27' },
  'veli-yenileme': { tur: 'veliYenileme', kullaniciAdi: 'sevgi.v27' },
  'veli-dolmus': { tur: 'veliYenileme', kullaniciAdi: 'sevgi.v27', durum: 'dolmus' },
  'veli-kullanilmis': { tur: 'veliYenileme', kullaniciAdi: 'sevgi.v27', durum: 'kullanilmis' },
  dolmus: { tur: 'ogrenci', kullaniciAdi: 'elif.n27', durum: 'dolmus' },
  kullanilmis: { tur: 'ogrenci', kullaniciAdi: 'elif.n27', durum: 'kullanilmis' },
};
