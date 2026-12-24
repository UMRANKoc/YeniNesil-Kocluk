import { bugunTarihi, gunEkle } from '../ortak/tarih';
import { kapsamDersleri } from '../sinav/mantik';
import type { Alan, DenemelerBilgisi, KarneKisisi, KonuluDers, Sinav } from './tipler';

// Bütün adlar, yayınlar, karneler ve sayılar uydurmadır. Dersler ve konular LGS'nin ve YKS'nindir.

export const DERSLER: KonuluDers[] = [
  { ad: 'Türkçe', soru: 20, katsayi: 4, bolum: 'sozel', konular: ['Sözcükte Anlam', 'Cümlede Anlam', 'Parçada Anlam', 'Sözel Mantık ve Görsel Okuma', 'Söz Sanatları', 'Metin Türleri', 'Fiilimsiler', 'Cümlenin Ögeleri', 'Fiilde Çatı', 'Cümle Türleri', 'Yazım Kuralları', 'Noktalama İşaretleri', 'Anlatım Bozuklukları'] },
  { ad: 'İnkılap', soru: 10, katsayi: 1, bolum: 'sozel', konular: ['Bir Kahraman Doğuyor', 'Millî Uyanış', 'Millî Bir Destan', 'Atatürkçülük ve Çağdaşlaşan Türkiye', 'Demokratikleşme Çabaları', 'Atatürk Dönemi Türk Dış Politikası', "Atatürk'ün Ölümü ve Sonrası"] },
  { ad: 'Din', soru: 10, katsayi: 1, bolum: 'sozel', konular: ['Kader İnancı', 'Zekât ve Sadaka', 'Din ve Hayat', "Hz. Muhammed'in Örnekliği", "Kur'an-ı Kerim ve Özellikleri"] },
  { ad: 'İngilizce', soru: 10, katsayi: 1, bolum: 'sozel', konular: ['Friendship', 'Teen Life', 'In the Kitchen', 'On the Phone', 'The Internet', 'Adventures', 'Tourism', 'Chores', 'Science', 'Natural Forces'] },
  { ad: 'Matematik', soru: 20, katsayi: 4, bolum: 'sayisal', konular: ['Çarpanlar ve Katlar', 'Üslü İfadeler', 'Kareköklü İfadeler', 'Veri Analizi', 'Basit Olayların Olma Olasılığı', 'Cebirsel İfadeler ve Özdeşlikler', 'Doğrusal Denklemler', 'Eşitsizlikler', 'Üçgenler', 'Eşlik ve Benzerlik', 'Dönüşüm Geometrisi', 'Geometrik Cisimler'] },
  { ad: 'Fen', soru: 20, katsayi: 4, bolum: 'sayisal', konular: ['Mevsimler ve İklim', 'DNA ve Genetik Kod', 'Basınç', 'Madde ve Endüstri', 'Basit Makineler', 'Enerji Dönüşümleri ve Çevre Bilimi', 'Elektrik Yükleri ve Elektrik Enerjisi'] },
];

