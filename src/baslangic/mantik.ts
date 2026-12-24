import type { BaslangicKarari, BaslangicProfili, BaslangicYaniti, Kitap } from '../servis';

// Başlangıç sorularının kuralları: hangi soru sorulur, günlük sınır, dinlenme, boş kalanlar.

export type Soru = 'sinif' | 'okul' | 'dershane' | 'kitap' | 'gun';
type P = BaslangicProfili;
type Y = BaslangicYaniti;

export const GUNLER = ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar'];
export const KISA_GUNLER = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];
const HEPSI = [0, 1, 2, 3, 4, 5, 6];
const kucuk = (s: string) => s.toLocaleLowerCase('tr');
export const gunListesi = (g: number[]) => g.map((i) => kucuk(GUNLER[i])).join(', ');
const buyuk = (s: string) => s.charAt(0).toLocaleUpperCase('tr') + s.slice(1);

export const bosYanit = (): Y => ({ dershaneGunleri: [], kitaplar: [], yeniKitaplar: [], baslanan: [], gunSayilari: {} });

export const sorular = (p: P): Soru[] => ['sinif', ...(p.okulSor ? ['okul' as const] : []), 'dershane', 'kitap', 'gun'];

export const dersGunleri = (y: Y) => (y.dershane === 'evet' ? y.dershaneGunleri : []);

/** Dershane belli değilken dershaneli sınırı geçerlidir: az olan güvenlidir. Açık lisede hafta sonu ayrılmaz. */
export function gunSiniri(p: P, y: Y, g: number) {
  const s = y.dershane === 'hayir' ? p.sinir.dershanesiz : p.sinir.dershaneli;
  if (dersGunleri(y).includes(g)) return s.ders;
  return g > 4 && y.okul !== 'acik' ? s.haftasonu : s.okul;
}

/** Varsayılan pazar. O gün ders varsa cumartesi, sonra pazartesiden ilk derssiz gün. */
export function dinlenmeGunu(y: Y) {
  const d = dersGunleri(y);
  if (y.dinlenme !== undefined && (d.length === 7 || !d.includes(y.dinlenme))) return y.dinlenme;
  return [6, 5, 0, 1, 2, 3, 4].find((g) => !d.includes(g)) ?? 6;
}

/** Günlük görev sayıları. Dokunulmayan gün sınırdadır, dinlenme günü 0'dır. */
export const haftaSayilari = (p: P, y: Y) => HEPSI.map((g) => (g === dinlenmeGunu(y) ? 0 : Math.min(gunSiniri(p, y, g), y.gunSayilari[g] ?? Infinity)));
export const toplam = (a: number[]) => a.reduce((x, z) => x + z, 0);

/** Dershane yanıtı değişince günler de değiştiyse nedenini söyler. */
export function gunDegisimi(p: P, once: Y, sonra: Y): string {
  if (sonra.gun !== 'uygun') return '';
  const [a, b] = [haftaSayilari(p, once), haftaSayilari(p, sonra)];
  if (String(a) === String(b)) return '';
  const din = dinlenmeGunu(sonra);
  const azalan = HEPSI.filter((g) => g !== din && b[g] < a[g]);
  const yeniDers = azalan.filter((g) => dersGunleri(sonra).includes(g) && !dersGunleri(once).includes(g));
  const c: string[] = [];
  if (yeniDers.length) c.push(`${buyuk(gunListesi(yeniDers))} dershane günün oldu. En çok ${gunSiniri(p, sonra, yeniDers[0])} görev.`);
  if (azalan.length > yeniDers.length) c.push(yeniDers.length ? 'Diğer günlerin de azaldı.' : 'Bazı günlerin azaldı.');
  if (din !== dinlenmeGunu(once)) c.push(`Dinlenme günün artık ${kucuk(GUNLER[din])}.`);
  if (!azalan.length && toplam(b) > toplam(a)) c.push('Bazı günlerin arttı.');
  return [...c, 'Günlerine bir daha bak.'].join(' ');
}

