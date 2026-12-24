import { netYaz } from '../../ortak/net';
import { bugunTarihi, gunEkle, haftaninGunu, kisaTarih } from '../../ortak/tarih';
import type { Alan, DenemelerBilgisi, KarneKazanimi, KonuluDers, Servis, Sinav, SinavIsi, SinavTuru } from '../tipler';
import { al, vt } from './baglanti';
import { kendim } from './hafta';
import { karnem, karnemiKaydet } from './karne';
import { tek } from './ortak';

/** Veli yeni denemeyi 24 saat sonra görür. Süreyi veritabanı işletir, buradaki yalnız ekranda yazar. */
export const VELI_BEKLEME = 24;
const SAAT = 3_600_000;

interface SablonSatiri {
  id: string;
  ad: string;
  kok: string;
  gecerli: boolean;
  yanlis_goturen: number;
  sinav_sablonu_ders: { ders_id: string; soru_sayisi: number; katsayi: number; bolum: KonuluDers['bolum'] | null; alanlar: Alan[] | null; ders: { ad: string; sira: number } }[];
}

export interface Sablon extends Pick<DenemelerBilgisi, 'dersler' | 'goturme' | 'esik' | 'veliBekleme'> {
  id: string;
  sinav: 'LGS' | 'YKS';
  /** Yalnız YKS'de. */
  tur?: SinavTuru;
  alan?: Alan;
  /** Ders adı → numarası. */
  dersId: Map<string, string>;
  /** Kuralı sonradan değişen sınavın eski sürümleri de: eski denemeler onlarda durur. */
  surumler: string[];
  /** Konu adı → numarası. */
  konuId: Map<string, string>;
}
export const adiyla = (m: Map<string, string>, id: string | null | undefined) => (id ? [...m].find(([, v]) => v === id)?.[0] : undefined);

export interface SinavaGiren { sinav: 'LGS' | 'YKS'; sinav_yili: number; program: string; alan: Alan | 'dil' | null }
export const SINAVA_GIREN = 'sinav, sinav_yili, program, alan';
const girdigi = async (id: string) => (await al<SinavaGiren[]>(vt.from('ogrenci').select(SINAVA_GIREN).eq('id', id)))[0];

/** Öğrencinin gireceği sınavın dersleri, soru sayıları ve onaylı konuları. */
export async function sablonOku(ogrenciId: string, tur?: SinavTuru): Promise<Sablon> {
  const o = await girdigi(ogrenciId);
  const s = await sablonBul(o, tur);
  if (!s) throw new Error(`${o.sinav_yili} ${o.sinav} için yayında sınav şablonu yok`);
  return s;
}

/** YKS'de önce TYT, sonra yayındaysa AYT. */
export async function sablonlariOku(ogrenciId: string): Promise<Sablon[]> {
  const o = await girdigi(ogrenciId);
  const [ilk, ayt] = await Promise.all([sablonBul(o), o.sinav === 'YKS' ? sablonBul(o, 'AYT') : null]);
  if (!ilk) throw new Error(`${o.sinav_yili} ${o.sinav} için yayında sınav şablonu yok`);
  return ayt ? [ilk, ayt] : [ilk];
}

