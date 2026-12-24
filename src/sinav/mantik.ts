import { bulunma, kullaniciAdiDuzelt, saatte } from '../ortak/metin';
import { dersNeti, egilim, kapsamYazisi, netYaz, tamMi, toplamNet } from '../ortak/net';
import { bugunTarihi, gunEkle, kisaTarih, saatYaz } from '../ortak/tarih';
import type { DenemelerBilgisi, KarneKazanimi, KonuluDers, Sinav, SinavIsi, SinavSonucu } from '../servis';

// Deneme kuralları: giriş, 3 konu önerisi, veliye açılma, düzeltme izi.
// Net ve eğilim hesabı ortak/net.ts içindedir, veli ekranı da onu kullanır.

export type B = Pick<DenemelerBilgisi, 'dersler' | 'goturme'>;
type D = Sinav['dersler'];
export type Kapsam = Sinav['kapsam'];
export const KAPSAMLAR: Record<Kapsam, string> = { tam: 'Tam deneme', sozel: 'Yalnız sözel', sayisal: 'Yalnız sayısal', tek: 'Tek ders' };

export const kapsamDersleri = (b: B, kapsam: Kapsam, tek?: string) =>
  kapsam === 'tek' ? [tek!] : b.dersler.filter((d) => kapsam === 'tam' || d.bolum === kapsam).map((d) => d.ad);

/** Bütün dersler aynı bölümdense bölüm sorulmaz: AYT sayısalda "Yalnız sayısal" tam denemenin kendisidir. */
export const kapsamlari = (b: B) =>
  (Object.entries(KAPSAMLAR) as [Kapsam, string][]).filter(([k]) => (k !== 'sozel' && k !== 'sayisal') || new Set(b.dersler.map((d) => d.bolum)).size > 1);

export const dersi = (b: B, ad: string): KonuluDers => b.dersler.find((d) => d.ad === ad)!;
export const kacan = (d: D, ad: string) => (d[ad] ? d[ad][0] + d[ad][1] : 0);
export const konuDersi = (b: B, konu: string) => b.dersler.find((d) => d.konular.includes(konu))!.ad;
export const kacanVar = (d: D) => Object.keys(d).some((ad) => kacan(d, ad) > 0);
/** "5 yanlış, 2 boş" */
export const kacanYazisi = ([y, b]: [number, number]) => [y && `${y} yanlış`, b && `${b} boş`].filter(Boolean).join(', ');

/** Silinmeyenler, eskiden yeniye. Aynı gün girilenlerde kayıt sırası geçerli. */
export const sirali = (l: Sinav[]) => l.filter((x) => !x.silindi).sort((a, b) => a.tarih.localeCompare(b.tarih) || a.kayit.localeCompare(b.kayit));
/** İtiraz edilen karne koç bakana dek hiçbir hesaba girmez. */
const sayilan = (l: Sinav[]) => sirali(l).filter((x) => !x.itiraz);

/** Sıradaki ad: aynı yayının aynı türdeki son adının numarası bir artar. */
export function adOner(sinavlar: Sinav[], yayin: string, kapsam: Kapsam, tek: string) {
  const ayni = sirali(sinavlar).filter((x) => x.yayin === yayin && x.kapsam === kapsam && (kapsam !== 'tek' || x.dersler[tek]));
  const kok = ayni.map((x) => /^(.*?)\s*\d+$/.exec(x.ad)?.[1]).filter(Boolean).at(-1) ?? { tam: 'Deneme', sozel: 'Sözel', sayisal: 'Sayısal', tek }[kapsam];
  const no = ayni.map((x) => (x.ad.startsWith(kok) ? parseInt(x.ad.slice(kok.length)) || 0 : 0));
  return `${kok} ${Math.max(0, ...no) + 1}`;
}

// --- Yanlış ve boş girişi

/** Yazılmakta olan sayılar. yok: bu ders çözülmedi. */
export type Giris = Record<string, [string, string] | 'yok' | undefined>;