const TYT: KonuluDers[] = [
  { ad: 'Türkçe', soru: 40, katsayi: 1, bolum: 'sozel', konular: ['Sözcükte Anlam', 'Cümlede Anlam', 'Paragraf', 'Ses Bilgisi', 'Yazım Kuralları', 'Noktalama İşaretleri', 'Sözcük Türleri', 'Cümle Bilgisi'] },
  { ad: 'Sosyal', soru: 20, katsayi: 1, bolum: 'sozel', konular: ['İlk Türk Devletleri', 'Osmanlı Tarihi', 'Doğa ve İnsan', 'İklim', 'Bilgi Felsefesi', 'İnanç'] },
  { ad: 'Matematik', soru: 40, katsayi: 1, bolum: 'sayisal', konular: ['Temel Kavramlar', 'Rasyonel Sayılar', 'Üslü ve Köklü Sayılar', 'Problemler', 'Kümeler', 'Fonksiyonlar', 'Veri ve Olasılık', 'Üçgenler', 'Katı Cisimler'] },
  { ad: 'Fen', soru: 20, katsayi: 1, bolum: 'sayisal', konular: ['Hareket ve Kuvvet', 'Isı ve Sıcaklık', 'Atom ve Periyodik Sistem', 'Karışımlar', 'Hücre', 'Kalıtım'] },
];
const SAY: Alan[] = ['sayisal'];
const ESIT: Alan[] = ['esit_agirlik', 'sozel'];
const SOZ: Alan[] = ['sozel'];
const AYT: (KonuluDers & { alanlar: Alan[] })[] = [
  { ad: 'Edebiyat', soru: 24, katsayi: 1, bolum: 'sozel', alanlar: ESIT, konular: ['Şiir Bilgisi', 'Divan Edebiyatı', 'Tanzimat Edebiyatı', 'Cumhuriyet Dönemi'] },
  { ad: 'Tarih-1', soru: 10, katsayi: 1, bolum: 'sozel', alanlar: ESIT, konular: ['Millî Mücadele', 'Atatürk İlkeleri'] },
  { ad: 'Coğrafya-1', soru: 6, katsayi: 1, bolum: 'sozel', alanlar: ESIT, konular: ['Ekosistem', 'Nüfus Politikaları'] },
  { ad: 'Tarih-2', soru: 11, katsayi: 1, bolum: 'sozel', alanlar: SOZ, konular: ['İki Savaş Arası Dönem', 'Soğuk Savaş'] },
  { ad: 'Coğrafya-2', soru: 11, katsayi: 1, bolum: 'sozel', alanlar: SOZ, konular: ['Türkiye Ekonomisi', 'Küresel Ticaret'] },
  { ad: 'Felsefe', soru: 12, katsayi: 1, bolum: 'sozel', alanlar: SOZ, konular: ['Mantık', 'Psikoloji', 'Sosyoloji'] },
  { ad: 'Din', soru: 6, katsayi: 1, bolum: 'sozel', alanlar: SOZ, konular: ['İslam ve Bilim', 'Yaşayan Dinler'] },
  { ad: 'Matematik', soru: 40, katsayi: 1, bolum: 'sayisal', alanlar: ['sayisal', 'esit_agirlik'], konular: ['Trigonometri', 'Logaritma', 'Diziler', 'Limit', 'Türev', 'İntegral', 'Analitik Geometri'] },
  { ad: 'Fizik', soru: 14, katsayi: 1, bolum: 'sayisal', alanlar: SAY, konular: ['Vektörler', 'Atışlar', 'Elektrik Alan', 'Çembersel Hareket'] },
  { ad: 'Kimya', soru: 13, katsayi: 1, bolum: 'sayisal', alanlar: SAY, konular: ['Gazlar', 'Kimyasal Denge', 'Organik Kimya'] },
  { ad: 'Biyoloji', soru: 13, katsayi: 1, bolum: 'sayisal', alanlar: SAY, konular: ['Sinir Sistemi', 'Dolaşım Sistemi', 'Fotosentez'] },
];
const YKS_BITEN = ['Paragraf', 'Sözcükte Anlam', 'Temel Kavramlar', 'Problemler', 'Hareket ve Kuvvet', 'Osmanlı Tarihi', 'Trigonometri', 'Logaritma', 'Vektörler', 'Atışlar', 'Gazlar', 'Sinir Sistemi'];

/** YKS öğrencisinin AYT denemeleri ayrı kayıtta durur. */
export const aytKaydi = (id: string) => id + '/ayt';
const YKS_OGRENCILERI = ['toprak.s27', 'irmak.y27'];
export const sinavOgrencisi = (kayit: string) => kayit.split('/')[0];
export const yksMi = (kayit: string) => YKS_OGRENCILERI.includes(sinavOgrencisi(kayit));
/** Kaydın dersleri. alan yalnız AYT'de kullanılır. */
export function dersleri(kayit: string, alan?: Alan): KonuluDers[] {
  if (!yksMi(kayit)) return DERSLER;
  return !kayit.endsWith('/ayt') ? TYT : AYT.filter((d) => alan && d.alanlar.includes(alan)).map(({ alanlar: _, ...d }) => d);
}