export async function sablonBul(o: SinavaGiren, tur: SinavTuru = 'TYT'): Promise<Sablon | null> {
  const [sablonlar, [esik]] = await Promise.all([
    al<SablonSatiri[]>(vt.from('sinav_sablonu').select('id, ad, kok, gecerli, yanlis_goturen, sinav_sablonu_ders(ders_id, soru_sayisi, katsayi, bolum, alanlar, ders(ad, sira))').eq('sinav', o.sinav).eq('yil', o.sinav_yili).eq('yayinda', true).order('ad')),
    al<{ deger: Record<string, number> }[]>(vt.from('ayar').select('deger').eq('anahtar', 'egilim_esigi')),
  ]);
  const yks = o.sinav === 'YKS';
  const alan = !yks || !o.alan || o.alan === 'dil' ? undefined : o.alan;
  const s = sablonlar.find((x) => x.gecerli && (!yks || x.ad.startsWith(tur)));
  if (!s) return null;
  const satirlar = s.sinav_sablonu_ders.filter((d) => !d.alanlar || !alan || d.alanlar.includes(alan)).sort((a, b) => a.ders.sira - b.ders.sira);
  const konular = await al<{ id: string; ad: string; ders_id: string }[]>(
    vt.from('konu').select('id, ad, ders_id').in('ders_id', satirlar.map((d) => d.ders_id)).eq('program', o.program).is('ust_id', null).not('onay_at', 'is', null).order('sinif').order('sira'),
  );
  return {
    id: s.id,
    sinav: o.sinav,
    tur: yks ? tur : undefined,
    alan,
    surumler: sablonlar.filter((x) => x.kok === s.kok).map((x) => x.id),
    goturme: s.yanlis_goturen,
    esik: esik.deger[o.sinav],
    veliBekleme: VELI_BEKLEME,
    dersler: satirlar.map((d) => ({ ad: d.ders.ad, soru: d.soru_sayisi, katsayi: d.katsayi, bolum: d.bolum ?? 'sayisal', konular: konular.filter((k) => k.ders_id === d.ders_id).map((k) => k.ad) })),
    dersId: new Map(satirlar.map((d) => [d.ders.ad, d.ders_id])),
    konuId: new Map(konular.map((k) => [k.ad, k.id])),
  };
}

interface SecimSatiri { bilinmeyen: string[]; oneri: string[] | null; secildi_at: string | null }
interface DenemeSatiri {
  id: string;
  ad: string;
  yayin: string | null;
  tarih: string;
  kapsam: Sinav['kapsam'];
  girildi_at: string;
  veliye_acik_at: string;
  silindi_at: string | null;
  itiraz_at: string | null;
  karne_yuklendi_at: string | null;
  deneme_ders: { ders_id: string; dogru: number; yanlis: number }[];
  deneme_eksigi: { konu_id: string; isaretli: boolean; programa: boolean }[];
  deneme_secimi: SecimSatiri | SecimSatiri[] | null;
  deneme_duzeltmesi: { an: string; alan: 'net' | 'yayin' | 'ad' | 'tarih'; ders_id: string | null; eski: string | null; yeni: string | null; veli_gorur: boolean }[];
  deneme_kazanimi: { yanlis: number; bos: number; kazanim: { cumle: string; ders_id: string; konu_id: string | null } }[];
  deneme_itirazi: { tur: 'benim_degil' | 'sayi_yanlis'; ders_id: string | null; acildi_at: string; kapandi_at: string | null }[];
}
const DENEME = `id, ad, yayin, tarih, kapsam, girildi_at, veliye_acik_at, silindi_at, itiraz_at, karne_yuklendi_at,
  deneme_ders(ders_id, dogru, yanlis), deneme_eksigi(konu_id, isaretli, programa), deneme_secimi(bilinmeyen, oneri, secildi_at),
  deneme_duzeltmesi(an, alan, ders_id, eski, yeni, veli_gorur), deneme_kazanimi(yanlis, bos, kazanim(cumle, ders_id, konu_id)),
  deneme_itirazi(tur, ders_id, acildi_at, kapandi_at)`.replace(/\s+/g, ' ');

const net = (x: string | null) => (x === null ? 'çözülmedi' : netYaz(Number(x)));

/** Bir kerede yapılan düzeltmeler tek satırda yazar. */
function izleri(s: Sablon, l: DenemeSatiri['deneme_duzeltmesi']): Sinav['izler'] {
  const sirasi = (x: (typeof l)[number]) => (x.ders_id ? [...s.dersId.values()].indexOf(x.ders_id) : 99);
  const anlar = [...new Set(l.filter((x) => x.veli_gorur).map((x) => x.an))].sort();
  if (!anlar.length) return undefined;
  return anlar.map((an) => ({
    tarih: bugunTarihi(new Date(an)),
    metin: l.filter((x) => x.an === an && x.veli_gorur).sort((a, b) => sirasi(a) - sirasi(b)).map((x) =>
      x.alan === 'net' ? `${adiyla(s.dersId, x.ders_id) ?? 'Bir ders'} ${net(x.eski)} idi, ${net(x.yeni)} oldu.`
      : x.alan === 'tarih' ? `Tarihi ${kisaTarih(x.eski!)} idi.`
      : `${x.alan === 'ad' ? 'Adı' : 'Yayını'} ${x.eski ?? 'yazılmamış'} idi.`).join(' '),
  }));
}

