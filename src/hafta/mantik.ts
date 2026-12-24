import type { GunHali, GunSinirlari, HaftamBilgisi, HaftaIsi, OgrenciHaftasi, ProgramGorevi } from '../servis';

// Öğrencinin haftası: günlük sınır, dinlenme, gün değişince görevlerin taşınması, haftalık kart.

export const GUNLER = ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar'];
export const KISA_GUNLER = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];
const GUNE = ['pazartesiye', 'salıya', 'çarşambaya', 'perşembeye', 'cumaya', 'cumartesiye', 'pazara'];
export const gunAdi = (g: number) => GUNLER[g].toLocaleLowerCase('tr');
export const gune = (g: number, buyuk = false) => (buyuk ? GUNE[g][0].toLocaleUpperCase('tr') + GUNE[g].slice(1) : GUNE[g]);
export const HEPSI = [0, 1, 2, 3, 4, 5, 6];

/** Öğrencinin seçebildiği dört hâl. */
export const SECENEKLER: Exclude<GunHali, 'dinlenme'>[] = ['calisir', 'dershane', 'az', 'calisamaz'];
export const HAL_ADI: Record<GunHali, string> = { calisir: 'Çalışırım', dershane: 'Dershanem var', az: 'Az çalışırım', calisamaz: 'Çalışamam', dinlenme: 'Dinlenme' };
export const KOC_HAL_ADI: Record<GunHali, string> = { calisir: 'Çalışır', dershane: 'Dershane', az: 'Az çalışır', calisamaz: 'Çalışamaz', dinlenme: 'Dinlenme' };

const gunleri = (gunler: GunHali[], hal: GunHali, haric: number[] = []) => HEPSI.filter((g) => gunler[g] === hal && !haric.includes(g));
const ayni = (a: GunHali[], b: GunHali[]) => a.every((x, g) => x === b[g]);
export const dershaneVar = (gunler: GunHali[]) => gunler.includes('dershane');

/** Günde en çok kaç görev? Az çalışılan gün, o günün sınırının yarısıdır. */
export function gunSiniri(s: GunSinirlari, gunler: GunHali[], g: number) {
  const x = dershaneVar(gunler) ? s.dershaneli : s.dershanesiz;
  const tam = g > 4 ? x.haftasonu : x.okul;
  return { calisir: tam, dershane: x.ders, az: Math.floor(tam / 2), calisamaz: 0, dinlenme: 0 }[gunler[g]];
}
export const haftaSinirlari = (s: GunSinirlari, h: Pick<OgrenciHaftasi, 'gunler' | 'tatiller'>) => HEPSI.map((g) => (h.tatiller.includes(g) ? 0 : gunSiniri(s, h.gunler, g)));
export const toplam = (a: number[]) => a.reduce((x, z) => x + z, 0);

/** Dinlenme pazardır, uygun değilse cumartesi, sonra pazartesiden ilk çalışılan gün. */
const dinlenmeYeri = (gunler: GunHali[], uygun: (g: number) => boolean) => [6, 5, 0, 1, 2, 3, 4].find((g) => gunler[g] === 'calisir' && uygun(g));

/** Öğrenci daha bir şey demediyse: koçun girdiği ders günleri, gerisi çalışır, bir gün dinlenme. */
export function hazirGunler(dersGunleri: number[]): GunHali[] {
  const gunler = HEPSI.map((g): GunHali => (dersGunleri.includes(g) ? 'dershane' : 'calisir'));
  const yer = dinlenmeYeri(gunler, () => true);
  return gunler.map((x, g) => (g === yer ? 'dinlenme' : x));
}

type Gunler = Pick<OgrenciHaftasi, 'gunler' | 'tasinan'>;

