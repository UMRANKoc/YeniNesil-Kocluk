import { adUyar } from '../../ortak/metin';
import { bugunTarihi } from '../../ortak/tarih';
import { dosyaKur, karneCoz, karneSayfalari, kazanimAnahtari, kazanimBagla, okunanSayi, okunmamaNedeni } from '../../sinav/karne';
import type { DenemelerBilgisi, DenemeNotu, KarneOkuma, KarneSayfasi, KocKarneIsi, KocKarneVerisi, OkunanKarne, Servis, Sinav } from '../tipler';
import { al, vt } from './baglanti';
import { adiyla, denemeleriOku, sablonBul, sablonOku, sinavlariOku, VELI_BEKLEME, type Sablon, type SinavaGiren } from './sinav';

// Karne yükleyenin cihazında okunur, buraya yalnız sayılar ve kazanımlar gönderilir.

const DOSYA_GUN = 7;

/** Dosyaların yazısı, karne karne. PDF okuyucu büyüktür, ancak gerekince iner. */
async function karneYazilari(dosyalar: File[]) {
  const { pdfYazisi } = await import('../../sinav/pdf');
  const l: string[] = [];
  // Bozuk ya da şifreli dosyadan yazı çıkmaz, okunamadı sayılır.
  for (const d of dosyalar) l.push(...karneSayfalari(await pdfYazisi(d).catch(() => [''])));
  return l;
}

interface DersSatiri { ders_id: string; dogru: number | null; yanlis: number | null; bos: number | null; net: number | null }
interface KazanimSatiri { ders_id: string; cumle: string; yanlis: number; bos: number }
interface KarneSatiri { yayin: string | null; tarih: string | null; dersler: DersSatiri[]; kazanimlar: KazanimSatiri[]; toplam: number | null }
type Bag = { yayin: string; ders_id: string; cumle: string; konu_id: string | null };

const gonderilen = (s: Sablon, k: OkunanKarne) => ({
  sablon_id: s.id, yayin: k.yayin || null, ad: k.ad || null, tarih: k.tarih || null, toplam_net: k.toplam ?? null,
  dersler: Object.entries(k.dersler).map(([ad, n]) => ({ ders_id: s.dersId.get(ad), ...n })),
  kazanimlar: k.kazanimlar.map(({ ders, cumle, yanlis, bos }) => ({ ders_id: s.dersId.get(ders), cumle, yanlis, bos })),
});

const okunanKarne = (s: Sablon, k: KarneSatiri & { ad: string | null }, dersler: DersSatiri[]): OkunanKarne => ({
  yayin: k.yayin ?? '',
  ad: k.ad ?? '',
  tarih: k.tarih ?? '',
  toplam: k.toplam ?? undefined,
  dersler: Object.fromEntries(dersler.flatMap((d) => {
    const ad = adiyla(s.dersId, d.ders_id);
    return ad ? [[ad, { dogru: d.dogru ?? undefined, yanlis: d.yanlis ?? undefined, bos: d.bos ?? undefined, net: d.net ?? undefined }]] : [];
  })),
  kazanimlar: k.kazanimlar.flatMap((x) => { const ders = adiyla(s.dersId, x.ders_id); return ders ? [{ ders, cumle: x.cumle, yanlis: x.yanlis, bos: x.bos }] : []; }),
});

const baglar = (s: Sablon, l: Bag[]): KocKarneVerisi['baglar'] =>
  Object.fromEntries(l.map((b) => [kazanimAnahtari(b.yayin, { ders: adiyla(s.dersId, b.ders_id) ?? '', cumle: b.cumle }), adiyla(s.konuId, b.konu_id) ?? null]));

const yazilanDersler = (s: Sablon, d: Sinav['dersler']) => Object.entries(d).map(([ad, [yanlis, bos]]) => ({ ders_id: s.dersId.get(ad), yanlis, bos }));

// --- Öğrenci

