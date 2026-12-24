import type { Kamp, KampAyari, KampOgrencisi, KampVerisi, KampVideosu, VideoListesi } from '../servis';
import { sayiIyelik } from '../ortak/metin';
import { gunEkle, gunFarki } from '../ortak/tarih';

// Kampın kuralları. Bitiş yalnız dakikadan değil, haftadaki boş görev yerinden
// çıkar: her videodan sonra testi gelir, günlük sınır aşılmaz.

const HEPSI = [0, 1, 2, 3, 4, 5, 6];
const topla = (l: number[]) => l.reduce((a, b) => a + b, 0);

/** Not alma payıyla, 5 dakikaya yuvarlanmış iş. */
export const videoIsi = (a: KampAyari, dk: number, hiz: number) => Math.max(5, Math.round(((dk / hiz) * a.pay) / 5) * 5);

export interface PlanSatiri {
  video: KampVideosu;
  /** Haftanın pazartesisi. */
  hafta: string;
  /** Yoksa video bitmiş, yalnız testi verilecek. */
  gun?: number;
  testGunu: number;
}
export interface Hesap {
  bitis: string;
  enGec: string;
  plan: PlanSatiri[];
}
/** Aynı öğrencinin haftada yer tutan öbür kampı. */
export type ObuKamp = { tempo: number; bitis?: string };

const haftalikYuk = (a: KampAyari, o: KampOgrencisi, tavan: number) => Math.min(tavan, Math.max(a.enAzGorev, o.verilen ? Math.floor((tavan * o.yapilan) / o.verilen) : 0));
/** Tatilsiz haftadaki görev sayısı. */
export const olaganYuk = (a: KampAyari, o: KampOgrencisi) => haftalikYuk(a, o, topla(o.sinir));

/** Haftaya sığan en çok video, testleriyle. */
export const enCokTempo = (a: KampAyari, o: KampOgrencisi, oburleri: ObuKamp[]) =>
  Math.max(0, Math.min(4, Math.floor((olaganYuk(a, o) - a.kampDisi - topla(oburleri.map((k) => 2 * k.tempo))) / 2)));

/** Hafta hafta, video kalmayana dek. Sığmıyorsa null. testler: koç açıklayınca ilk güne giren testler. */
export function hesapla(a: KampAyari, o: KampOgrencisi, videolar: KampVideosu[], { basla, tempo, hiz = 1, oburleri = [], testler = [] }: { basla: string; tempo: number; hiz?: number; oburleri?: ObuKamp[]; testler?: KampVideosu[] }): Hesap | null {
  const olagan = topla(o.sinir);
  const plan: PlanSatiri[] = [];
  let kalan = videolar;
  let pzt = basla;
  let hafta = 0;
  let bosHafta = 0;
  let bitis = basla;
  for (; (kalan.length || (!hafta && testler.length)) && hafta < 80; hafta++, pzt = gunEkle(pzt, 7)) {
    const acik = HEPSI.filter((g) => o.sinir[g] && !a.tatiller.includes(gunEkle(pzt, g)));
    const tavan = topla(acik.map((g) => o.sinir[g]));
    let bos = haftalikYuk(a, o, tavan) - Math.floor((a.kampDisi * tavan) / olagan) - topla(oburleri.map((k) => (!k.bitis || pzt <= k.bitis ? 2 * k.tempo : 0)));
    if (!hafta)
      for (const video of testler) {
        const testGunu = acik.shift() ?? 6;
        plan.push({ video, hafta: pzt, testGunu });
        bitis = gunEkle(pzt, testGunu);
        bos--;
      }
    const uzun = (v: KampVideosu) => videoIsi(a, v.dk, hiz) > a.enUzun;
    let k = 0;
    while (acik.length && k < tempo && k < kalan.length && (uzun(kalan[k]) ? 3 : 2) <= bos) bos -= uzun(kalan[k++]) ? 3 : 2;
    if (!k && ++bosHafta > 5) return null;
    if (k) bosHafta = 0;
    const n = acik.length;
    kalan.slice(0, k).forEach((video, i) => {
      const ilk = Math.min(n - 1, Math.floor((i * n) / k + 0.5));
      const testGunu = acik[Math.min(n - 1, ilk + (uzun(video) ? 2 : 1))];
      plan.push({ video, hafta: pzt, gun: acik[ilk], testGunu });
      bitis = gunEkle(pzt, testGunu);
    });
    kalan = kalan.slice(k);
  }
  return kalan.length ? null : { bitis, enGec: gunEkle(bitis, 7 * Math.ceil(hafta / 10)), plan };
}