function sinavYap(s: Sablon, d: DenemeSatiri, karne?: { koctan: boolean; bakildi: boolean }): Sinav {
  const konulari = (l: { konu_id: string }[]) => l.flatMap((x) => adiyla(s.konuId, x.konu_id) ?? []);
  const secim = tek(d.deneme_secimi);
  const secili = konulari(d.deneme_eksigi.filter((x) => x.programa));
  const itiraz = d.deneme_itirazi.find((x) => !x.kapandi_at);
  const kazanimlar: KarneKazanimi[] = d.deneme_kazanimi.map((x) => ({ ders: adiyla(s.dersId, x.kazanim.ders_id)!, cumle: x.kazanim.cumle, yanlis: x.yanlis, bos: x.bos, konu: adiyla(s.konuId, x.kazanim.konu_id) }));
  // Açılış anını veritabanı tutar: erken açıldıysa paylaşılmış, geç açılacaksa itirazda beklemiştir.
  const kayma = Date.parse(d.veliye_acik_at) - Date.parse(d.girildi_at) - VELI_BEKLEME * SAAT;
  return {
    id: d.id,
    ad: d.ad,
    yayin: d.yayin ?? '',
    tarih: d.tarih,
    kapsam: d.kapsam,
    // Doğru sayısı esastır: soru sayısı sonradan değişse de net aynı kalır.
    dersler: Object.fromEntries(s.dersler.flatMap(({ ad, soru }) => d.deneme_ders.filter((x) => x.ders_id === s.dersId.get(ad)).map((x) => [ad, [x.yanlis, soru - x.dogru - x.yanlis] as [number, number]]))),
    isaret: konulari(d.deneme_eksigi.filter((x) => x.isaretli)),
    bilinmeyen: secim?.bilinmeyen.flatMap((x) => adiyla(s.dersId, x) ?? []) ?? [],
    // Veliye seçimin kendisi değil, yalnız seçilen konular gelir.
    secili: secim?.secildi_at || secili.length ? secili : undefined,
    oneri: secim?.oneri?.flatMap((x) => adiyla(s.konuId, x) ?? []),
    kayit: d.girildi_at,
    paylasildi: kayma < -1000 || undefined,
    bekledi: kayma > 1000 ? kayma : undefined,
    izler: izleri(s, d.deneme_duzeltmesi),
    silindi: d.silindi_at ? bugunTarihi(new Date(d.silindi_at)) : undefined,
    silinmeAni: d.silindi_at ?? undefined,
    yukleme: d.karne_yuklendi_at ? bugunTarihi(new Date(d.karne_yuklendi_at)) : undefined,
    kazanimlar: d.karne_yuklendi_at ? kazanimlar : undefined,
    koctan: karne?.koctan || undefined,
    gelen: (karne?.koctan && !karne.bakildi) || undefined,
    itiraz: d.itiraz_at ? { neden: itiraz?.tur === 'benim_degil' ? 'benimDegil' : 'sayi', ders: adiyla(s.dersId, itiraz?.ders_id), an: d.itiraz_at } : undefined,
  };
}

/** Satır kuralları süzer: veliye yalnız ona açılmış denemeler gelir. */
export async function sinavlariOku(ogrenciId: string, s: Sablon, veli = false): Promise<Sinav[]> {
  const l = await al<DenemeSatiri[]>(vt.from('deneme').select(DENEME).eq('ogrenci_id', ogrenciId).in('sablon_id', s.surumler).order('tarih').order('girildi_at'));
  return Promise.all(l.map(async (d) => {
    const [karne] = veli || !d.karne_yuklendi_at ? [] : await al<{ koctan: boolean; bakildi: boolean }[]>(vt.rpc('karne_bilgisi', { p_deneme: d.id }));
    return sinavYap(s, d, karne);
  }));
}

