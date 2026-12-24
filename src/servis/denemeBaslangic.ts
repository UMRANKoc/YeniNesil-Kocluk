import type { BaslangicProfili, GunSiniri, Kitap } from './tipler';

// Bütün kişiler ve kitaplar uydurmadır.

const k = (id: string, ders: string, ad: string, not: string, eski?: boolean): Kitap => ({ id, ders, ad: 'Örnek ' + ad, not, eski });
const LGS = [
  k('tr', 'Türkçe', 'Türkçe Soru Bankası', '2026 basımı'), k('pa', 'Türkçe', 'Paragraf Kitabı', '2026 basımı'), k('ma', 'Matematik', 'Matematik Soru Bankası', '2026 basımı'),
  k('fe', 'Fen Bilimleri', 'Fen Soru Bankası', '2025 basımı'), k('in', 'İnkılap Tarihi', 'İnkılap Tarihi Soru Bankası', '2026 basımı'),
  k('di', 'Din Kültürü', 'Din Kültürü Soru Bankası', '2026 basımı'), k('en', 'İngilizce', 'İngilizce Soru Bankası', '2026 basımı'),
];
const LGS_2028 = [
  k('m7', 'Matematik', 'Matematik 7 Soru Bankası', 'Maarif, 2026 basımı'), k('e7', 'Matematik', 'Yaprak Test Matematik 7', 'Eski program, 2023 basımı', true),
  k('t7', 'Türkçe', 'Türkçe 7 Soru Bankası', 'Maarif, 2026 basımı'), k('f7', 'Fen Bilimleri', 'Fen 7 Soru Bankası', 'Maarif, 2026 basımı'),
];
const YKS = [
  k('tt', 'TYT', 'TYT Türkçe Soru Bankası', '2026 basımı'), k('tm', 'TYT', 'TYT Matematik Soru Bankası', '2026 basımı'),
  k('am', 'AYT', 'AYT Matematik Soru Bankası', '2026 basımı'), k('af', 'AYT', 'AYT Fizik Soru Bankası', '2025 basımı'),
];
const s = (ders: number, okul: number, haftasonu: number): GunSiniri => ({ ders, okul, haftasonu });
const orta = { sinir: { dershaneli: s(2, 3, 3), dershanesiz: s(2, 3, 3) }, gorevDakika: '10-25', okulSor: false };
const sekiz = { ...orta, cumle: "8. sınıftasın, 2027 LGS'ye hazırlanıyorsun.", kisa: '8. sınıf, 2027 LGS', kitaplar: LGS };

export const PROFILLER: Record<string, BaslangicProfili> = {
  'elif.n27': { ...sekiz, dershaneGunleri: [1, 3, 5] },
  'kerem.a27': sekiz,
  'ada.m28': { ...orta, cumle: "7. sınıftasın, 2028 LGS'ye hazırlanıyorsun.", kisa: '7. sınıf, 2028 LGS', kitaplar: LGS_2028, dershaneyeGidiyor: true },
  'toprak.s27': { cumle: "12. sınıftasın, 2027 YKS'ye hazırlanıyorsun.", kisa: '12. sınıf, 2027 YKS', okulSor: true, sinir: { dershaneli: s(2, 3, 4), dershanesiz: s(2, 4, 5) }, gorevDakika: '40', kitaplar: YKS },
  'irmak.y27': { cumle: "Mezunsun, 2027 YKS'ye hazırlanıyorsun.", kisa: 'Mezun, 2027 YKS', okulSor: false, sinir: { dershaneli: s(3, 6, 6), dershanesiz: s(3, 6, 6) }, gorevDakika: '40', kitaplar: YKS },
};