export const ogrencisi = (v: KampVerisi, k: Pick<Kamp, 'ogrenciId'>) => v.ogrenciler.find((o) => o.id === k.ogrenciId)!;
export const sinavi = (v: Pick<KampVerisi, 'ayar'>, o: KampOgrencisi) => o.sinav ?? { ad: v.ayar.sinavAdi, gun: v.ayar.sinav };
export const suruyor = (k: Kamp) => !k.durdu && !k.bitti;

/** Öğrencinin süren öbür kampları. haric varsa yalnız ondan önce kurulanlar tarihiyle yer tutar. */
export function oburleri(v: KampVerisi, ogrenciId: string, haric?: string): ObuKamp[] {
  return v.kamplar.filter((k) => k.id !== haric && k.ogrenciId === ogrenciId && suruyor(k)).map((k) => ({ tempo: k.tempo, bitis: haric ? undefined : durum(v, k).hesap.bitis }));
}

export function durum(v: KampVerisi, k: Kamp) {
  const o = ogrencisi(v, k);
  const kalan = k.videolar.filter((x) => !x.bitti);
  const verilecek = kalan.filter((x) => !x.programda);
  const sira = v.kamplar.findIndex((x) => x.id === k.id);
  const onceki: ObuKamp[] = v.kamplar.slice(0, sira).filter((x) => x.ogrenciId === k.ogrenciId && suruyor(x)).map((x) => ({ tempo: x.tempo, bitis: durum(v, x).hesap.bitis }));
  const hesap: Hesap = hesapla(v.ayar, o, verilecek, {
    basla: o.ilkHafta > k.basla ? o.ilkHafta : k.basla,
    tempo: k.tempo,
    hiz: k.hiz,
    oburleri: onceki,
    testler: k.videolar.filter((x) => x.takildi !== undefined || x.testAcildi),
  }) ?? { bitis: k.enGec, enGec: k.enGec, plan: [] };
  const takilan = k.videolar.find((x) => x.takildi !== undefined);
  const ilkHafta = hesap.plan[0]?.hafta ?? o.ilkHafta;
  return {
    ogrenci: o,
    hesap,
    kalan: kalan.length,
    bitti: k.videolar.length - kalan.length,
    pekisti: k.videolar.filter((x) => x.test).length,
    takilan,
    /** Artı: kaç gün kaydı. */
    kayma: gunFarki(k.ilk, hesap.bitis),
    /** En geç tarih de aşıldı, koç yeni tarihi onaylar. */
    asti: suruyor(k) && hesap.bitis > k.enGec,
    ilkHafta,
    /** Takılınca haftaya yeni video yazılmaz. */
    buHafta: takilan || !suruyor(k) ? [] : hesap.plan.filter((x) => x.hafta === ilkHafta),
  };
}

export function sayacYazisi(k: Kamp) {
  const say = (f: (v: KampVideosu) => unknown) => k.videolar.filter(f).length;
  const n = k.videolar.length;
  if (say((v) => v.test)) return `${n} videodan ${sayiIyelik(say((v) => v.test))} pekişti`;
  return `${n} video, ${say((v) => v.bitti) ? `${sayiIyelik(say((v) => v.bitti))} bitti` : 'henüz başlamadı'}`;
}