/** Biri yazıldıysa öteki görünür biçimde 0 olur. */
export function tamamla(g: Giris, ad: string): Giris {
  const e = g[ad];
  return !e || e === 'yok' || (e[0] && e[1]) ? g : { ...g, [ad]: [e[0] || '0', e[1] || '0'] };
}
export const doluMu = (e: Giris[string]) => e === 'yok' || (!!e && !!e[0] && !!e[1]);
export const sayilari = (e: Giris[string]): [number, number] | undefined => (e && e !== 'yok' && e[0] && e[1] ? [Number(e[0]), Number(e[1])] : undefined);
export const fazlaMi = (b: B, g: Giris, ad: string) => {
  const e = g[ad];
  return !!e && e !== 'yok' && Number(e[0]) + Number(e[1]) > dersi(b, ad).soru;
};
export type Denetim = { tur: 'hicYok' } | { tur: 'fazla' | 'bos'; ders: string } | { tur: 'tamam'; dersler: D };

export function denetle(b: B, adlar: string[], g: Giris): Denetim {
  if (!adlar.some((a) => g[a])) return { tur: 'hicYok' };
  const fazla = adlar.find((a) => fazlaMi(b, g, a));
  if (fazla) return { tur: 'fazla', ders: fazla };
  const bos = adlar.find((a) => !g[a]);
  if (bos) return { tur: 'bos', ders: bos };
  const dersler: D = {};
  for (const a of adlar) {
    const s = sayilari(g[a]);
    if (s) dersler[a] = s;
  }
  return Object.keys(dersler).length ? { tur: 'tamam', dersler } : { tur: 'hicYok' };
}

/** Ad ya da tarih aynı ve ortak ders varsa büyük olasılıkla aynı denemedir. */
export const ayniDeneme = (l: Sinav[], t: { id?: string; tarih: string; ad: string; yayin: string }, adlar: string[]) =>
  sirali(l).find((x) => x.id !== t.id && (x.tarih === t.tarih || (x.ad.trim() === t.ad.trim() && x.yayin.trim() === t.yayin.trim())) && adlar.some((a) => x.dersler[a]));

// --- 3 konu

/** Bir kazanımın kaçan soru toplamı dersinkini aşıyorsa o dersin kazanımları kullanılmaz. */
export const gecerliKazanimlar = (d: D, l: KarneKazanimi[]) =>
  l.filter((k) => l.filter((x) => x.ders === k.ders).reduce((t, x) => t + x.yanlis + x.bos, 0) <= kacan(d, k.ders));
export const kazanimKonulari = (l: KarneKazanimi[]) => [...new Set(l.filter((k) => k.konu && k.yanlis + k.bos > 0).map((k) => k.konu!))];

/** Karnede konu başına kaçan soru yazar, elle işaret 1 sayılır. */
export const konuKacan = (x: Sinav, konu: string) =>
  !x.isaret.includes(konu) ? 0 : (x.kazanimlar ?? []).filter((k) => k.konu === konu).reduce((t, k) => t + k.yanlis + k.bos, 0) || 1;

/** x'ten önceki 2 deneme. */
function oncekiler(l: Sinav[], x: Sinav) {
  const s = sirali(l);
  return s.slice(0, s.findIndex((y) => y.id === x.id)).filter((y) => !y.itiraz).slice(-2);
}
export const tekrarEdiyor = (l: Sinav[], x: Sinav, konu: string) => oncekiler(l, x).some((y) => y.isaret.includes(konu));

/** Yalnız işlenmiş konular. Son 3 denemede en çok kaçan önce; ders başına önce 1, en çok 2. */
export function konuOner(b: DenemelerBilgisi, x: Sinav): string[] {
  const sira = b.dersler.flatMap((d) => d.konular);
  const d = (k: string) => dersi(b, konuDersi(b, k));
  const once = oncekiler(b.sinavlar, x);
  const puan = (k: string) => [...once, x].reduce((t, y) => t + konuKacan(y, k), 0);
  const gecme = (k: string) => once.filter((y) => y.isaret.includes(k)).length;
  const adaylar = x.isaret
    .filter((k) => b.biten.includes(k) && kacan(x.dersler, d(k).ad) > 0)
    .sort((p, q) =>
      puan(q) - puan(p) ||
      gecme(q) - gecme(p) ||
      d(q).katsayi - d(p).katsayi ||
      kacan(x.dersler, d(q).ad) - kacan(x.dersler, d(p).ad) ||
      sira.indexOf(p) - sira.indexOf(q));
  const secilen: string[] = [];
  for (const enCok of [1, 2])
    for (const k of adaylar)
      if (secilen.length < 3 && !secilen.includes(k) && secilen.filter((y) => d(y).ad === d(k).ad).length < enCok) secilen.push(k);
  return secilen;
}

