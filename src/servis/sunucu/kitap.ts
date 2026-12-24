import { excelOku } from '../../kitap/excel';
import { ACIK, atlat, DOKUNULDU, kocUygula, konuListesi, rafKonusu, sorulari, uygula, yazilaniIsle } from '../../kitap/mantik';
import { bugunTarihi } from '../../ortak/tarih';
import { KuralHatasi, UlasilamadiHatasi, type AtlamaNedeni, type BelirsizTest, type KitapAyari, type KitapIsi, type KitapKonusu, type KitaplarBilgisi, type KitapTesti, type KocKitapIsi, type KocKitapOgrencisi, type KocKitapVerisi, type OgrenciKitabi, type OnayKitabi, type RafKitabi, type Servis, type YeniRafKitabi } from '../tipler';
import { al, vt } from './baglanti';
import { sinavYazisi, sinifAdi, type OgrenciSatiri } from './ortak';

// Kitapların kuralı ekranla aynıdır (kitap/mantik.ts). Burada veritabanındaki kayıt ekranın bildiği hâle çevrilir,
// kural işletilir ve yalnız değişen yer kayda işlenir. Kimin neyi değiştirebildiğine veritabanı bakar.

interface HalKitabi {
  id: string;
  kitap: string | null;
  ad: string | null;
  durum: 'bekliyor' | 'onayli' | 'konusulacak';
  tur: 'ana' | 'yedek' | 'ara';
  yeni: boolean;
  oto: boolean;
  konular: string[] | null;
  yazilan: { konu: string; no: number; soru: number; yanlis: number; bos: number; gun: string }[];
}
interface HalTesti {
  test: string;
  durum: 'yapildi' | 'yarim' | 'sonucsuz' | 'onceden' | 'atlandi';
  neden: string | null;
  cozmedi: boolean;
  yanlis: number | null;
  bos: number | null;
  gun: string;
  kontrol: string | null;
  programdan?: boolean;
  kalan?: number | null;
}
interface HalPlani { test: string; plan: boolean; sirada: boolean; eski: boolean; hatirlatildi: string | null }
interface Hal { kitaplar: HalKitabi[]; testler: HalTesti[]; planlar: HalPlani[]; notlar: { konu: string; tur: 'sor' | 'fark'; deneme: number }[] }

interface KitapSatiri { id: string; ad: string; ders: string; yil: number; konular: { id: string; ad: string; testler: string[]; sorular: number[] }[] }
interface Kisi extends Omit<OgrenciSatiri, 'hesap'> {
  ad: string;
  dershane: boolean;
  hal: Hal;
  surum: string;
  gelmeyen: string[];
  bugun: string[];
  eksik: string[];
  ilk_kayit: string | null;
  uyum: Record<string, 'ayni' | 'kismen' | 'kalkti'>;
}
interface Gelen {
  ayar: Omit<KitapAyari, 'sinav'> & { sinavlar: Record<string, string> };
  ogrenciler: Kisi[];
  kitaplar: KitapSatiri[];
  raf: (Omit<RafKitabi, 'yil' | 'konular'> & { yil: number; konular: { ad: string; sorular: number[] }[]; belirsiz: BelirsizTest[] })[];
  konular: { ders: string; sinif: string; program: string; ad: string }[];
}

const oku = (p_ogrenci: string | null = null, p_kitap: string | null = null) => al<Gelen>(vt.rpc('kitaplarim', { p_ogrenci, p_kitap }));

const NEDEN: Record<AtlamaNedeni, string> = { 'Konuyu görmedik': 'gormedik', Takıldım: 'takildim', 'Sonra çözeceğim': 'sonra' };
const nedenAdi = (n: string | null) => (Object.keys(NEDEN) as AtlamaNedeni[]).find((k) => NEDEN[k] === n);
const sinifYazisi = (s: string) => `${s}. sınıf`;

const rafCevir = (l: Gelen['raf']): RafKitabi[] =>
  l.map((r) => ({ ...r, yil: String(r.yil), sinif: sinifYazisi(r.sinif), konular: r.konular.map((k) => rafKonusu(k.ad, k.sorular)) }));