/** Bir günü değiştirir. Haftada en az bir gün boş kalır; uygun gün yoksa değişiklik olmaz (null). */
export function gunSec({ gunler, tasinan }: Gunler, g: number, hal: GunHali, ilkGun: number, tatiller: number[]): (Gunler & { dinlenme?: number }) | null {
  if (hal === 'dinlenme') return { gunler: gunler.map((x, i) => (i === g ? 'dinlenme' : x === 'dinlenme' && i >= ilkGun ? 'calisir' : x)), dinlenme: g };
  // Dinlenmeyi site taşımıştı; asıl gün yeniden boşalınca geri döner.
  if (hal === 'calisamaz' && tasinan?.asil === g && gunler[tasinan.yer] === 'dinlenme')
    return { gunler: gunler.map((x, i) => (i === g ? 'dinlenme' : i === tasinan.yer ? 'calisir' : x)), dinlenme: g };
  const yeni = gunler.map((x, i) => (i === g ? hal : x));
  if (yeni.some((x) => x === 'dinlenme' || x === 'calisamaz')) return { gunler: yeni, tasinan };
  const yer = dinlenmeYeri(yeni, (i) => i !== g && i >= ilkGun && !tatiller.includes(i));
  if (yer === undefined) return null;
  return { gunler: yeni.map((x, i) => (i === yer ? 'dinlenme' : x)), tasinan: { asil: g, yer }, dinlenme: yer };
}
export const BIR_GUN_BOS_KOC = 'Haftada bir gün boş kalmalı. Önce başka bir günü “Çalışamaz” ya da dinlenme yap.';
export const BIR_GUN_BOS = 'Haftada bir gün boş kalmalı. Önce başka bir günü “Çalışamam” yap.';

/** "Basınç testi" */
export function gorevAdi(x: ProgramGorevi) {
  if (x.genel) return 'Ders notu';
  return `${x.konu} ${{ test: 'testi', video: `${x.no}. videosu`, not: 'ders notu', ogren: 'konusu' }[x.is]}`;
}

/** Testten önce bitmesi gerekenler: videosu, ya da aynı konunun ondan önceki notu ve anlatımı. */
const onceOlan = (l: ProgramGorevi[], t: ProgramGorevi) =>
  t.is !== 'test' ? [] : l.filter((x) => x.id === t.once || (x.konu === t.konu && x.ders === t.ders && x.is !== 'test' && x.gun <= t.gun)).map((x) => x.id);

export interface Tasima {
  gorevler: ProgramGorevi[];
  sigmayan: ProgramGorevi[];
  tasinan: { gorev: ProgramGorevi; gun: number; geri: boolean }[];
  disarida: ProgramGorevi[];
}

/**
 * Sınırı aşan görev haftanın ilk uygun gününe geçer. Test, notundan ya da videosundan önceye düşmez;
 * notu sığmayan test de bekler. Daha önce sığmayan, yer açılınca döner.
 */
export function gorevleriTasi(gorevler: ProgramGorevi[], sigmayan: ProgramGorevi[], sinirlar: number[], ilkGun: number, kilitli: (x: ProgramGorevi) => boolean): Tasima {
  const hepsi = [...gorevler, ...sigmayan];
  const bagli = new Map(hepsi.map((x) => [x.id, onceOlan(hepsi, x)]));
  const kalan = [...gorevler];
  const tasinan: Tasima['tasinan'] = [];
  const disarida: ProgramGorevi[] = [];
  const gunu = (id: string) => kalan.find((x) => x.id === id)?.gun;

  function koy(x: ProgramGorevi, geri: boolean) {
    const oncekiler = bagli.get(x.id)!.filter((id) => gunu(id) !== undefined || disarida.some((y) => y.id === id) || bekleyen.has(id));
    const enErken = Math.max(ilkGun, x.dersGunu ?? 0, ...oncekiler.map((id) => gunu(id) ?? Infinity));
    const gun = HEPSI.find((g) => g >= enErken && kalan.filter((y) => y.gun === g).length < sinirlar[g]);
    if (gun === undefined) return void disarida.push(x);
    kalan.push({ ...x, gun });
    tasinan.push({ gorev: x, gun, geri });
  }

  const tasan: ProgramGorevi[] = [];
  for (const g of HEPSI.slice(ilkGun)) {
    let fazla = kalan.filter((x) => x.gun === g).length - sinirlar[g];
    // Önce sondaki ve bağı olmayan görev çıkar; başlanan kalır.
    for (const x of [...kalan].reverse()) {
      if (fazla <= 0) break;
      if (x.gun !== g || kilitli(x)) continue;
      kalan.splice(kalan.indexOf(x), 1);
      tasan.unshift(x);
      fazla--;
    }
  }
  const bekleyen = new Set([...tasan, ...sigmayan].map((x) => x.id));
  const sirala = (l: ProgramGorevi[]) => [...l].sort((a, b) => Number(a.is === 'test') - Number(b.is === 'test'));
  const yerlestir = (l: ProgramGorevi[], geri: boolean) => sirala(l).forEach((x) => {
    bekleyen.delete(x.id);
    koy(x, geri);
  });
  yerlestir(tasan, false);
  yerlestir(sigmayan, true);
  // Notu sonraya kalan test de onunla birlikte kayar.
  for (const x of [...kalan]) {
    if (x.gun < ilkGun || kilitli(x)) continue;
    const gec = bagli.get(x.id)!.some((id) => (gunu(id) ?? (disarida.some((y) => y.id === id) ? Infinity : -1)) > x.gun);
    if (!gec) continue;
    kalan.splice(kalan.indexOf(x), 1);
    koy(x, false);
  }
  return { gorevler: kalan, sigmayan: disarida, tasinan, disarida: disarida.filter((x) => !sigmayan.some((y) => y.id === x.id)) };
}