const DURUM: Record<string, Exclude<KarneOkuma['durum'], 'okundu' | 'okunuyor'>> = { okunamadi: 'okunamadi', karne_degil: 'karneDegil', taninmadi: 'taninmadi', baskasinin: 'baskasi' };
const DURUM_ADI = { okunamadi: 'okunamadi', karneDegil: 'karne_degil', taninmadi: 'taninmadi' } as const;

/** Öğrencinin kontrol bekleyen karnesi. */
export async function karnem(s: Sablon): Promise<Pick<DenemelerBilgisi, 'okuma' | 'karneKapali'>> {
  const v = await al<{ acik: boolean; durum?: string; baglar?: Bag[]; karne?: (KarneSatiri & { ad: string | null }) | null }>(vt.rpc('karnem'));
  return {
    karneKapali: !v.acik || undefined,
    okuma: v.karne ? { durum: 'okundu', karne: kazanimBagla(s, baglar(s, v.baglar ?? []), okunanKarne(s, v.karne, v.karne.dersler)) }
      : v.durum && DURUM[v.durum] ? { durum: DURUM[v.durum] } : undefined,
  };
}

export const karnemiKaydet = (s: Sablon, x: Pick<Sinav, 'id' | 'yayin' | 'ad' | 'tarih' | 'dersler' | 'boyle'>) =>
  al(vt.rpc('karnemi_kaydet', { p_id: x.id, p_yayin: x.yayin, p_ad: x.ad, p_tarih: x.tarih, p_dersler: yazilanDersler(s, x.dersler), p_boyle: !!x.boyle }));

async function ogrenciYukle(ad: string, id: string, dosya: File) {
  const s = await sablonOku(id);
  const yazilar = await karneYazilari([dosya]);
  const karneler = yazilar.flatMap((m) => karneCoz(s, m) ?? []);
  // Kurumun bütün sınıfı içeren dosyasında öğrencinin kendi karnesi aranır.
  const benim = karneler.find((k) => adUyar(k.kisi.ad, ad)) ?? (karneler.length === 1 && !karneler[0].kisi.ad ? karneler[0] : undefined);
  const durum = benim ? (Object.keys(benim.karne.dersler).length ? 'okundu' : okunmamaNedeni(yazilar.join('\n')) === 'taninmadi' ? 'taninmadi' : 'okunamadi')
    : karneler.length ? 'baskasinin'
    : DURUM_ADI[okunmamaNedeni(yazilar.join('\n'))];
  await al(vt.rpc('karne_yukle', { p_durum: durum, p_karneler: durum === 'okundu' ? [gonderilen(s, benim!.karne)] : [] }));
}

// --- Koç

interface KocKarnesi extends KarneSatiri {
  id: string;
  ad: string | null;
  sinif: string | null;
  sablon_id: string;
  deneme: string | null;
  okunan: DersSatiri[];
  kisi: string | null;
  neden: string | null;
  adaylar: string[];
  boyle: boolean;
  cozuldu: boolean;
  sorun: 'kisi' | 'bilgi' | 'sayi' | 'iki_karne' | null;
  durum: 'bekliyor' | 'bekletildi' | 'istendi' | 'kaydedildi';
}
interface NotSatiri { id: string; ogrenci: string; ad: string; tur: 'itiraz' | 'boyle' | 'bilinmeyen' | 'silindi' | 'islendi'; deneme: string; deneme_ad: string; ders: string | null; konu: string | null; neden: 'benim_degil' | 'sayi_yanlis' | null }
interface KocVerisi {
  acik: boolean;
  ogrenciler: { id: string; ad: string; sinif: string; sinav: 'LGS' | 'YKS'; yil: number }[];
  dosya: { yuklendi: string; durum: string; karneler: KocKarnesi[]; kayitlar: { an: string; karneler: string[] }[] } | null;
  baglar: Bag[];
  notlar: NotSatiri[];
}
const kocVerisi = () => al<KocVerisi>(vt.rpc('karneleri_oku'));