/** Eski programın kitabı, koç konularını seçene dek kitaplığa girmez. */
const eskiMi = (o: Kisi, h: HalKitabi, k: KitapSatiri) => h.durum === 'onayli' && !h.konular && k.konular.some((c) => c.id in o.uyum);
const konulari = (h: HalKitabi, k: KitapSatiri) => k.konular.filter((c) => !h.konular || h.konular.includes(c.id));
const anahtar = (kitap: string, konu: string, no: number) => `${kitap}|${konu}|${no}`;

interface Kurulan {
  kitaplar: OgrenciKitabi[];
  onay: OnayKitabi[];
  sor: string[];
  kapananFark: string[];
  /** Koçun konularını seçeceği eski program kitapları. Ekranda ilki sorulur. */
  eskiler: { hal: HalKitabi; kitap: KitapSatiri }[];
}

/** Kayıttan ekranın bildiği kitaplık. */
function kur(o: Kisi, kitaplar: KitapSatiri[], koc: boolean): Kurulan {
  const { hal } = o;
  const sonuclar = new Map(hal.testler.map((t) => [t.test, t]));
  const planlar = new Map(hal.planlar.map((t) => [t.test, t]));
  const s: Kurulan = { kitaplar: [], onay: [], sor: [], kapananFark: [], eskiler: [] };
  for (const h of hal.kitaplar) {
    const k = kitaplar.find((x) => x.id === h.kitap);
    if (h.durum !== 'onayli' || !k || eskiMi(o, h, k)) {
      if (koc && k && h.durum === 'onayli') s.eskiler.push({ hal: h, kitap: k });
      else s.onay.push({ ad: halAdi(h, k), testler: h.yazilan.map((y) => ({ konu: y.konu, no: y.no, soru: y.soru, dogru: y.soru - y.yanlis - y.bos, yanlis: y.yanlis })), ...(h.durum === 'konusulacak' && { konusacak: true }) });
      continue;
    }
    const konular = konulari(h, k).map((c): KitapKonusu => {
      const { soru } = rafKonusu(c.ad, c.sorular);
      const testler = c.testler.map((id, i): KitapTesti => testKur(i + 1, c.sorular[i], soru, sonuclar.get(id), planlar.get(id)));
      const dokunuldu = testler.some((t) => DOKUNULDU.includes(t.durum) || t.sirada);
      return atlat({ ad: c.ad, soru, ...(o.gelmeyen.includes(c.id) && !dokunuldu && { gelmedi: true }), testler });
    });
    let kitap: OgrenciKitabi = { id: k.id, ad: k.ad, ders: k.ders, tur: h.tur, ...(h.yeni && { yeni: true }), ...(h.oto && { oto: true }), konular };
    for (const y of h.yazilan) kitap = yazilaniIsle(kitap, [{ konu: y.konu, no: y.no, soru: y.soru, dogru: y.soru - y.yanlis - y.bos, yanlis: y.yanlis }], y.gun);
    const testler = kitap.konular.flatMap((c) => c.testler);
    // Ana kitap bitince de plana sayılır.
    if (h.tur !== 'ana' && testler.length && !testler.some((t) => ACIK.includes(t.durum))) kitap.tur = 'bitti';
    s.kitaplar.push(kitap);
  }
  for (const n of hal.notlar) {
    const ad = konuAdi(kitaplar, n.konu);
    if (ad) (n.tur === 'sor' ? s.sor : s.kapananFark).push(n.tur === 'sor' ? ad : `${ad}|${n.deneme}`);
  }
  return s;
}
const halAdi = (h: HalKitabi, k?: KitapSatiri) => h.ad ?? k?.ad ?? '';
const konuAdi = (l: KitapSatiri[], id: string) => l.flatMap((k) => k.konular).find((c) => c.id === id)?.ad;