/** Tek görev adıyla, çok görev sayıyla yazılır. */
export function tasimaYazisi(t: Tasima, koca = false): string {
  const c: string[] = [];
  const say = (l: Tasima['tasinan'], tek: string, cok: string) => {
    if (l.length > 2) c.push(`${l.length} görev ${cok}.`);
    else for (const x of l) c.push(`${gorevAdi(x.gorev)} ${gune(x.gun)} ${tek}.`);
  };
  say(t.tasinan.filter((x) => !x.geri), 'geçti', 'başka günlere geçti');
  say(t.tasinan.filter((x) => x.geri), 'geri geldi', 'geri geldi');
  if (t.disarida.length) c.push(`${t.disarida.length === 1 ? gorevAdi(t.disarida[0]) : `${t.disarida.length} görev`} bu haftaya sığmadı.${koca ? '' : ' Koçun gelecek hafta bakacak.'}`);
  return c.join(' ');
}

const GUN_OLDU: Record<GunHali, string> = { calisir: 'çalışacağın gün', dershane: 'dershane günün', az: 'az çalışacağın gün', calisamaz: 'boş günün', dinlenme: 'dinlenme günün' };

/** Hafta içinde tek gün değişir, görevler kendiliğinden yerleşir. */
export function gunDegistir(sinir: GunSinirlari, h: OgrenciHaftasi, g: number, hal: GunHali): { hafta: OgrenciHaftasi; mesaj: string } {
  if (g < h.ilkGun || h.tatiller.includes(g) || h.gunler[g] === hal) return { hafta: h, mesaj: '' };
  const s = gunSec(h, g, hal, h.ilkGun, h.tatiller);
  if (!s) return { hafta: h, mesaj: BIR_GUN_BOS };
  const { gunler, kocunGunleri, tasinan, gorevler, sigmayan } = h;
  const yeni: OgrenciHaftasi = { ...h, gunler: s.gunler, tasinan: s.tasinan, kocunGunleri: kocunGunleri.filter((x) => x !== g), once: { gunler, kocunGunleri, tasinan, gorevler, sigmayan } };
  const m = [s.dinlenme === g ? `Dinlenme günün yine ${gunAdi(g)} oldu.` : `${GUNLER[g]} ${GUN_OLDU[hal]} oldu.`];
  if (s.dinlenme !== undefined && s.dinlenme !== g) m.push(`Dinlenme günün ${gunAdi(s.dinlenme)} oldu.`);
  if (gorevler) {
    const t = gorevleriTasi(gorevler, sigmayan, tasimaSinirlari(sinir, yeni, gorevler), h.ilkGun, (x) => h.baslayan.includes(x.id));
    Object.assign(yeni, { gorevler: t.gorevler, sigmayan: t.sigmayan });
    m.push(tasimaYazisi(t));
  }
  return { hafta: yeni, mesaj: m.filter(Boolean).join(' ') };
}

/** Koçun resmî tatile bilerek koyduğu görev yerinde kalır. */
export const tasimaSinirlari = (s: GunSinirlari, h: Pick<OgrenciHaftasi, 'gunler' | 'tatiller'>, gorevler: ProgramGorevi[]) =>
  haftaSinirlari(s, h).map((n, g) => (h.tatiller.includes(g) ? gorevler.filter((x) => x.gun === g).length : n));