/** Koçun öğrencilerinin girdiği sınavlar. */
async function sablonlar(v: KocVerisi): Promise<Sablon[]> {
  const l = await al<SinavaGiren[]>(vt.from('ogrenci').select('sinav, sinav_yili, program').in('id', v.ogrenciler.map((o) => o.id)));
  const tek = new Map(l.map((o) => [o.sinav + o.sinav_yili, o]));
  return Promise.all([...tek.values()].sort((a, b) => a.sinav_yili - b.sinav_yili || a.sinav.localeCompare(b.sinav)).map(sablonBul));
}

function sayfasi(s: Sablon, k: KocKarnesi): KarneSayfasi {
  const okunan = okunanKarne(s, { ...k, ad: k.deneme }, k.okunan);
  const simdiki = okunanKarne(s, { ...k, ad: k.deneme }, k.dersler).dersler;
  const sayilar = Object.entries(simdiki).flatMap(([ad, n]) => { const x = okunanSayi(n); return x ? [[ad, x] as const] : []; });
  const degisti = sayilar.some(([ad, n]) => okunanSayi(okunan.dersler[ad])?.join() !== n.join());
  return {
    id: k.id,
    yazan: [k.ad, k.sinif].filter(Boolean).join(' · '),
    okunan,
    kisi: k.kisi ?? undefined,
    adaylar: k.adaylar,
    neden: k.neden ?? undefined,
    yazilan: degisti ? Object.fromEntries(sayilar) : undefined,
    boyle: k.boyle || undefined,
    ikiKarne: k.sorun === 'iki_karne' || undefined,
    cozuldu: k.cozuldu || undefined,
    istendi: k.durum === 'istendi' || undefined,
    ayrildi: k.durum === 'bekletildi' || undefined,
  };
}

const NOT: Record<Exclude<NotSatiri['tur'], 'itiraz'>, (n: NotSatiri) => string> = {
  boyle: (n) => `${n.deneme_ad}: bir ders karnedeki netle tutmuyor, karnede böyle yazıyor dedi`,
  bilinmeyen: (n) => `${n.deneme_ad}: ${n.ders} yanlışlarının konusunu bilmiyor`,
  silindi: (n) => `${n.deneme_ad} denemesini sildi`,
  islendi: (n) => `${n.konu} konusunu işledim, dedi`,
};
async function notu(n: NotSatiri): Promise<DenemeNotu> {
  const ortak = { id: n.id, ogrenci: n.ogrenci, ad: n.ad };
  if (n.tur !== 'itiraz') return { ...ortak, metin: NOT[n.tur](n) };
  const sablon = await sablonOku(n.ogrenci);
  const sinav = (await sinavlariOku(n.ogrenci, sablon)).find((x) => x.id === n.deneme);
  return {
    ...ortak,
    metin: n.neden === 'benim_degil' ? 'Bu karne benim değil, dedi' : `Bir sayı yanlış, dedi${n.ders ? `: ${n.ders}` : ''}`,
    itiraz: sinav && { sinav, sablon: { dersler: sablon.dersler, goturme: sablon.goturme } },
  };
}

async function kocOku(): Promise<{ veri: KocKarneVerisi; s: Sablon | undefined }> {
  const v = await kocVerisi();
  const l = await sablonlar(v);
  const karneler = v.dosya?.karneler ?? [];
  const s = l.find((x) => karneler.some((k) => x.surumler.includes(k.sablon_id))) ?? l[0];
  return {
    s,
    veri: {
      alindi: new Date().toISOString(),
      tarih: bugunTarihi(),
      dersler: s?.dersler ?? [],
      goturme: s?.goturme ?? 0,
      veliBekleme: VELI_BEKLEME,
      dosyaGun: DOSYA_GUN,
      ogrenciler: v.ogrenciler.map(({ id, ad, sinif }) => ({ id, ad, sinif })),
      kapali: !v.acik || undefined,
      okunamadi: (v.dosya && v.dosya.durum !== 'okundu') || undefined,
      dosya: s && v.dosya && karneler.length ? {
        yuklendi: v.dosya.yuklendi,
        sayfalar: karneler.map((k) => sayfasi(s, k)),
        kayitlar: v.dosya.kayitlar.map((k) => ({ an: k.an, sayfalar: k.karneler })),
      } : undefined,
      baglar: s ? baglar(s, v.baglar) : {},
      notlar: await Promise.all(v.notlar.map(notu)),
    },
  };
}