function testKur(no: number, soru: number, konuda: number, r?: HalTesti, p?: HalPlani): KitapTesti {
  const t: KitapTesti = { no, plan: !!p?.plan, durum: 'bos' };
  if (soru !== konuda) t.soru = soru;
  if (p?.eski) t.eskiPlan = true;
  if (p?.hatirlatildi) t.hatirlatildi = p.hatirlatildi;
  // Çözülünce sıradan düşer, sonucu geri alınırsa yeniden sıradadır.
  if (p?.sirada && !['yapildi', 'sonucsuz'].includes(r?.durum ?? '')) t.sirada = true;
  if (!r) return t;
  if (r.kontrol) t.bakildi = bugunTarihi(new Date(r.kontrol));
  if (r.durum === 'atlandi') return { ...t, durum: 'atlandi', ...(nedenAdi(r.neden) && { neden: nedenAdi(r.neden) }), ...(r.cozmedi && { cozmedi: true }) };
  if (r.durum === 'onceden') return { ...t, durum: 'once' };
  t.tarih = r.gun;
  if (r.durum === 'sonucsuz') return { ...t, durum: 'once', beyan: true };
  if (r.durum === 'yarim') return { ...t, durum: 'yarim', ...(r.kalan && { kalan: r.kalan }) };
  if (!r.programdan) t.kendi = true;
  return r.yanlis === null ? { ...t, durum: 'bekliyor' } : { ...t, durum: 'cozuldu', dogru: soru - r.yanlis - r.bos!, yanlis: r.yanlis };
}

const ayniMi = (a: unknown[], b: unknown[]) => JSON.stringify(a) === JSON.stringify(b);
const sonucu = (t: KitapTesti) => [t.durum, t.dogru, t.yanlis, t.tarih, t.neden, t.beyan, t.cozmedi, t.bakildi];
const plani = (t: KitapTesti) => [t.plan, !!t.sirada, !!t.eskiPlan, t.hatirlatildi];

function sonucSatiri(test: string, t: KitapTesti, soru: number, once: KitapTesti | undefined, eski: HalTesti | undefined): HalTesti | null {
  const bugun = bugunTarihi();
  const kontrol = !t.bakildi ? null : once?.bakildi === t.bakildi && eski ? eski.kontrol : new Date().toISOString();
  const r = { test, neden: null, cozmedi: false, yanlis: null, bos: null, gun: t.tarih ?? eski?.gun ?? bugun, kontrol };
  switch (t.durum) {
    case 'cozuldu': return { ...r, durum: 'yapildi', yanlis: t.yanlis!, bos: soru - t.dogru! - t.yanlis! };
    case 'bekliyor': return { ...r, durum: 'yapildi' };
    case 'yarim': return { ...r, durum: 'yarim' };
    case 'once': return { ...r, durum: t.beyan ? 'sonucsuz' : 'onceden' };
    // Kendiliğinden atlanan ya da boş test yazılmaz, okurken bulunur.
    default: return t.neden || t.cozmedi ? { ...r, durum: 'atlandi', neden: t.neden ? NEDEN[t.neden] : null, cozmedi: !!t.cozmedi } : null;
  }
}

