import { isGunleri, onunde, yaklasanTatil } from '../../randevu/mantik';
import { bugunTarihi, gunEkle, gunFarki, saatYaz } from '../../ortak/tarih';
import type { GorusmeNotu, Hesap, Randevu, RandevuAdayi, RandevuAyari, RandevuVerisi, RandevuYeri, SabitGorusme, Servis } from '../tipler';
import { al, vt } from './baglanti';
import { OGRENCI, sinifAdi, type OgrenciSatiri } from './ortak';

/** Bu kadar gündür görüşülmeyen ya da bu kadar yeni denemesi olan öğrenci davet için önerilir. */
const SESSIZ_GUN = 14;
const YENI_DENEME = 3;

const DURUM: Record<string, Randevu['durum']> = { planli: 'var', yapildi: 'var', davet: 'davet', iptal: 'iptal', koc_iptal: 'kocIptal', olmadi: 'olmadi', reddedildi: 'reddedildi', dustu: 'dustu' };
interface RandevuSatiri extends Pick<OgrenciSatiri, 'sinif' | 'sube'> {
  id: string;
  ogrenci_id: string;
  ad: string;
  yuz_yuze: boolean;
  baslangic: string;
  tur: Randevu['tur'];
  durum: string;
  kime?: RandevuYeri['kime'];
  veli_id?: string;
  katilan?: Randevu['katilan'];
  yardim?: Randevu['yardim'];
  veli_yanit?: Randevu['veliYanit'];
  onceki?: { baslangic: string; durum: string; kime: RandevuYeri['kime'] | null };
  yeni?: boolean;
  davet_at?: string;
  bildirim_at?: string;
  konu?: string;
  not?: Partial<GorusmeNotu>;
  telefon?: string;
  baglanti?: string;
  yedek_baglanti?: string;
}
interface Satirlar { koc: string | null; bekliyor: boolean; randevular: RandevuSatiri[]; yerler: { id: string; baslangic: string; kime: RandevuYeri['kime'] }[] }

const yeri = (an: string) => ({ tarih: bugunTarihi(new Date(an)), saat: saatYaz(new Date(an)) });
const ani = (an?: string) => (an ? Date.parse(an) : undefined);

const randevuOku = (r: RandevuSatiri): Randevu => ({
  id: r.id,
  ogrenciId: r.ogrenci_id,
  ogrenci: r.ad,
  sinif: sinifAdi(r),
  goruntulu: !r.yuz_yuze,
  ...yeri(r.baslangic),
  tur: r.tur,
  durum: DURUM[r.durum],
  gorusuldu: r.durum === 'yapildi' || undefined,
  kime: r.kime,
  veliId: r.veli_id,
  katilan: r.katilan,
  yardim: r.yardim,
  veliYanit: r.veli_yanit,
  onceki: r.onceki && { ...yeri(r.onceki.baslangic), durum: DURUM[r.onceki.durum], kime: r.onceki.kime ?? undefined },
  yeni: r.yeni || undefined,
  davetAn: ani(r.davet_at),
  bildirim: ani(r.bildirim_at),
  konu: r.konu,
  not: r.not && { karar: r.not.karar ?? '', odev: r.not.odev ?? '', sonraki: r.not.sonraki ?? '' },
  telefon: r.telefon,
  baglanti: r.baglanti ?? undefined,
  yedekBaglanti: r.yedek_baglanti ?? undefined,
});

export async function randevuAyari(): Promise<RandevuAyari> {
  const [{ deger: a }] = await al<{ deger: Record<string, number> }[]>(vt.from('ayar').select('deger').eq('anahtar', 'randevu'));
  return {
    sure: a.sure,
    ara: a.ara,
    onceAc: a.once_ac,
    sonraKapat: a.sonra_kapat,
    enGec: `${String(Math.floor(a.en_gec / 60)).padStart(2, '0')}.${String(a.en_gec % 60).padStart(2, '0')}`,
    davetSaat: a.davet_saat,
    kapaliDakika: a.kapali_dk,
  };
}

/** Bugün, veli özeti ve koç ekranı da buradan okur. Kişiye ne gideceğini veritabanı seçer. */
export async function kisininRandevulari() {
  const [ayar, v] = await Promise.all([randevuAyari(), al<Satirlar>(vt.rpc('randevularim'))]);
  return { ...v, ayar, randevular: v.randevular.map(randevuOku), yerler: v.yerler.map((y): RandevuYeri => ({ id: y.id, ...yeri(y.baslangic), kime: y.kime })) };
}