export const SINAV_AYARI = { goturme: 3, esik: 6, veliBekleme: 24 };

const BITEN = ['Sözcükte Anlam', 'Cümlede Anlam', 'Parçada Anlam', 'Fiilimsiler', 'Bir Kahraman Doğuyor', 'Millî Uyanış', 'Kader İnancı', 'Friendship', 'Teen Life', 'In the Kitchen', 'Çarpanlar ve Katlar', 'Üslü İfadeler', 'Mevsimler ve İklim', 'DNA ve Genetik Kod'];

/** Yanlış/boş, ders sırasıyla. "-" çözülmedi. */
export const sayilar = (s: string, dersler = DERSLER): Sinav['dersler'] =>
  Object.fromEntries(s.split(' ').flatMap((x, i) => (x === '-' ? [] : [[dersler[i].ad, x.split('/').map(Number) as [number, number]]])));

/** gun: bu haftanın pazartesisine göre. */
const sinav = (id: string, gun: number, yayin: string, ad: string, sayi: string, isaret: string[], secili: string[], kapsam: Sinav['kapsam'] = 'tam') => ({ id, gun, yayin, ad, sayi, isaret, secili, kapsam });
const ORNEK: Record<string, ReturnType<typeof sinav>[]> = {
  'elif.n27': [
    sinav('e1', -30, 'Örnek Dershane', 'Örnek Deneme 1', '5/2 2/1 1/0 3/1 7/2 5/1', ['Çarpanlar ve Katlar'], ['Çarpanlar ve Katlar']),
    sinav('e2', -16, 'Örnek Dershane', 'Örnek Deneme 2', '4/1 2/1 1/0 2/1 6/3 4/2', ['Üslü İfadeler', 'Fiilimsiler'], ['Üslü İfadeler', 'Fiilimsiler']),
    sinav('e3', -2, 'Örnek Dershane', 'Örnek Deneme 3', '5/1 2/1 1/0 2/1 6/4 4/1', ['Üslü İfadeler', 'Kareköklü İfadeler', 'Parçada Anlam', 'Basınç'], ['Üslü İfadeler', 'Parçada Anlam', 'Basınç']),
  ],
  'kerem.a27': [
    sinav('k1', -23, 'Örnek Yayın A', 'Örnek Deneme 1', '6/2 3/2 2/0 4/2 8/4 6/2', ['Parçada Anlam', 'Çarpanlar ve Katlar'], ['Çarpanlar ve Katlar', 'Parçada Anlam']),
    sinav('k2', -9, 'Örnek Yayın B', 'Örnek Sayısal 1', '- - - - 7/4 5/2', ['Üslü İfadeler'], ['Üslü İfadeler'], 'sayisal'),
    sinav('k3', -2, 'Örnek Yayın A', 'Örnek Deneme 2', '6/1 3/1 1/1 3/2 7/4 5/1', ['Üslü İfadeler', 'Parçada Anlam', 'Basınç'], ['Üslü İfadeler', 'Parçada Anlam', 'Basınç']),
  ],
  'toprak.s27': [sinav('t1', -9, 'Örnek Yayın A', 'Örnek TYT 1', '9/3 5/4 12/6 6/4', ['Paragraf', 'Problemler'], ['Problemler', 'Paragraf'])],
  'irmak.y27': [
    sinav('i1', -30, 'Örnek Yayın A', 'Örnek TYT 1', '8/2 4/3 9/5 5/2', ['Problemler'], ['Problemler']),
    sinav('i2', -16, 'Örnek Yayın A', 'Örnek TYT 2', '7/1 4/2 8/4 4/2', ['Paragraf', 'Problemler'], ['Problemler', 'Paragraf']),
    sinav('i3', -3, 'Örnek Yayın A', 'Örnek TYT 3', '5/1 3/2 6/3 3/2', ['Paragraf', 'Hareket ve Kuvvet'], ['Paragraf', 'Hareket ve Kuvvet']),
  ],
  'irmak.y27/ayt': [
    sinav('ia1', -23, 'Örnek Yayın A', 'Örnek AYT 1', '10/8 4/4 5/3 4/2', ['Trigonometri', 'Vektörler'], ['Trigonometri', 'Vektörler']),
    sinav('ia2', -2, 'Örnek Yayın A', 'Örnek AYT 2', '9/6 4/3 4/2 3/2', ['Logaritma', 'Atışlar', 'Gazlar'], ['Logaritma', 'Atışlar', 'Gazlar']),
  ],
};