/** Neden yalnız tarih daha da ileri giderse yenilenir. */
export function tempoDegistir(v: KampVerisi, k: Kamp, tempo: number): Kamp {
  const eski = k.nedenBitis ?? durum(v, k).hesap.bitis;
  const yeni = { ...k, tempo, durdu: false };
  const bitis = durum({ ...v, kamplar: v.kamplar.map((x) => (x.id === k.id ? yeni : x)) }, yeni).hesap.bitis;
  return bitis > eski ? { ...yeni, neden: 'Program yenilendi', nedenBitis: bitis } : { ...yeni, nedenBitis: eski };
}

// --- Kamp ekleme

export interface Ekleme {
  adim: 1 | 2 | 3;
  ogrenciId?: string;
  baglanti: string;
  /** Bağlantı yerine kayıtlı kamp ya da başka öğrencinin kampı. */
  kaynak?: { id: string; ad: string; tur: 'kayitli' | 'kamp' };
  liste?: VideoListesi;
  secili: string[];
  /** Konusuz videoların kararı: konu adı ya da çıkarıldı. */
  kararlar: Record<string, string | null>;
  tempo?: number;
  hedef: string;
  hiz: number;
}
export const bosEkleme = (): Ekleme => ({ adim: 1, baglanti: '', secili: [], kararlar: {}, hedef: '', hiz: 1 });

export function baglantiTuru(metin: string): 'liste' | 'tek' | null {
  const m = metin.trim();
  if (!/^(https?:\/\/)?((www|m)\.)?(youtube\.com\/(playlist|watch|shorts|live)|youtu\.be\/)/i.test(m)) return null;
  if (/[?&]list=[\w-]/.test(m)) return 'liste';
  return /[?&]v=[\w-]+|youtu\.be\/[\w-]+|\/(shorts|live)\/[\w-]+/.test(m) ? 'tek' : null;
}

/** Bitirdiği konular, dershanelide de eksik olmayanlar seçimsiz gelir. */
export function ilkSecim(o: KampOgrencisi, l: VideoListesi) {
  if (l.videolar.length === 1) return [l.videolar[0].id];
  return l.videolar.filter((v) => (o.eksik ? o.eksik.includes(v.konu) : !o.bitirdi.includes(v.konu))).map((v) => v.id);
}

/** Konunun videoları, koçun o konuya bağladıklarıyla. */
export function konuVideolari(e: Ekleme, konu: string): (KampVideosu & { eklenen?: string })[] {
  const l = e.liste!.videolar.filter((v) => v.konu === konu);
  return [...l, ...e.liste!.konusuz.filter((x) => e.kararlar[x.id] === konu).map((x, i) => ({ id: x.id, konu, no: l.length + i + 1, dk: x.dk, eklenen: x.ad }))];
}
export const konular = (l: { videolar: KampVideosu[] }) => [...new Set(l.videolar.map((v) => v.konu))];
/** Listedeki konular, koçun kararıyla eklenenler sonda. */
export const kampKonulari = (e: Ekleme) => [...new Set([...konular(e.liste!), ...Object.values(e.kararlar).filter((k) => k !== null)])];
export const dersi = (e: Ekleme) => e.liste!.ders || (e.liste!.konular?.find((k) => Object.values(e.kararlar).includes(k.ad))?.ders ?? '');
/** Konusu anlaşılmayan videoya verilebilecek konular. Dersi belli olunca yalnız o dersinkiler. */
export function secilebilir(e: Ekleme) {
  const ders = dersi(e);
  return e.liste!.konular?.filter((k) => !ders || k.ders === ders) ?? konular(e.liste!).map((ad) => ({ ders, ad }));
}
export const secilenler = (e: Ekleme): KampVideosu[] => kampKonulari(e).flatMap((k) => konuVideolari(e, k)).filter((v) => e.secili.includes(v.id)).map(({ eklenen: _, ...v }) => v);
export const kararsizlar = (e: Ekleme) => e.liste!.konusuz.filter((x) => e.kararlar[x.id] === undefined);