export const secilenKitaplar = (p: P, y: Y): Kitap[] => [
  ...p.kitaplar.filter((k) => y.kitaplar.includes(k.id)),
  ...y.yeniKitaplar.map((ad) => ({ id: 'yeni-' + ad, ders: 'Eklediklerin', ad, not: 'Koçunun onayını bekliyor' })),
];

/** Koçun bildiği ile öğrencinin söylediği tutmuyor. */
export const dershaneFarkli = (p: P, y: Y) => p.dershaneyeGidiyor !== undefined && (y.dershane === 'evet' || y.dershane === 'hayir') && (y.dershane === 'evet') !== p.dershaneyeGidiyor;

export const yanitsizlar = (p: P, y: Y) => sorular(p).filter((s) => !y[s]);

/** Koçla tamamlanacak sorular: boş geçilen ya da "belli değil" denen. */
export const eksikler = (p: P, y: Y) =>
  sorular(p).filter(
    (s) =>
      !y[s] ||
      (s === 'dershane' && (y.dershane === 'belirsiz' || (y.dershane === 'evet' && !!y.gunlerBelirsiz))) ||
      (s === 'kitap' && (y.kitap === 'sonra' || (y.kitap === 'var' && !secilenKitaplar(p, y).length))) ||
      (s === 'gun' && y.gun !== 'uygun'),
  );

/** İki yanıt koç için aynı mı? Görünen sayılara bakılır. */
export const ayni = (p: P, a: Y, b: Y) => {
  const iz = (y: Y) => JSON.stringify([y.sinif, y.okul, y.dershane, !!y.dershaneDegisti, y.dershaneGunleri, !!y.gunlerBelirsiz, y.kitap, [...y.kitaplar].sort(), y.yeniKitaplar, [...y.baslanan].sort(), !!y.hatirlamiyor, y.gun, haftaSayilari(p, y)]);
  return iz(a) === iz(b);
};

const kisaAd = (ad: string) => ad.replace(' Soru Bankası', '').replace('Örnek ', '');

export interface OzetSatiri { soru: Soru; ad: string; deger: string; not: string }

/** Son kontrol. Koçun ekranında aynı satırlar "sen" demeden yazar. */
export function ozetSatirlari(p: P, y: Y, koc = false): OzetSatiri[] {
  const bos = koc ? 'Yanıtlamadı' : 'Koçunla tamamlayacaksınız.';
  const k = secilenKitaplar(p, y);
  const hafta = toplam(haftaSayilari(p, y));
  const satir: Record<Soru, [string, string, string]> = {
    sinif: [koc ? 'Sınavı' : 'Sınavın', y.sinif || !koc ? p.kisa : bos, y.sinif === 'yanlis' ? (koc ? 'Yanlış dedi' : 'Yanlış dedin, koçun bakacak') : ''],
    okul: ['Okul', y.okul === 'okul' ? 'Okula gidiyor' + (koc ? '' : 'um') : y.okul === 'acik' ? 'Açık lise' : bos, ''],
    dershane: [
      'Dershane',
      y.dershane === 'evet' ? (y.gunlerBelirsiz ? `Gidiyor${koc ? '' : 'um'}, günler belli değil` : buyuk(gunListesi(y.dershaneGunleri)))
      : y.dershane === 'hayir' ? 'Gitmiyor' + (koc ? '' : 'um')
      : y.dershane ? 'Henüz belli değil' : bos,
      y.dershaneDegisti ? (koc ? 'Değişti dedi' : 'Değişti dedin, koçun bakacak')
      : dershaneFarkli(p, y) ? (koc ? 'Sendeki bilgi farklı' : 'Koçundaki bilgi farklı, birlikte bakacaksınız')
      : !koc && (y.dershane === 'belirsiz' || (y.dershane === 'evet' && y.gunlerBelirsiz)) ? bos : '',
    ],
    kitap: [
      koc ? 'Kitapları' : 'Kitapların',
      y.kitap === 'yok' ? (koc ? 'Kitabı yok' : 'Kitabım yok') : y.kitap === 'var' && k.length ? k.map((x) => kisaAd(x.ad)).join(', ') : bos,
      y.kitap !== 'var' || !k.length ? ''
      : y.hatirlamiyor ? (koc ? 'Başladıklarını hatırlamıyor' : 'Başladıklarını hatırlamıyorsun')
      : y.baslanan.length ? `${koc ? 'Başladıkları' : 'Başladıkların'}: ${y.baslanan.map(kisaAd).join(', ')}`
      : koc ? 'Hiçbirine başlamadı' : 'Hiçbirine başlamadın',
    ],
    gun: [koc ? 'Günleri' : 'Günlerin', y.gun !== 'uygun' ? bos : hafta ? `Haftada en çok ${hafta} görev, ${kucuk(GUNLER[dinlenmeGunu(y)])} dinlenme` : 'Bu hafta hiç gün yok', ''],
  };
  return sorular(p).map((soru) => ({ soru, ad: satir[soru][0], deger: satir[soru][1], not: satir[soru][2] }));
}