export const ornekSinavlar = (id: string, pazartesi: string): Sinav[] =>
  (ORNEK[id] ?? []).map(({ gun, sayi, ...x }) => {
    const tarih = gunEkle(pazartesi, gun);
    return { ...x, tarih, dersler: sayilar(sayi, dersleri(id, 'sayisal')), bilinmeyen: [], oneri: x.secili, kayit: tarih + 'T17:15:00.000Z' };
  });

/** Elif Naz'ın yeni denemesi, konuları seçilmiş. */
export const yeniSinav = (tarih: string, kayit: string): Sinav => ({
  id: 'e4', yayin: 'Örnek Dershane', ad: 'Örnek Deneme 4', tarih, kapsam: 'tam', dersler: sayilar('5/2 3/0 0/1 2/1 6/3 4/2'), kayit,
  isaret: ['Üslü İfadeler', 'Veri Analizi', 'Parçada Anlam', 'DNA ve Genetik Kod'], bilinmeyen: [], oneri: ['Üslü İfadeler', 'Parçada Anlam', 'DNA ve Genetik Kod'], secili: ['Üslü İfadeler', 'Parçada Anlam', 'DNA ve Genetik Kod'],
});

export const sinavTemeli = (id: string, tarih: string, sinavlar: Sinav[], alan?: Alan): DenemelerBilgisi => ({
  ...SINAV_AYARI, tarih, dersler: dersleri(id, alan), sinavlar,
  ...(yksMi(id) ? { goturme: 4, tur: id.endsWith('/ayt') ? 'AYT' : 'TYT', alan, biten: YKS_BITEN } : { biten: id === 'elif.n27' ? [...BITEN, 'Basınç', 'Zekât ve Sadaka'] : BITEN }),
});

// --- Uydurma karneler. Metin, PDF'ten çıkacak yazının yerine geçer ve gerçek kurallarla okunur.

const netYazisi = (n: number) => n.toFixed(2).replace('.', ',');
const gunYaz = (tarih: string) => tarih.split('-').reverse().join('.');
const BELIRSIZ = 'Dönemin olaylarını neden ve sonuçlarıyla yorumlar';

interface Karne { yayin: string; ad: string; tarih: string; kisi: string; sinif?: string; no?: string; sayi: string; kazanimlar?: string[]; /** Okunan yazıyı bozar. */ boz?: (s: string) => string }

function karneMetni({ yayin, ad, tarih, kisi, sinif, no, sayi, kazanimlar = [], boz = (s) => s }: Karne) {
  const d = sayilar(sayi);
  const net = (a: string) => dersi(a).soru - d[a][0] - d[a][1] - d[a][0] / 3;
  const dersi = (a: string) => DERSLER.find((x) => x.ad === a)!;
  const adlar = kapsamDersleri({ dersler: DERSLER, goturme: 3 }, 'tam');
  return boz([
    `Yayın: ${yayin}`, `Deneme: ${ad}`, `Tarih: ${gunYaz(tarih)}`, `Ad Soyad: ${kisi}`,
    sinif && `Sınıf: ${sinif}`, no && `Okul No: ${no}`, 'TC Kimlik No: 00000000000', 'Kurum sırası: 14   İl sırası: 1203',
    'Ders Soru Doğru Yanlış Boş Net',
    ...adlar.map((a) => `${a} ${dersi(a).soru} ${dersi(a).soru - d[a][0] - d[a][1]} ${d[a][0]} ${d[a][1]} ${netYazisi(net(a))}`),
    `Toplam ${netYazisi(adlar.reduce((t, a) => t + net(a), 0))}`,
    ...kazanimlar,
  ].filter(Boolean).join('\n'));
}