/** Kuralın değiştirdiği kitaplığı kayda işler. Değişmeyen satır olduğu gibi kalır. */
function kaydaIsle(o: Kisi, kitaplar: KitapSatiri[], once: Kurulan, sonra: Kurulan): Hal {
  const testler = new Map(o.hal.testler.map((t) => [t.test, t]));
  const planlar = new Map(o.hal.planlar.map((t) => [t.test, t]));
  const eskiTestler = new Map(once.kitaplar.flatMap((k) => k.konular.flatMap((c) => c.testler.map((t) => [anahtar(k.id, c.ad, t.no), t] as const))));
  const kalan = new Set(once.eskiler.map((x) => x.hal));
  const yerine = new Map<HalKitabi, HalKitabi>();
  const yeni: HalKitabi[] = [];
  const koy = (eski: HalKitabi | undefined, h: HalKitabi) => {
    if (!eski) return void yeni.push(h);
    kalan.add(eski);
    yerine.set(eski, h);
  };
  const bos = { id: '', kitap: null, ad: null, durum: 'onayli', tur: 'yedek', yeni: false, oto: false, konular: null, yazilan: [] } satisfies HalKitabi;

  for (const k of sonra.kitaplar) {
    const h = o.hal.kitaplar.find((x) => x.kitap === k.id && x.durum === 'onayli');
    if (h && once.kitaplar.includes(k)) { koy(h, h); continue; }
    const satir = kitaplar.find((x) => x.id === k.id);
    const kimlikler = new Map((satir ? (h ? konulari(h, satir) : satir.konular) : []).flatMap((c) => c.testler.map((id, i) => [anahtar(k.id, c.ad, i + 1), { id, soru: c.sorular[i] }] as const)));
    const yazilan: HalKitabi['yazilan'] = [];
    for (const c of k.konular)
      for (const t of c.testler) {
        const yer = anahtar(k.id, c.ad, t.no);
        const test = kimlikler.get(yer);
        const eski = eskiTestler.get(yer);
        if (!test) {
          // Kitabın listesinde olmayan, öğrencinin yazdığı test
          if (t.durum === 'cozuldu') yazilan.push({ konu: c.ad, no: t.no, soru: t.soru ?? c.soru, yanlis: t.yanlis!, bos: (t.soru ?? c.soru) - t.dogru! - t.yanlis!, gun: t.tarih! });
          continue;
        }
        if (!eski || !ayniMi(sonucu(eski), sonucu(t)) || (t.durum === 'cozuldu' && !testler.has(test.id))) {
          const r = sonucSatiri(test.id, t, test.soru, eski, testler.get(test.id));
          if (r) testler.set(test.id, r);
          else testler.delete(test.id);
        }
        if (!ayniMi(eski ? plani(eski) : [false, false, false, undefined], plani(t))) {
          if (t.plan || t.sirada || t.eskiPlan || t.hatirlatildi) planlar.set(test.id, { test: test.id, plan: t.plan, sirada: !!t.sirada, eski: !!t.eskiPlan, hatirlatildi: t.hatirlatildi ?? null });
          else planlar.delete(test.id);
        }
      }
    koy(h, { ...(h ?? { ...bos, id: crypto.randomUUID(), kitap: k.id }), tur: k.tur === 'bitti' ? h?.tur ?? 'yedek' : k.tur, yeni: !!k.yeni, oto: !!k.oto, yazilan });
  }

  for (const x of sonra.onay) {
    const h = o.hal.kitaplar.find((y) => !kalan.has(y) && halAdi(y, kitaplar.find((k) => k.id === y.kitap)) === x.ad);
    const degisti = !once.onay.includes(x);
    const yazilan = x.testler.map((t) => ({ konu: t.konu, no: t.no, soru: t.soru, yanlis: t.yanlis, bos: t.soru - t.dogru - t.yanlis, gun: h?.yazilan.find((y) => y.konu === t.konu && y.no === t.no)?.gun ?? bugunTarihi() }));
    if (!h) koy(undefined, { ...bos, id: crypto.randomUUID(), ad: x.ad, durum: 'bekliyor', yazilan });
    else koy(h, degisti ? { ...h, durum: x.konusacak ? 'konusulacak' : h.durum, yazilan } : h);
  }

  const konuNo = (ad: string) => kitaplar.filter((k) => sonra.kitaplar.some((x) => x.id === k.id)).flatMap((k) => k.konular).find((c) => c.ad === ad)?.id;
  const notlar = o.hal.notlar.filter((n) => {
    const ad = konuAdi(kitaplar, n.konu);
    return !ad || (n.tur === 'sor' ? sonra.sor.includes(ad) : sonra.kapananFark.includes(`${ad}|${n.deneme}`));
  });
  const ekle = (ad: string, tur: 'sor' | 'fark', deneme = 0) => {
    const konu = konuNo(ad);
    if (konu) notlar.push({ konu, tur, deneme });
  };
  for (const ad of sonra.sor) if (!once.sor.includes(ad)) ekle(ad, 'sor');
  for (const f of sonra.kapananFark) if (!once.kapananFark.includes(f)) ekle(f.slice(0, f.lastIndexOf('|')), 'fark', Number(f.slice(f.lastIndexOf('|') + 1)));

  return { kitaplar: [...o.hal.kitaplar.filter((h) => kalan.has(h)).map((h) => yerine.get(h) ?? h), ...yeni], testler: [...testler.values()], planlar: [...planlar.values()], notlar };
}

