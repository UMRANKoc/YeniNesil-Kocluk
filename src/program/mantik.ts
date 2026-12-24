import { gunEkle, kisaTarih } from '../ortak/tarih';
import type { KonuBilgisi, ProgramBilgisi, ProgramGorevi, ProgramTaslagi } from '../servis';

// Haftalık programın kuralları: sınır, öneri, sıra ve gönderme şartı.

export const GUNLER = ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar'];
const GUNE = ['pazartesiye', 'salıya', 'çarşambaya', 'perşembeye', 'cumaya', 'cumartesiye', 'pazara'];
export const gunAdi = (g: number) => GUNLER[g].toLocaleLowerCase('tr');
export const gune = (g: number, buyuk = false) => (buyuk ? GUNE[g][0].toLocaleUpperCase('tr') + GUNE[g].slice(1) : GUNE[g]);
/** Geçen gün ya da başlanan görev değişmez. */
export const kilitli = (b: ProgramBilgisi, x: ProgramGorevi) => b.baslayan.includes(x.id) || (!!b.gonderim && x.gun < b.ilkGun);
/** "28 Aralık - 3 Ocak" */
export const haftaYazisi = (hafta: string) => `${kisaTarih(hafta)} - ${kisaTarih(gunEkle(hafta, 6))}`;

const HEPSI = [0, 1, 2, 3, 4, 5, 6];

export const yeniTaslak = (b: ProgramBilgisi): ProgramTaslagi => {
  const bos: ProgramTaslagi = { gorevler: [], dinlenme: b.dinlenme ?? 6, derssiz: [], ozel: {}, silinen: [], kararVerildi: !b.bekleyen, gerekce: '', gerekceEski: false };
  return { ...bos, gorevler: oneriKur(b, bos) };
};

export const bekleyenVar = (b: ProgramBilgisi, t: ProgramTaslagi) => !!b.bekleyen && !t.kararVerildi;
export const dersVar = (b: ProgramBilgisi, t: ProgramTaslagi, g: number) => !!b.dersler[g] && !t.derssiz.includes(g);

/** Öğrencinin dinlenme günü 0 yazılıdır; koç dinlenmeyi taşıyınca o gün sınıra döner. */
const dinlenmeTasindi = (b: ProgramBilgisi, t: ProgramTaslagi) => b.dinlenme !== undefined && t.dinlenme !== b.dinlenme;

/** O güne en çok kaç görev konur? Resmî tatilde koç isterse ekleyebilir. */
export function sinir(b: ProgramBilgisi, t: ProgramTaslagi, g: number) {
  if (g < b.ilkGun || g === t.dinlenme || t.ozel[g] === 'yok') return 0;
  const tam = dersVar(b, t, g) ? b.sinir.ders : g > 4 ? b.sinir.haftasonu : b.sinir.okul;
  return Math.min(tam, dinlenmeTasindi(b, t) && g === b.dinlenme ? tam : b.gunSayilari?.[g] ?? tam, t.ozel[g] === 'yogun' ? 1 : tam);
}

/** Haftaya sığan en çok görev. */
export const tavan = (b: ProgramBilgisi, t: ProgramTaslagi) => HEPSI.reduce((n, g) => n + (b.tatiller.includes(g) ? 0 : sinir(b, t, g)), 0);

/** Yük, öğrencinin son 2 haftada yapabildiğine göre önerilir. */
export function onerilenSayi(b: ProgramBilgisi, t: ProgramTaslagi) {
  const { verilen, yapilan } = b.son2Hafta;
  const enCok = tavan(b, t);
  // Tam sayıyla çarpılıp bölünür: 15 × 13/20 gibi sonuçlar yuvarlamada kaymaz.
  const ham = verilen < b.ayar.enAzKayit ? Math.floor(enCok * b.ayar.baslangicOrani + 1e-9) : Math.floor((enCok * yapilan) / verilen);
  return Math.min(enCok, Math.max(b.ayar.enAzGorev, ham + (b.son7GunEksiksiz ? 1 : 0)));
}

export const gundekiler = (t: ProgramTaslagi, g: number) => t.gorevler.filter((x) => x.gun === g).sort((a, b) => Number(!!b.kalan) - Number(!!a.kalan));
export const yerVar = (b: ProgramBilgisi, t: ProgramTaslagi, g: number, haric?: string) => t.gorevler.filter((x) => x.gun === g && x.id !== haric).length < sinir(b, t, g);
export const ilkBosGun = (b: ProgramBilgisi, t: ProgramTaslagi) => HEPSI.find((g) => !b.tatiller.includes(g) && yerVar(b, t, g));