const ELIF_KAZANIM = [
  'Matematik | Üslü ifadelerle ilgili temel kuralları anlar | 2 1', 'Matematik | Veri analizi yapar | 2 1', 'Matematik | Kareköklü ifadeleri kullanır | 1 1', 'Matematik | Çarpanlar ve katları bulur | 1 0',
  'Türkçe | Parçada anlamı bulur | 3 1', 'Türkçe | Fiilimsileri kavrar | 1 1', 'Fen | DNA ve genetik kodu açıklar | 2 1', 'Fen | Mevsimler ve iklimi açıklar | 1 1',
  'İngilizce | Friendship: davete yanıt verir | 2 1', `İnkılap | ${BELIRSIZ} | 2 0`,
];
const elifKarnesi = (tarih: string): Karne => ({ yayin: 'Örnek Dershane', ad: 'Örnek Deneme 4', tarih, kisi: 'ELİF NAZ NALBANT', sinif: '8/A', sayi: '5/2 3/0 0/1 2/1 6/3 4/2', kazanimlar: ELIF_KAZANIM });

const yksKarnesi = (id: string, tarih: string) => {
  const ayt = id.endsWith('/ayt');
  // Sayısal öğrencisinin AYT karnesinde çözmediği testler de yazar.
  const satir = ({ ad, soru, bolum }: KonuluDers) => (ayt && bolum === 'sozel' ? `${ad} ${soru} 0 0 ${soru} 0,00` : `${ad} ${soru} ${soru - 6} 4 2 ${netYazisi(soru - 7)}`);
  return [
    'Yayın: Örnek Yayın A', `Deneme: Örnek ${ayt ? 'AYT' : 'TYT'} 4`, `Tarih: ${gunYaz(tarih)}`, `Ad Soyad: ${id.startsWith('irmak') ? 'IRMAK SAYAR' : 'TOPRAK ERİM'}`,
    'Ders Soru Doğru Yanlış Boş Net', ...(ayt ? AYT : TYT).map(satir),
    ...(ayt ? ['Matematik | Trigonometri: dönüşüm formüllerini kullanır | 3 1', 'Fizik | Atışlar hareketini çözümler | 2 1', 'Kimya | Gazlar yasasını uygular | 2 0'] : ['Matematik | Problemler kurar ve çözer | 3 1', 'Türkçe | Paragraf yorumlar | 3 1']),
  ].join('\n');
};

/** Öğrencinin yüklediği dosyadan çıkan yazı. Dosya okunmaz, yalnız adı örnek hâli seçer. */
export function ornekKarne(id: string, dosya: string, tarih = bugunTarihi()): string {
  if (/hata/i.test(dosya)) return 'Ad Soyad: ELİF NAZ NALBANT';
  if (/degil|değil/i.test(dosya)) return 'Okul gezisi izin belgesi';
  if (yksMi(id)) return yksKarnesi(id, tarih);
  if (/baska|başka/i.test(dosya)) return karneMetni({ ...elifKarnesi(tarih), kisi: 'ALP KURT' });
  if (id === 'kerem.a27')
    return karneMetni({
      yayin: 'Örnek Yayın A', ad: 'Örnek Deneme 3', tarih, kisi: 'KEREM AKIN', sayi: '6/1 3/1 1/1 3/2 6/4 5/1',
      kazanimlar: ['Matematik | Üslü ifadelerle ilgili temel kuralları anlar | 3 1', 'Matematik | Kareköklü ifadeleri kullanır | 2 2', 'Türkçe | Parçada anlamı bulur | 4 0', 'Fen | Basıncı açıklar | 3 1', 'Fen | Mevsimler ve iklimi açıklar | 2 0'],
    });
  return karneMetni({ ...elifKarnesi(tarih), boz: (s) => s.replace('Matematik 20 11 6 3', 'Matematik 20 11 ? 3') });
}