export async function denemeleriOku(tur?: SinavTuru): Promise<DenemelerBilgisi> {
  const { id } = await kendim();
  const tarih = bugunTarihi();
  const s = await sablonOku(id, tur);
  const [sinavlar, karne, takvim, islenen] = await Promise.all([
    sinavlariOku(id, s),
    karnem(s),
    al<{ konu_id: string }[]>(vt.from('konu_takvimi').select('konu_id').eq('ogrenci_id', id).lt('hafta_basi', gunEkle(tarih, -haftaninGunu(tarih)))),
    al<{ konu_id: string }[]>(vt.from('islenen_konu').select('konu_id').eq('ogrenci_id', id)),
  ]);
  const biten = [...takvim, ...islenen].flatMap((x) => adiyla(s.konuId, x.konu_id) ?? []);
  return { tur: s.tur, alan: s.alan, dersler: s.dersler, goturme: s.goturme, esik: s.esik, veliBekleme: s.veliBekleme, tarih, biten: [...new Set(biten)], sinavlar, ...karne };
}

async function yaz(is: SinavIsi, tur?: SinavTuru) {
  const sablonum = async () => sablonOku((await kendim()).id, tur);
  switch (is.tur) {
    case 'kaydet': {
      const s = await sablonum();
      if (is.karne) return karnemiKaydet(s, is.sinav);
      const { id, yayin, ad, tarih, kapsam, dersler } = is.sinav;
      return al(vt.rpc('deneme_yaz', {
        p_id: id, p_sablon: s.id, p_yayin: yayin, p_ad: ad, p_tarih: tarih, p_kapsam: kapsam,
        p_dersler: Object.entries(dersler).map(([d, [yanlis, bos]]) => ({ ders_id: s.dersId.get(d), yanlis, bos })),
      }));
    }
    case 'konular': {
      const s = await sablonum();
      const idler = (l: string[], m = s.konuId) => l.flatMap((x) => m.get(x) ?? []);
      return al(vt.rpc('deneme_konulari', { p_deneme: is.id, p_isaret: idler(is.isaret), p_bilinmeyen: idler(is.bilinmeyen, s.dersId), p_oneri: is.oneri && idler(is.oneri), p_secili: is.secili && idler(is.secili) }));
    }
    case 'islendi': {
      const { id } = await kendim();
      const konu_id = (await sablonum()).konuId.get(is.konu);
      return al(vt.from('islenen_konu').upsert({ ogrenci_id: id, konu_id }, { ignoreDuplicates: true }));
    }
    case 'itiraz':
      return al(vt.rpc('itiraz_et', { p_deneme: is.id, p_tur: is.neden === 'sayi' ? 'sayi_yanlis' : 'benim_degil', p_ders: is.ders && (await sablonum()).dersId.get(is.ders) }));
    case 'bakti':
      return al(vt.rpc('karneye_bak', { p_deneme: is.id }));
    case 'itirazGeri':
      return al(vt.rpc('itirazi_geri_cek', { p_deneme: is.id }));
    case 'paylas':
      return al(vt.rpc('deneme_paylas', { p_deneme: is.id }));
    case 'sil':
      return al(vt.rpc('deneme_sil', { p_deneme: is.id }));
    case 'geriAl':
      return al(vt.rpc('deneme_geri_getir', { p_deneme: is.id }));
  }
}

export const sinav = {
  denemeleriOku: (_hesap, tur) => denemeleriOku(tur),
  async denemeYaz(_hesap, is, tur) {
    await yaz(is, tur);
    return denemeleriOku(tur);
  },
  async alanSec(_hesap, alan) {
    await al(vt.rpc('alanimi_sec', { p_alan: alan }));
    return denemeleriOku('AYT');
  },
} satisfies Partial<Servis>;