/** Elle konanlar ve başlananlar kalır, gerisi öneri sırasıyla boş günlere yerleşir. */
export function oneriKur(b: ProgramBilgisi, t: ProgramTaslagi, enCok = Infinity): ProgramGorevi[] {
  const hedef = Math.min(enCok, onerilenSayi(b, t) - (bekleyenVar(b, t) ? 1 : 0));
  const sonuc = t.gorevler.filter((x) => x.elle || kilitli(b, x));
  for (const a of b.adaylar) {
    if (sonuc.length >= hedef) break;
    if (t.silinen.includes(a.id) || sonuc.some((x) => x.id === a.id)) continue;
    const once = a.once ? sonuc.find((x) => x.id === a.once) : undefined;
    if (a.once && !once && !t.silinen.includes(a.once)) continue;
    // Aynı güne aynı ders ancak başka yer yoksa konur.
    const uzaklik = (g: number) => (g !== a.gun && sonuc.some((x) => x.gun === g && x.ders === a.ders) ? 10 : Math.abs(g - a.gun));
    const [gun] = HEPSI.filter(
      (g) =>
        !b.tatiller.includes(g) &&
        yerVar(b, { ...t, gorevler: sonuc }, g) &&
        (!once || g >= once.gun) &&
        (a.dersGunu === undefined || g >= a.dersGunu) &&
        !sonuc.some((x) => x.once === a.id && x.gun < g),
    ).sort((x, y) => uzaklik(x) - uzaklik(y));
    if (gun !== undefined) sonuc.push({ ...a, gun });
  }
  return sonuc;
}

/** Konu öğrenilmeden testi, önceki video izlenmeden sonraki video gelmez. */
export function siraHatasi(gorevler: ProgramGorevi[], t: ProgramGorevi): string {
  const digerleri = gorevler.filter((x) => x.id !== t.id);
  const once = t.once && digerleri.find((x) => x.id === t.once);
  if (once && t.gun < once.gun) return `Test, konusundan önce gelemez. ${GUNLER[once.gun]} ya da sonrasını seç.`;
  const testi = digerleri.find((x) => x.once === t.id);
  if (testi && t.gun > testi.gun) return `Bu konunun testi ${gunAdi(testi.gun)} günü. Önce testi taşı.`;
  const ayni = digerleri.filter((x) => x.konu === t.konu);
  if (t.is === 'video') {
    const onceki = ayni.find((x) => x.is === 'video' && x.no! < t.no! && x.gun > t.gun);
    if (onceki) return `${onceki.no}. video ${gunAdi(onceki.gun)} günü. Bu video ondan önce gelemez.`;
    const sonraki = ayni.find((x) => x.is === 'video' && x.no! > t.no! && x.gun < t.gun);
    if (sonraki) return `${sonraki.no}. video ${gunAdi(sonraki.gun)} günü. Bu video ondan sonra gelemez.`;
  }
  const ogrenme = ayni.filter((x) => x.is === 'video' || x.is === 'ogren').map((x) => x.gun);
  if (t.is === 'test' && !t.once && ogrenme.length && Math.min(...ogrenme) > t.gun) return `Konuyu ${gunAdi(Math.min(...ogrenme))} günü öğrenecek. Testi o güne ya da sonrasına koy.`;
  return '';
}

/** Konu silinince testi de çıkar. */
export function gorevSil(t: ProgramTaslagi, id: string) {
  const cikan = t.gorevler.filter((x) => x.id === id || x.once === id).map((x) => x.id);
  return { taslak: { ...t, gorevler: t.gorevler.filter((x) => !cikan.includes(x.id)), silinen: [...t.silinen, ...cikan] }, testiDe: cikan.length > 1 };
}

/** Programda olmayan sıradaki boş test veya video. */
export function siradaki(t: ProgramTaslagi, k: KonuBilgisi, is: 'test' | 'video', sonra = 0) {
  let n = Math.max((is === 'test' ? k.siradakiTest : k.siradakiVideo) ?? 1, sonra + 1);
  while (t.gorevler.some((x) => x.konu === k.ad && x.is === is && x.no === n)) n++;
  return n;
}