/** Konu adımına yeniden girilince elle seçilenler korunur, kalan yer öneriyle dolar. */
export function konuAcilisi(b: DenemelerBilgisi, x: Sinav): { oneri: string[]; secili: string[] } {
  const oneri = konuOner(b, x);
  if (!x.secili) return { oneri, secili: oneri };
  const gecerli = x.secili.filter((k) => kacan(x.dersler, konuDersi(b, k)) > 0);
  if (!x.oneri || x.oneri.join() === oneri.join()) return { oneri, secili: gecerli };
  const elle = gecerli.filter((k) => !x.oneri!.includes(k));
  return { oneri, secili: [...elle, ...oneri.filter((k) => !elle.includes(k))].slice(0, 3) };
}

/** Önerilen konunun neden önerildiği. */
export function konuNedeni(b: DenemelerBilgisi, x: Sinav, konu: string) {
  if (!b.biten.includes(konu)) return 'Önce konuyu öğreneceksin';
  if (!x.isaret.includes(konu)) return 'Sen ekledin';
  const tekrar = tekrarEdiyor(b.sinavlar, x, konu);
  if (x.kazanimlar) return `Bu denemede ${konuKacan(x, konu)} soru kaçtı${tekrar ? ', öncekilerde de çıktı' : ''}`;
  return tekrar ? 'Son denemelerinde de çıktı' : `Bu derste ${kacan(x.dersler, konuDersi(b, konu))} soru kaçtı`;
}

/** "Geçen sefer seçtiğin Basınç bu kez işaretlenmedi." */
export function iyiHaber(b: B, l: Sinav[]) {
  const [once, son] = sirali(l).slice(-2);
  if (!son?.secili || son.itiraz) return '';
  const k = once.secili?.find((y) => son.dersler[konuDersi(b, y)] && !son.isaret.includes(y) && !son.bilinmeyen.includes(konuDersi(b, y)));
  return k ? `Geçen sefer seçtiğin ${k} bu kez işaretlenmedi.` : '';
}

/** Öğrencinin gördüğü eğilim. Netler cümlede yazar. */
export function egilimCumlesi(b: DenemelerBilgisi) {
  const e = egilim({ ...b, sinavlar: sayilan(b.sinavlar) });
  if (e.tur === 'eksik') return `Eğilim için aynı yayından 3 tam deneme gerekiyor. Şu an ${e.kac ? `${e.kac} var (${e.yayin}).` : 'hiç yok.'}`;
  const netler = sayilan(b.sinavlar).filter((x) => tamMi(b, x) && x.yayin === e.yayin).slice(-3).map((x) => netYaz(toplamNet(b, x.dersler))).join('\u00a0· ');
  return {
    belirsiz: `Son 3 denemede belirgin değişim yok: ${netler}.`,
    artti: `Son 3 denemede netin arttı: ${netler}.`,
    azaldi: `Son 3 denemede netin azaldı: ${netler}. Nedenine koçunla bakın.`,
    dalgali: `Son 3 denemede netin inip çıktı: ${netler}.`,
  }[e.tur];
}

// --- Veli

export const acilisAni = (b: Pick<DenemelerBilgisi, 'veliBekleme'>, x: Pick<Sinav, 'kayit' | 'bekledi'>) => Date.parse(x.kayit) + b.veliBekleme * 3_600_000 + (x.bekledi ?? 0);
/** İtiraz ve silme velinin saatini o anda durdurur. */
export const veliyeAcik = (b: Pick<DenemelerBilgisi, 'veliBekleme'>, x: Sinav, an: number) =>
  !!x.paylasildi || Math.min(an, x.itiraz ? Date.parse(x.itiraz.an) : an, x.silinmeAni ? Date.parse(x.silinmeAni) : an) >= acilisAni(b, x);