export interface KocIsi { tur: 'sinif' | 'dershane' | 'belirsiz' | 'programGir'; yazi: string }

/** Öneriyi durduran işler. Sınıf ve dershane yanlışsa bütün program yanlış kurulur. */
export function kocIsleri(ad: string, p: P, y: Y, kararlar: BaslangicKarari[]): KocIsi[] {
  const isler: KocIsi[] = [];
  if (y.sinif === 'yanlis' && !kararlar.includes('sinifKalsin')) isler.push({ tur: 'sinif', yazi: `${ad} sınıfının ya da sınavının yanlış olduğunu söyledi.` });
  const kalsin = kararlar.includes('dershaneKalsin');
  const gidiyor = kararlar.includes('gidiyor') || (!kararlar.includes('gitmiyor') && (kalsin && p.dershaneyeGidiyor !== undefined ? p.dershaneyeGidiyor : y.dershane === 'evet'));
  if (y.dershaneDegisti && !kalsin) isler.push({ tur: 'dershane', yazi: `${ad} dershane günlerinin değiştiğini söyledi.` });
  else if (dershaneFarkli(p, y) && !kalsin) isler.push({ tur: 'dershane', yazi: `${ad} dershane için sendekinden farklı yanıt verdi.` });
  else if (!p.dershaneGunleri && gidiyor) isler.push({ tur: 'programGir', yazi: `${ad} dershaneye gidiyor. Dershane programını gir.` });
  else if (!p.dershaneGunleri && y.dershane !== 'hayir' && y.dershane !== 'evet' && !kararlar.includes('gitmiyor')) isler.push({ tur: 'belirsiz', yazi: `${ad} dershaneye gidiyor mu?` });
  return isler;
}

/** Öneriyi durdurmayan, koçun bilmesi gerekenler. Öğrenciye gösterilmez. */
export function kocNotlari(p: P, y: Y): string[] {
  const n: string[] = [];
  const t = toplam(haftaSayilari(p, y));
  const enCok = toplam(haftaSayilari(p, { ...y, gunSayilari: {} }));
  if (y.gun !== 'uygun') n.push('Günlerini yanıtlamadı. Bu sayılar tahmin. Önce sor.');
  else if (t < enCok / 2) n.push(`Haftada ${t} görev seçti, en çoğu ${enCok}. Görüşmede sor.`);
  if (y.kitap === 'var' && (y.hatirlamiyor || y.baslanan.length)) n.push('Başladığı kitaplarda kaldığı testi sor.');
  for (const ad of y.yeniKitaplar) n.push(`Kitabı onayla: ${ad}`);
  for (const k of secilenKitaplar(p, y)) if (k.eski) n.push(`Eski programa göre: ${k.ad}. Hangi testler işe yarar, bak.`);
  return n;
}

/** Aramada ı/i, ş/s gibi harfler ve büyük/küçük harf aynı sayılır. */
export const sade = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i').trim();