/** Sınırı aşan ilk gün. Başlanmış görev taşınamaz, tek başına engel olmaz. */
export const asanGun = (b: ProgramBilgisi, t: ProgramTaslagi) =>
  HEPSI.find((g) => {
    const l = gundekiler(t, g);
    return l.length > sinir(b, t, g) && l.some((x) => !kilitli(b, x));
  });

export function gonderEngeli(b: ProgramBilgisi, t: ProgramTaslagi) {
  if (bekleyenVar(b, t)) return `Önce karar ver: ${b.bekleyen!.baslik}`;
  const g = asanGun(b, t);
  if (g !== undefined && g < b.ilkGun) return `${GUNLER[g]} geçti. Görevlerini taşı ya da sil.`;
  if (g !== undefined) return `${GUNLER[g]} ${gundekiler(t, g).length}/${sinir(b, t, g)}. Birini taşı ya da sil.`;
  return t.gorevler.length ? '' : 'Programda görev yok. En az 1 görev ekle.';
}

export type Farkli = 'yogun' | 'yok' | 'derssiz' | 'dinlenme' | 'normal';

export function farkliUygula(b: ProgramBilgisi, t: ProgramTaslagi, g: number, ne: Farkli): ProgramTaslagi {
  const { [g]: _, ...ozel } = t.ozel;
  const yeni: ProgramTaslagi = {
    ...t,
    ozel: ne === 'yogun' || ne === 'yok' ? { ...ozel, [g]: ne } : ozel,
    derssiz: ne === 'derssiz' ? [...t.derssiz, g] : ne === 'normal' ? t.derssiz.filter((x) => x !== g) : t.derssiz,
    dinlenme: ne === 'dinlenme' ? g : t.dinlenme,
    gerekceEski: !!t.gerekce,
  };
  // Hafifleyen gün haftanın toplamını büyütmez.
  return { ...yeni, gorevler: oneriKur(b, yeni, ne === 'yogun' || ne === 'yok' ? t.gorevler.length : undefined) };
}

export function otomatikGerekce(b: ProgramBilgisi, t: ProgramTaslagi) {
  const gunler = [
    ...b.tatiller.map((g) => [g, 'tatil'] as const),
    [t.dinlenme, 'dinlenme'] as const,
    ...Object.entries(t.ozel).map(([g, x]) => [Number(g), x === 'yogun' ? 'hafif' : 'boş'] as const),
  ].map(([g, x]) => `${gunAdi(g)} ${x}`).join(', ');
  return `${b.haftaninKonusu} sürüyor. ${gunler[0].toLocaleUpperCase('tr')}${gunler.slice(1)}.`;
}

export function dakika(b: ProgramBilgisi, x: ProgramGorevi) {
  if (x.is === 'not') return b.ayar.notDakika;
  if (x.is === 'video') return b.ayar.videoDakika;
  if (x.is === 'ogren') return b.ayar.ogrenDakika;
  return Math.max(5, Math.round((x.soru! * 2) / 5) * 5);
}

export function kaynakYazisi(b: ProgramBilgisi, x: ProgramGorevi) {
  if (x.is === 'not') return 'Ders notunu gözden geçir';
  if (x.is === 'video') return `Kamp, ${x.no}. video`;
  if (x.is === 'ogren') return 'Kitaptan konuyu öğren';
  return `${b.konular[x.ders]?.find((k) => k.ad === x.konu)?.kitap ?? 'Kitap'}, Test ${x.no}`;
}

export function soruYazisi(x: ProgramGorevi) {
  if (!x.soru) return '';
  if (x.kalan) return `kalan ${x.soru} soru`;
  return x.aralik && x.soru === (x.tamSoru ?? x.soru) ? x.aralik : `${x.soru} soru`;
}

/** Görev taşınınca nedeni de yeni güne uyar. */
export function nedenYazisi(t: ProgramTaslagi, x: ProgramGorevi) {
  if (x.dersGunu === undefined) return x.neden ?? '';
  if (t.derssiz.includes(x.dersGunu)) return 'Son dersin tekrarı';
  const fark = x.gun - x.dersGunu;
  if (fark === 0) return 'Bugünkü dersin tekrarı';
  if (fark === 1) return 'Dünkü dersin tekrarı';
  return fark > 1 ? `${GUNLER[x.dersGunu]} dersinin tekrarı` : `${GUNLER[x.dersGunu]} dersine hazırlık`;
}