/** "yarın 20.15'te" */
export function acilisYazisi(b: Pick<DenemelerBilgisi, 'veliBekleme'>, x: Pick<Sinav, 'kayit' | 'bekledi'>, an: number) {
  const t = new Date(acilisAni(b, x));
  const gun = bugunTarihi(t);
  const bugun = bugunTarihi(new Date(an));
  return `${gun === bugun ? 'bugün' : gun === gunEkle(bugun, 1) ? 'yarın' : kisaTarih(gun)} ${saatte(saatYaz(t))}`;
}

/** Veliye yalnız açılmış denemeler, yalnız göreceği alanlarla gider. */
export function veliyeGiden(b: Pick<DenemelerBilgisi, 'veliBekleme'>, l: Sinav[], an: number): SinavSonucu[] {
  return [...l]
    .sort((p, q) => p.tarih.localeCompare(q.tarih) || p.kayit.localeCompare(q.kayit))
    .filter((x) => veliyeAcik(b, x, an))
    .map(({ id, yayin, tarih, kapsam, dersler, izler, silindi, yukleme, itiraz }) => {
      const ortak = { id, yayin, tarih, kapsam };
      if (silindi) return { ...ortak, dersler: {}, silindi };
      if (itiraz) return { ...ortak, dersler: {}, kontrolde: true };
      return { ...ortak, dersler, izler, yukleme: yukleme === tarih ? undefined : yukleme };
    });
}

/** x açıldığında velinin göreceği denemeler: o ana dek açılacak öbürleri de girer. */
export const velininGorecegi = (b: DenemelerBilgisi, x: Sinav, an: number) =>
  veliyeGiden(b, b.sinavlar.map((y) => (y.id === x.id ? { ...y, paylasildi: true } : y)), Math.max(an, acilisAni(b, x)));

/** Veliye açılmış denemede yapılan düzeltmenin izi. */
export function duzeltmeIzi(b: B, eski: Sinav, yeni: Pick<Sinav, 'ad' | 'yayin' | 'tarih' | 'dersler'>) {
  const yaz = (x: { dersler: D }, ad: string) => (x.dersler[ad] ? netYaz(dersNeti(b, ad, x.dersler[ad])) : 'çözülmedi');
  const iz = b.dersler.filter((d) => yaz(eski, d.ad) !== yaz(yeni, d.ad)).map((d) => `${d.ad} ${yaz(eski, d.ad)} idi, ${yaz(yeni, d.ad)} oldu.`);
  if (eski.ad !== yeni.ad) iz.push(`Adı ${eski.ad} idi.`);
  if (eski.yayin !== yeni.yayin) iz.push(`Yayını ${eski.yayin} idi.`);
  if (eski.tarih !== yeni.tarih) iz.push(`Tarihi ${kisaTarih(eski.tarih)} idi.`);
  return iz.join(' ');
}
export const duzeltmeBasligi = (tarih: string) => `${bulunma(kisaTarih(tarih))} düzeltildi.`;
export const tarihVeKapsam = (b: B, x: Sinav) => `${kisaTarih(x.tarih)} · ${kapsamYazisi(b, x)}`;

// --- Kayıt

const sade = (s: string) => kullaniciAdiDuzelt(s).replace(/\s+/g, ' ');
/** Aynı deneme tek kayıttır: karne, aynı tarihte yayını ya da adı aynı kaydın üstüne yazılır. */
export const birlesecek = (l: Sinav[], t: { id: string; yayin: string; ad?: string; tarih: string }) =>
  sirali(l).find((x) => x.id === t.id) ?? sirali(l).find((x) => x.tarih === t.tarih && x.kapsam === 'tam' && (sade(x.yayin) === sade(t.yayin) || sade(x.ad) === sade(t.ad ?? '')));