async function kocYukle(dosyalar: File[]) {
  const v = await kocVerisi();
  const yazilar = await karneYazilari(dosyalar);
  // Dersleri en çok tutan sınavın karnesidir.
  const [s] = (await sablonlar(v))
    .map((x) => ({ x, n: yazilar.reduce((t, m) => t + Object.keys(karneCoz(x, m)?.karne.dersler ?? {}).length, 0) }))
    .sort((a, b) => b.n - a.n).filter((x) => x.n > 0).map((x) => x.x);
  if (!s) return al(vt.rpc('karne_yukle', { p_durum: DURUM_ADI[okunmamaNedeni(yazilar.join('\n'))] }));
  const girenler = v.ogrenciler.filter((o) => (o.sinav === 'LGS') === (s.sinav === 'LGS'));
  const { sayfalar } = dosyaKur(s, yazilar, girenler, new Date().toISOString());
  return al(vt.rpc('karne_yukle', {
    p_durum: 'okundu',
    p_karneler: sayfalar.map((x) => {
      const [ad, sinif] = x.yazan.split(' · ');
      return { ...gonderilen(s, x.okunan), karnedeki_ad: ad?.slice(0, 120) || null, karnedeki_sinif: sinif?.slice(0, 20) || null, kisi: x.kisi ?? null, neden: x.neden ?? null, adaylar: x.adaylar };
    }),
  }));
}

async function kocYaz(is: KocKarneIsi) {
  let p: Record<string, unknown> = is;
  if (is.tur === 'sayi') p = { ...is, dersler: yazilanDersler((await kocOku()).s!, is.dersler) };
  if (is.tur === 'kazanim') {
    const { veri, s } = await kocOku();
    const k = veri.dosya?.sayfalar.flatMap((x) => x.okunan.kazanimlar.map((y) => ({ ...y, yayin: x.okunan.yayin }))).find((y) => kazanimAnahtari(y.yayin, y) === is.anahtar);
    if (!k) return;
    p = { tur: is.tur, yayin: k.yayin, ders_id: s!.dersId.get(k.ders), cumle: k.cumle, konu_id: is.konu && s!.konuId.get(is.konu) };
  }
  if (is.tur === 'itiraz') p = { tur: is.tur, deneme: is.sinav, karar: is.karar, dersler: is.dersler && yazilanDersler(await sablonOku(is.ogrenci), is.dersler) };
  await al(vt.rpc('karneleri_yaz', { p_is: p }));
}

export const karne = {
  async karneYukle(_hesap, dosya) {
    const [ben] = await al<{ id: string; ad: string; soyad: string }[]>(vt.from('hesap').select('id, ad, soyad').eq('rol', 'ogrenci'));
    await ogrenciYukle(`${ben.ad} ${ben.soyad}`, ben.id, dosya);
    return denemeleriOku();
  },
  async karneSil() {
    await al(vt.rpc('karnemi_sil'));
    return denemeleriOku();
  },
  kocKarneleri: async () => (await kocOku()).veri,
  async karneleriYukle(_hesap, dosyalar) {
    await kocYukle(dosyalar);
    return (await kocOku()).veri;
  },
  async kocKarneYaz(_hesap, is) {
    await kocYaz(is);
    return (await kocOku()).veri;
  },
} satisfies Partial<Servis>;