// Ad | sınıf | netin üç katı
const SINIF = 'Elif Naz Nalbant|A|163,Alp Kurt|A|181,Arda Çelik|A|140,Berra Koç|A|202,Bora Aksoy|A|155,Ceylin Uslu|A|188,Duru Er|A|171,Emir Polat|A|129,Göktuğ Ak|A|166,Hira Sönmez|A|210,İpek Tan|A|176,Kaan Bulut|A|148,Lara Güneş|A|193,Nehir Taş|A|159,Poyraz Işık|A|137,Ada Yurt|B|184,Asya Demir|B|170,Batu Eren|B|133,Can Özer|B|152,Doğa Kılıç|B|199,Eylül Sarı|B|178,İdil Korkmaz|B|164,Kuzey Ateş|B|145,Masal Yücel|B|206,Ömer Dinç|B|157,Selin Akın|B|190,Tuna Bilgin|B|168,Yaman Öz|B|142'
  .split(',').map((x) => x.split('|'));

export const KARNE_KISILERI: KarneKisisi[] = [
  ...SINIF.map(([ad, s], i) => ({ id: i ? 'o' + i : 'elif.n27', ad, sinif: '8/' + s })),
  { id: 'mert-a', ad: 'Mert Aydın', sinif: '8/A' }, { id: 'mert-b', ad: 'Mert Aydın', sinif: '8/B' },
  { id: 'zeynep', ad: 'Zeynep Kaya', sinif: '8/B' }, { id: 'zehra', ad: 'Zehra Kaya', sinif: '8/B' },
  { id: 'defne', ad: 'Defne Yalçın', sinif: '8/B' }, { id: 'baran', ad: 'Baran Şahin', sinif: '8/A' },
];

/** Netin üç katını veren yanlış ve boşlar, derslere sırayla dağıtılır. */
function nettenSayi(uc: number) {
  const kayip = 270 - uc;
  const bos = (3 * kayip) % 4;
  const l = DERSLER.map(() => [0, 0]);
  const pay = [0, 4, 5, 1, 4, 5, 2, 0, 3];
  for (let i = 0; i < (kayip - 3 * bos) / 4; i++) l[pay[i % 9]][0]++;
  for (let i = 0; i < bos; i++) l[pay[i]][1]++;
  return l.map((x) => x.join('/')).join(' ');
}

/** Toplu dosyanın sayfaları: 28'i hazır çıkar, 4'ü koça sorulur. */
export function ornekSayfalar(tarih = bugunTarihi()): string[] {
  const ortak = { yayin: 'Örnek Dershane', ad: 'Örnek Deneme 4', tarih };
  const buyuk = (s: string) => s.toLocaleUpperCase('tr');
  const sinif = SINIF.map(([kisi, s, uc], i) =>
    i ? karneMetni({ ...ortak, kisi: buyuk(kisi), sinif: '8/' + s, no: String(100 + i), sayi: nettenSayi(Number(uc)), kazanimlar: i < 19 ? [`İnkılap | ${BELIRSIZ} | 1 0`] : [] }) : karneMetni(elifKarnesi(tarih)));
  return [
    ...sinif,
    karneMetni({ ...ortak, kisi: 'MERT AYDIN', sayi: nettenSayi(146) }),
    karneMetni({ ...ortak, kisi: 'Z. KAYA', sinif: '8/B', sayi: nettenSayi(177) }),
    karneMetni({ ...ortak, kisi: 'DEFNE YALÇIN', sinif: '8/B', sayi: '4/2 2/1 1/0 2/1 5/2 5/1', boz: (s) => s.replace('Fen 20 14 5 1', 'Fen 20 14 5 2') }),
    'Yayın: Örnek Dershane\nDeneme: Örnek Deneme 4\nTarih: ' + gunYaz(tarih) + '\nAd Soyad: BARAN ŞAHİN\nSınıf: 8/A',
  ];
}
