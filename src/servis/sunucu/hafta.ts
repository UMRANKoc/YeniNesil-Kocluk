import { ayniGunler, gunDegistir, kartCikar } from '../../hafta/mantik';
import { bugunTarihi, gunEkle, haftaninGunu, programHaftasi } from '../../ortak/tarih';
import type { HaftaIsi, HaftamBilgisi, OgrenciHaftasi, ProgramGorevi, Servis } from '../tipler';
import { al, vt } from './baglanti';
import { degisenGunler, dershaneDersleri, haftaOku, ilkMi, OGRENCI, sinavYazisi, sinirlar, YANIT, type OgrenciSatiri } from './ortak';

type Yer = Pick<OgrenciHaftasi, 'gunler' | 'gorevler' | 'sigmayan'>;
/** Son gün değişikliğinin öncesi. Uygulama kapanınca geri alınamaz. */
const oncekiler = new Map<string, { once: NonNullable<OgrenciHaftasi['once']>; sonra: Yer }>();

export async function kendim(): Promise<OgrenciSatiri> {
  const [o] = await al<OgrenciSatiri[]>(vt.from('ogrenci').select(OGRENCI));
  return o;
}

export interface BaslangicSatiri { sinif_dogru: boolean | null; kitap_yok: string[]; koc_bakti_at: string | null; bitti: boolean }
export const baslangicOku = async (id: string) =>
  (await al<BaslangicSatiri[]>(vt.from('baslangic_yaniti').select('sinif_dogru, kitap_yok, koc_bakti_at, bitti').eq('ogrenci_id', id)))[0] as BaslangicSatiri | undefined;

const yerleri = (h: Yer) => [...(h.gorevler ?? []).map((x) => `${x.id}@${x.gun}`), ...h.sigmayan.map((x) => `${x.id}@-`)].sort().join();
const ayniYer = (a: Yer, b: Yer) => ayniGunler(a.gunler, b.gunler) && yerleri(a) === yerleri(b);

async function haftamOku(): Promise<HaftamBilgisi> {
  const tarih = bugunTarihi();
  const o = await kendim();
  const ilkKez = await ilkMi(o.id);
  const ilk = ilkKez ? programHaftasi(tarih) : gunEkle(tarih, -haftaninGunu(tarih));
  const [bu, gelecek, sinir, dersler, baslangic] = await Promise.all([haftaOku(o.id, ilk, tarih, ilkKez), haftaOku(o.id, gunEkle(ilk, 7), tarih, ilkKez), sinirlar(o), dershaneDersleri(o.id), baslangicOku(o.id)]);
  for (const { hafta } of [bu, gelecek]) {
    const k = oncekiler.get(o.id + hafta.hafta);
    // Bu arada koç bir şey değiştirdiyse eski hâle dönülmez.
    if (k && ayniYer(k.sonra, hafta)) hafta.once = k.once;
  }
  const dersProgrami = Object.keys(dersler).length > 0;
  return {
    tarih,
    sinif: sinavYazisi(o),
    sinifYanlis: baslangic?.sinif_dogru === false,
    ilkKez,
    dersProgrami,
    sinir,
    gorevDakika: o.sinav === 'YKS' ? 40 : undefined,
    bu: bu.hafta,
    gelecek: gelecek.hafta,
    kart: !ilkKez && kartCikar(haftaninGunu(tarih), dersProgrami, bu.hafta.gunler, gelecek.hafta),
    kitapYok: baslangic?.kitap_yok ?? [],
  };
}

/** Günleri ve görevlerin yeni yerlerini birlikte yazar; sunucu sınırları yeniden denetler. */
async function yerlestir(h: OgrenciHaftasi, yeni: Yer) {
  const gunler = degisenGunler(h.hafta, h.gunler, yeni.gunler).filter((x) => x.g >= h.ilkGun && !h.tatiller.includes(x.g));
  const eski = new Map<string, number | null>([...(h.gorevler ?? []).map((x) => [x.id, x.gun] as const), ...h.sigmayan.map((x) => [x.id, null] as const)]);
  const yerler = [...(yeni.gorevler ?? []).map((x: ProgramGorevi) => [x.id, x.gun] as const), ...yeni.sigmayan.map((x) => [x.id, null] as const)].filter(([id, gun]) => eski.get(id) !== gun);
  // Pazar dışındaki dinlenmeyi öğrenci seçemez, yalnız önerilir.
  const dinlenme = gunler.find((x) => x.secim === 'dinlenme' && x.g !== 6);
  await al(vt.rpc('haftam_yaz', {
    p_hafta: h.hafta,
    p_gunler: gunler.filter((x) => x !== dinlenme).map(({ gun, secim }) => ({ gun, secim })),
    p_yerler: yerler.map(([anahtar, gun]) => ({ anahtar, gun: gun === null ? null : gunEkle(h.hafta, gun) })),
    p_dinlenme: dinlenme?.gun ?? null,
  }));
}

async function yaz(is: HaftaIsi) {
  if (is.tur === 'sinifYanlis') return void (await al(vt.rpc('sinifim_yanlis')));
  if (is.tur === 'kitapYok') return void (await al(vt.rpc('kitabim_yok', { p_ders: is.ders })));
  const v = await haftamOku();
  const h = [v.bu, v.gelecek].find((x) => x.hafta === is.hafta);
  if (!h) return;
  const anahtar = (await kendim()).id + h.hafta;
  if (is.tur === 'yanit') {
    // Geçen gün ve program gittikten sonra gelen toptan yanıt görevleri bozmasın.
    if (h.gorevler) return;
    const gunler = degisenGunler(h.hafta, h.gunler, is.gunler).filter((x) => x.g >= h.ilkGun && !h.tatiller.includes(x.g) && (x.secim !== 'dinlenme' || x.g === 6));
    return void (await al(vt.rpc('haftayi_yanitla', { p_hafta: h.hafta, p_yanit: YANIT[is.yanit], p_gunler: gunler.map(({ gun, secim }) => ({ gun, secim })) })));
  }
  if (is.tur === 'geriAl') {
    if (h.once) await yerlestir(h, h.once);
    oncekiler.delete(anahtar);
    return;
  }
  const { hafta } = gunDegistir(v.sinir, h, is.gun, is.hal);
  if (hafta === h) return;
  await yerlestir(h, hafta);
  oncekiler.set(anahtar, { once: hafta.once!, sonra: hafta });
}

export const hafta = {
  haftamOku,
  async haftamYaz(_hesap, is) {
    await yaz(is);
    return haftamOku();
  },
} satisfies Partial<Servis>;