/** Çıkarılan ve açılmayan videolar, ilerleme de, yeni öğrenciye gitmez. */
export const kampListesi = (k: Kamp): VideoListesi => ({
  ad: k.ad, kanal: '', ders: k.ders, konusuz: [],
  videolar: k.videolar.filter((v) => !v.acilmiyor).map(({ id, konu, no, dk, izleme }) => ({ id, konu, no, dk, izleme })),
});

export function kampAdi(l: VideoListesi, videolar: KampVideosu[]) {
  const k = konular({ videolar });
  return k.length === 1 ? `${k[0]} videoları` : l.ad;
}

/** Tempo seçenekleri ve seçilenin sonucu. */
export function tempoHesabi(v: KampVerisi, e: Ekleme) {
  const o = v.ogrenciler.find((x) => x.id === e.ogrenciId)!;
  const videolar = secilenler(e);
  const obur = oburleri(v, o.id);
  const enCok = enCokTempo(v.ayar, o, obur);
  const bul = (tempo: number, l = videolar) => (tempo <= enCok ? hesapla(v.ayar, o, l, { basla: o.ilkHafta, tempo, hiz: e.hiz, oburleri: obur }) : null);
  const oneri = Math.max(1, Math.min(v.ayar.oneriTempo, enCok));
  const yetisen = (hedef: string) => [1, 2, 3, 4].find((t) => (bul(t)?.enGec ?? '9') <= hedef);
  const tempo = e.tempo ?? (e.hedef ? (yetisen(e.hedef) ?? Math.max(1, enCok)) : oneri);
  const sonuc = bul(tempo);
  let hedef: { tur: 'yakin' } | { tur: 'yeter'; tempo: number } | { tur: 'yetmez'; cikar: number } | null = null;
  if (e.hedef) {
    const t = yetisen(e.hedef);
    if (e.hedef < o.ilkHafta) hedef = { tur: 'yakin' };
    else if (t) hedef = { tur: 'yeter', tempo: t };
    else {
      let n = videolar.length;
      while (n > 0 && (bul(enCok, videolar.slice(0, n))?.enGec ?? '9') > e.hedef) n--;
      // 0: süre hiç yetmiyor.
      hedef = { tur: 'yetmez', cikar: n ? videolar.length - n : 0 };
    }
  }
  return {
    o, videolar, enCok, oneri, tempo, sonuc, hedef,
    secenekler: [1, 2, 3, 4].map((t) => ({ tempo: t, sonuc: bul(t) })),
    gecKaldi: !!sonuc && sonuc.enGec >= sinavi(v, o).gun,
    yakin: !!sonuc && gunFarki(sonuc.enGec, sinavi(v, o).gun) < v.ayar.tekrarGunu,
  };
}

/** "Basınç 1 ve 2. video" */
export function planYazisi(plan: PlanSatiri[]) {
  const gruplar = new Map<string, number[]>();
  for (const { video: v } of plan) gruplar.set(v.konu, [...(gruplar.get(v.konu) ?? []), v.no]);
  return [...gruplar].map(([ad, n]) => `${ad} ${n.length > 1 ? `${n.slice(0, -1).join(', ')} ve ` : ''}${n.at(-1)}. video`).join(', ');
}

/** Haftanın satırları gün sırasıyla, video kendi testinden önce. */
export const haftaSatirlari = (plan: PlanSatiri[]) =>
  plan
    .flatMap((p) => [...(p.gun === undefined ? [] : [{ gun: p.gun, video: p.video, test: false }]), { gun: p.testGunu, video: p.video, test: true }])
    .map((x, i) => ({ ...x, i }))
    .sort((a, b) => a.gun - b.gun || a.i - b.i);