/** Koçun davet edebileceği öğrenciler. Uzun süredir konuşulmayan ve denemeleri biriken önce yazar. */
async function adaylar(ayar: RandevuAyari, l: Randevu[], tarih: string): Promise<RandevuAdayi[]> {
  const simdi = Date.now();
  const [ogrenciler, denemeler] = await Promise.all([
    al<(OgrenciSatiri & { koc_onayi_at: string | null })[]>(vt.from('ogrenci').select(OGRENCI + ', koc_onayi_at').not('koc_onayi_at', 'is', null)),
    al<{ ogrenci_id: string; tarih: string }[]>(vt.from('deneme').select('ogrenci_id, tarih').is('silindi_at', null).is('itiraz_at', null).gte('tarih', gunEkle(tarih, -90))),
  ]);
  const davetli = new Set(l.filter((r) => r.tur === 'koc' && onunde(ayar, r, simdi)).map((r) => r.ogrenciId));
  const onundeki = new Set(l.filter((r) => r.tur !== 'veli' && onunde(ayar, r, simdi)).map((r) => r.ogrenciId));
  return ogrenciler.filter((o) => !davetli.has(o.id)).map((o): RandevuAdayi => {
    const aday = { id: o.id, ad: o.hesap.ad, sinif: sinifAdi(o) };
    // Zaten görüşecek olan önerilmez, aramada çıkar.
    if (onundeki.has(o.id)) return aday;
    const son = l.filter((r) => r.ogrenciId === o.id && (r.gorusuldu || r.not)).map((r) => r.tarih).sort().at(-1);
    const yeni = denemeler.filter((d) => d.ogrenci_id === o.id && (!son || d.tarih > son)).length;
    if (yeni >= YENI_DENEME) return { ...aday, neden: `Son ${yeni} deneme birlikte incelenmeli`, konu: 'Denemelerin' };
    const gun = son && gunFarki(son, tarih);
    return gun && gun >= SESSIZ_GUN ? { ...aday, neden: `${gun} gündür konuşmadınız` } : aday;
  }).sort((x, y) => Number(!!y.neden) - Number(!!x.neden) || x.ad.localeCompare(y.ad, 'tr'));
}

async function randevulariOku({ rol }: Hesap): Promise<RandevuVerisi> {
  const tarih = bugunTarihi();
  const { koc, ...v } = await kisininRandevulari();
  const ortak = { ...v, tarih, koc: koc ?? '' };
  if (rol === 'veli') {
    const l = await al<OgrenciSatiri[]>(vt.from('ogrenci').select(OGRENCI).order('id'));
    return { ...ortak, cocuklar: l.map((o) => ({ id: o.id, ad: o.hesap.ad, sinif: sinifAdi(o) })) };
  }
  if (rol !== 'koc') return ortak;
  const tatiller = (await al<{ gun: string }[]>(vt.from('tatil').select('gun').gte('gun', tarih).order('gun'))).map((t) => t.gun);
  const sabitler = (await al<(SabitGorusme & Pick<OgrenciSatiri, 'sinif' | 'sube'>)[]>(vt.rpc('sabit_gorusmelerim'))).map(({ sube, ...s }) => ({ ...s, sinif: sinifAdi({ sinif: s.sinif, sube }) }));
  const [oda] = await al<{ baglanti: string; yedek_baglanti: string | null }[]>(vt.from('gorusme_odasi').select('baglanti, yedek_baglanti'));
  return { ...ortak, sabitler, oda: oda && { baglanti: oda.baglanti, yedek: oda.yedek_baglanti ?? undefined }, gunler: isGunleri(tarih, 5, tatiller), dolu: [], tatil: yaklasanTatil(tarih, tatiller), adaylar: await adaylar(v.ayar, v.randevular, tarih) };
}

export const randevu = {
  randevulariOku,
  async randevuYap(hesap, is) {
    if (is.tur === 'oda') {
      await al(vt.from('gorusme_odasi').upsert({ baglanti: is.baglanti, yedek_baglanti: is.yedek ?? null }));
      return randevulariOku(hesap);
    }
    const oldu = await al<boolean>(is.tur === 'sabit' ? vt.rpc('sabit_gorusme_yaz', { p_ogrenci: is.ogrenciId, p_gun: is.gun, p_saat: is.saat, p_siklik: is.siklik })
      : is.tur === 'sabitKaldir' ? vt.rpc('sabit_gorusme_yaz', { p_ogrenci: is.ogrenciId })
      : vt.rpc('randevu_yap', { p_is: is }));
    return { ...(await randevulariOku(hesap)), ...(!oldu && { kapildi: true }) };
  },
} satisfies Partial<Servis>;