/** "Matematik yanlışı sende 6, karnede 7. Karnedekini yazdık." */
export function karneFarki(eski: Sinav, dersler: D) {
  for (const [i, ne] of [[0, 'yanlışı'], [1, 'boşu']] as const) {
    const ad = Object.keys(dersler).find((a) => eski.dersler[a] && eski.dersler[a][i] !== dersler[a][i]);
    if (ad) return `Bu denemeyi sen de girmiştin. ${ad} ${ne} sende ${eski.dersler[ad][i]}, karnede ${dersler[ad][i]}. Karnedekini yazdık.`;
  }
  return 'Bu denemeyi sen de girmiştin. Karneyle birleştirdik.';
}

const degis = (v: DenemelerBilgisi, id: string, f: (x: Sinav) => Sinav): DenemelerBilgisi => ({ ...v, sinavlar: v.sinavlar.map((x) => (x.id === id ? f(x) : x)) });

/** İtiraz kapanınca velinin saati kaldığı yerden sürer. */
export function itirazKapat(b: Pick<DenemelerBilgisi, 'veliBekleme'>, x: Sinav, an: string): Sinav {
  if (!x.itiraz) return x;
  const { itiraz, ...kalan } = x;
  return veliyeAcik(b, x, Date.parse(an)) ? kalan : { ...kalan, bekledi: (x.bekledi ?? 0) + Date.parse(an) - Date.parse(itiraz.an) };
}

/** Ekranda ve sunucuda aynı sonuç çıkar. */
export function sinavUygula(v: DenemelerBilgisi, is: SinavIsi): DenemelerBilgisi {
  switch (is.tur) {
    case 'kaydet': {
      const { sinav: s, karne } = is;
      // Kaydedilen karnenin dosyası ve okunan hâli silinir.
      if (karne) v = { ...v, okuma: undefined };
      const eski = karne ? birlesecek(v.sinavlar, s) : v.sinavlar.find((x) => x.id === s.id);
      const gun = bugunTarihi(new Date(is.an));
      const kazanimlar = s.kazanimlar && gecerliKazanimlar(s.dersler, s.kazanimlar);
      const karneden: Partial<Sinav> = karne ? { kazanimlar, isaret: kazanimKonulari(kazanimlar ?? []), yukleme: gun, boyle: s.boyle } : {};
      const bitti = kacanVar(s.dersler) ? {} : { secili: [] };
      if (!eski) {
        const yeni: Sinav = { ...s, isaret: [], bilinmeyen: [], kayit: is.an, ...karneden, ...bitti };
        return { ...v, sinavlar: [...v.sinavlar, yeni] };
      }
      // Aynı iş ikinci kez gelirse bir şey değişmez.
      const metin = veliyeAcik(v, eski, Date.parse(is.an)) ? duzeltmeIzi(v, eski, s) : '';
      const izler = metin ? [...(eski.izler ?? []), { tarih: gun, metin }] : eski.izler;
      return degis(v, eski.id, (x) => ({ ...x, yayin: s.yayin, ad: s.ad, tarih: s.tarih, kapsam: s.kapsam, dersler: s.dersler, izler, ...karneden, ...bitti }));
    }
    case 'konular':
      return degis(v, is.id, (x) => ({ ...x, isaret: is.isaret, bilinmeyen: is.bilinmeyen, gelen: undefined, ...(is.secili && { oneri: is.oneri, secili: is.secili }) }));
    case 'islendi':
      return { ...v, biten: [...new Set([...v.biten, is.konu])] };
    case 'bakti':
      return degis(v, is.id, (x) => ({ ...x, gelen: undefined }));
    case 'itiraz':
      return degis(v, is.id, (x) => (x.itiraz ? x : { ...x, itiraz: { neden: is.neden, ders: is.ders, an: is.an } }));
    case 'itirazGeri':
      return degis(v, is.id, (x) => itirazKapat(v, x, is.an));
    case 'paylas':
      return degis(v, is.id, (x) => (x.itiraz || x.gelen ? x : { ...x, paylasildi: true }));
    case 'sil':
      return degis(v, is.id, (x) => (x.itiraz || x.silindi ? x : { ...x, silindi: bugunTarihi(new Date(is.an)), silinmeAni: is.an }));
    case 'geriAl':
      return degis(v, is.id, ({ silindi: _s, silinmeAni: _a, ...x }) => x);
  }
}