/** Öğrencinin işi. Cihazda ve sunucuda aynı kural çalışır. */
export function uygula(v: HaftamBilgisi, is: HaftaIsi): HaftamBilgisi {
  if (is.tur === 'sinifYanlis') return { ...v, sinifYanlis: true };
  if (is.tur === 'kitapYok') return { ...v, kitapYok: [...new Set([...v.kitapYok, is.ders])] };
  const yer = is.hafta === v.bu.hafta ? 'bu' : is.hafta === v.gelecek.hafta ? 'gelecek' : null;
  if (!yer) return v;
  const h = v[yer];
  if (is.tur === 'gun') return { ...v, [yer]: gunDegistir(v.sinir, h, is.gun, is.hal).hafta };
  if (is.tur === 'geriAl') return h.once ? { ...v, [yer]: { ...h, ...h.once, once: undefined } } : v;
  // Geçen gün ve program gittikten sonra gelen toptan yanıt görevleri bozmasın.
  if (h.gorevler) return v;
  const gunler = h.gunler.map((x, g) => (g < h.ilkGun ? x : is.gunler[g]));
  return { ...v, kart: yer === 'gelecek' ? false : v.kart, [yer]: { ...h, gunler, tasinan: is.tasinan, yanit: is.yanit, kocunGunleri: h.kocunGunleri.filter((g) => gunler[g] === h.gunler[g]), once: undefined } };
}

/** Çarşambadan pazar gecesine dek. Günleri hep düz olan dershanesiz öğrenciye çıkmaz. */
export const kartCikar = (haftaninGunu: number, dersProgrami: boolean, bu: GunHali[], gelecek: Pick<OgrenciHaftasi, 'yanit' | 'gorevler'>) =>
  haftaninGunu >= 2 && !gelecek.yanit && !gelecek.gorevler && (dersProgrami || bu.some((x) => x !== 'calisir' && x !== 'dinlenme'));

/** "Dershane: salı, perşembe. Çalışamam: cuma." */
export function kartYazisi(gunler: GunHali[]) {
  const yaz = (hal: GunHali, ad: string) => {
    const l = gunleri(gunler, hal);
    return l.length ? `${ad}: ${l.map(gunAdi).join(', ')}.` : '';
  };
  return [yaz('dershane', 'Dershane') || 'Dershane yok.', yaz('az', 'Az çalışırım'), yaz('calisamaz', 'Çalışamam')].filter(Boolean).join(' ');
}

/** Koça tek satır: "Salı: Dershane → Çalışır." */
export const farkYazisi = (once: GunHali[], simdi: GunHali[]) => HEPSI.filter((g) => once[g] !== simdi[g] && simdi[g] !== 'dinlenme').map((g) => `${GUNLER[g]}: ${KOC_HAL_ADI[once[g]]} → ${KOC_HAL_ADI[simdi[g]]}`).join(', ');

export const kocunNotu = (h: OgrenciHaftasi) => (h.kocunGunleri.length ? `Koçun değiştirdi: ${h.kocunGunleri.map((g) => `${GUNLER[g]} ${h.gunler[g] === 'calisir' ? 'çalışıyorsun' : h.gunler[g] === 'dershane' ? 'dershane var' : HAL_ADI[h.gunler[g]].toLocaleLowerCase('tr')}`).join(', ')}.` : '');

/** Ders günü, az çalışılsa ya da çalışılamasa da dershaneye gidilmedi sayılmaz. */
export const dershaneyeGider = (gunler: GunHali[], dersGunleri: number[]) => dershaneVar(gunler) || dersGunleri.some((g) => gunler[g] === 'az' || gunler[g] === 'calisamaz');

/** Koçun kararı gereken iki durum. Sayılar panelden değişir. */
export function kocaDusen(dersGunleri: number[], onceki: GunHali[], simdi: GunHali[], ayar = { tekHafta: 4, ikiHafta: 3 }): 'dershane' | 'calisamaz' | null {
  if (dersGunleri.length && ![onceki, simdi].some((x) => dershaneyeGider(x, dersGunleri))) return 'dershane';
  const [a, b] = [onceki, simdi].map((x) => gunleri(x, 'calisamaz').length);
  return b >= ayar.tekHafta || (a >= ayar.ikiHafta && b >= ayar.ikiHafta) ? 'calisamaz' : null;
}

/** "yaklaşık 4 saat", "yaklaşık 1 saat 20 dk" */
export function sureYazisi(dakika: number) {
  const [saat, dk] = [Math.floor(dakika / 60), dakika % 60];
  return 'yaklaşık ' + [saat && `${saat} saat`, dk && `${dk} dk`].filter(Boolean).join(' ');
}
export { ayni as ayniGunler };