interface Yazilacak { p_hal: Hal; p_raf?: unknown; p_mesaj?: string }
/** Okur, kuralı işletir, yazar. Arada başka cihazdan yazıldıysa yeniden okuyup dener. */
async function yaz(p_ogrenci: string | null, p_kitap: string | null, hazirla: (v: Gelen, o: Kisi) => Yazilacak | null): Promise<string> {
  for (let n = 0; n < 4; n++) {
    const v = await oku(p_ogrenci, p_kitap);
    const o = v.ogrenciler[0];
    if (!o) throw new KuralHatasi('Bu öğrenci sana bağlı değil');
    const y = hazirla(v, o);
    if (!y || (!y.p_raf && !y.p_mesaj && y.p_hal === o.hal)) return '';
    const s = await al<{ geri: string | null } | null>(vt.rpc('kitap_yaz', { p_ogrenci: o.id, p_surum: o.surum, ...y }));
    if (s) return s.geri ?? '';
  }
  throw new UlasilamadiHatasi('sunucu');
}

// ---- Öğrenci

function ogrenciVerisi(v: Gelen, o: Kisi, s = kur(o, v.kitaplar, false)): KitaplarBilgisi {
  const yerler = new Map(v.kitaplar.filter((k) => s.kitaplar.some((x) => x.id === k.id && x.tur === 'ana')).flatMap((k) => k.konular.flatMap((c) => c.testler.map((id, i) => [id, { konu: c.ad, no: i + 1 }] as const))));
  return { tarih: bugunTarihi(), kitaplar: s.kitaplar, onay: s.onay, sor: s.sor, program: o.bugun.flatMap((id) => yerler.get(id) ?? []), raf: rafCevir(v.raf) };
}

async function kitaplarOku(): Promise<KitaplarBilgisi> {
  const v = await oku();
  return ogrenciVerisi(v, v.ogrenciler[0]);
}

async function kitapYaz(is: KitapIsi): Promise<KitaplarBilgisi> {
  await yaz(null, null, (v, o) => {
    const once = kur(o, v.kitaplar, false);
    const eski = ogrenciVerisi(v, o, once);
    const sonra = uygula(eski, is);
    return sonra === eski ? null : { p_hal: kaydaIsle(o, v.kitaplar, once, { ...once, ...sonra }) };
  });
  return kitaplarOku();
}

// ---- Koç

function kocOgrencisi(v: Gelen, o: Kisi, s = kur(o, v.kitaplar, true)): KocKitapOgrencisi {
  const [eski] = s.eskiler;
  const satir: OgrenciSatiri = { ...o, hesap: { ad: o.ad } };
  return {
    id: o.id,
    ad: o.ad,
    sinif: sinifAdi(o),
    ...(o.dershane && { dershaneli: true }),
    kitaplar: s.kitaplar,
    onay: s.onay,
    sor: s.sor,
    eksik: o.eksik,
    // Karnedeki kazanımların soru sayısı henüz tutulmuyor; test ve deneme farkı karne yüklemeyle açılır.
    denemeler: {},
    kapananFark: s.kapananFark,
    sinav: v.ayar.sinavlar[`${o.sinav_yili} ${o.sinav}`] ?? `${o.sinav_yili}-06-15`,
    ilkKayit: o.ilk_kayit ?? bugunTarihi(),
    ...(eski && {
      eskiKitap: {
        ad: eski.kitap.ad,
        ders: eski.kitap.ders,
        yil: String(eski.kitap.yil),
        sinav: sinavYazisi(satir).split(', ')[1],
        konular: eski.kitap.konular.map((c) => ({ ad: c.ad, sayi: c.testler.length, soru: rafKonusu(c.ad, c.sorular).soru, uyum: o.uyum[c.id] ?? 'kalkti' })),
      },
    }),
  };
}

function kocVerisi(v: Gelen): KocKitapVerisi {
  const { sinavlar, ...ayar } = v.ayar;
  const konular: Record<string, string[]> = {};
  for (const k of v.konular) (konular[`${k.ders}|${sinifYazisi(k.sinif)}|${k.program}`] ??= []).push(k.ad);
  return {
    alindi: new Date().toISOString(),
    tarih: bugunTarihi(),
    ayar: { ...ayar, sinav: Object.values(sinavlar).sort().find((t) => t >= bugunTarihi()) ?? `${Number(bugunTarihi().slice(0, 4)) + 1}-06-15` },
    ogrenciler: v.ogrenciler.map((o) => kocOgrencisi(v, o)),
    toplam: v.ogrenciler.length,
    raf: rafCevir(v.raf),
    konular,
  };
}

/** Kütüphaneye giren kitap: testler konu konu, konusu belli olmayanlar sonda. */
function rafSatiri(id: string, k: YeniRafKitabi) {
  const konular = k.konular.map((c) => ({ id: c.ad, ad: c.ad, testler: sorulari(c).map(() => crypto.randomUUID() as string), sorular: sorulari(c) }));
  return {
    kitap: { id, ad: k.ad, ders: k.ders, yil: Number(k.yil), konular } satisfies KitapSatiri,
    p_raf: {
      ekle: {
        id, ad: k.ad, ders: k.ders, yayin: k.yayin, yil: k.yil, sinif: k.sinif.split('.')[0], program: k.program,
        testler: [
          ...konular.flatMap((c) => c.testler.map((t, i) => ({ id: t, ad: `Test ${i + 1}`, konu: c.ad, soru: c.sorular[i] }))),
          ...k.belirsiz.map((b) => ({ id: crypto.randomUUID(), ad: b.ad, konu: null, soru: b.soru, secenekler: b.secenekler })),
        ],
      },
    },
  };
}

const yalnizRaf = async (p_raf: unknown) => (await al<{ geri: string }>(vt.rpc('kitap_yaz', { p_raf }))).geri;

function kocIsi(is: KocKitapIsi): Promise<string> {
  const kurala = (kisi: string, kitap: string | null, ek?: (v: Gelen) => { satir?: KitapSatiri; p_raf?: unknown; id?: string }, p_mesaj?: string) =>
    yaz(kisi, kitap, (v, o) => {
      const e = ek?.(v) ?? {};
      const satirlar = e.satir ? [...v.kitaplar, e.satir] : v.kitaplar;
      const once = kur(o, satirlar, true);
      const [sonra] = kocUygula({ ...kocVerisi({ ...v, ogrenciler: [] }), ogrenciler: [kocOgrencisi(v, o, once)] }, is, e.id).ogrenciler;
      return { p_hal: kaydaIsle(o, satirlar, once, { ...once, ...sonra }), ...(e.p_raf ? { p_raf: e.p_raf } : {}), ...(p_mesaj && { p_mesaj }) };
    });

  switch (is.tur) {
    case 'rafaEkle': {
      const id = crypto.randomUUID();
      const { kitap, p_raf } = rafSatiri(id, is.kitap);
      return is.onay ? kurala(is.onay.kisi, null, () => ({ satir: kitap, p_raf, id })) : yalnizRaf(p_raf);
    }
    case 'konusuBelli':
      return yalnizRaf({ belli: { kitap: is.raf, testler: is.secilen } });
    case 'eskiKitap':
      return yaz(is.kisi, null, (v, o) => {
        const [eski] = kur(o, v.kitaplar, true).eskiler;
        if (!eski) return null;
        const secilen = eski.kitap.konular.filter((c) => is.konular.includes(c.ad) && o.uyum[c.id] !== 'kalkti').map((c) => c.id);
        return { p_hal: { ...o.hal, kitaplar: o.hal.kitaplar.map((h): HalKitabi => (h !== eski.hal ? h : secilen.length ? { ...h, konular: secilen, yeni: false } : { ...h, durum: 'konusulacak' })) } };
      });
    case 'onay':
      return kurala(is.kisi, is.raf ?? null);
    case 'test':
      return kurala(is.kisi, null, undefined, is.ne === 'hatirlat' ? `${is.konu}, Test ${is.no}: çözdüğünü işaretledin, sonucu bekliyor. Kitaplarım'dan yazabilir misin?` : undefined);
    default:
      return kurala(is.kisi, null);
  }
}

const kocKitaplari = async () => kocVerisi(await oku());

export const kitap = {
  kitaplarOku,
  kitapYaz: (_hesap, is) => kitapYaz(is),
  kocKitaplari,
  async kocKitapYaz(_hesap, is) {
    const geri = await kocIsi(is);
    return { veri: await kocKitaplari(), geri };
  },
  async kitapGeriAl(_hesap, geri) {
    if (geri) await al(vt.rpc('kitap_geri_al', { p_geri: geri }));
    return kocKitaplari();
  },
  async excelOku(_hesap, dosya, k) {
    return excelOku(dosya, konuListesi((await kocKitaplari()).konular, k));
  },
} satisfies Partial<Servis>;
