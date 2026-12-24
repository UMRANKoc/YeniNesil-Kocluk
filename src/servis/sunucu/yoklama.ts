import { bugunkuGorusme } from '../../randevu/mantik';
import { bugunTarihi, gunEkle, haftaninGunu, saatYaz } from '../../ortak/tarih';
import { kartAcik, okumaSirasi, SORULAR, tercihGunu } from '../../yoklama/mantik';
import type { BugunVerisi, KocIzni, Randevu, RandevuAyari, Servis } from '../tipler';
import { al, vt } from './baglanti';
import { ekranBasinda } from './ekranKilidi';
import { dershaneDersleri, OGRENCI, sinifAdi, type OgrenciSatiri } from './ortak';

interface IzinSatiri { sure: KocIzni; baslangic: string; bitis: string }
/** Koçun süren izni. Koçu birden çok olan velide hangi koçun sorulduğu verilir. */
export async function kocunIzni(koc?: string): Promise<IzinSatiri | undefined> {
  const tarih = bugunTarihi();
  let s = vt.from('koc_izni').select('sure, baslangic, bitis').lte('baslangic', tarih).gte('bitis', tarih);
  if (koc) s = s.eq('koc_id', koc);
  return (await al<IzinSatiri[]>(s))[0];
}

const yanitim = async () => (await al<{ yanit: (number | null)[]; okundu: boolean }[]>(vt.rpc('yoklamam')))[0] as { yanit: (number | null)[]; okundu: boolean } | undefined;

/** Kart, koçun okuyabileceği günlerde ve yalnız velinin ayrı izni varsa çıkar. */
export async function yoklamaDurumu(id: string, randevular: Randevu[], izin?: IzinSatiri): Promise<BugunVerisi['yoklama']> {
  const tarih = bugunTarihi();
  const hafta = gunEkle(tarih, -haftaninGunu(tarih));
  const [riza, tatiller, dersler, k] = await Promise.all([
    al<unknown[]>(vt.from('riza').select('id').eq('ogrenci_id', id).eq('tur', 'yoklama').is('geri_alindi_at', null)),
    al<{ gun: string }[]>(vt.from('tatil').select('gun').gte('gun', hafta).lte('gun', gunEkle(hafta, 6))),
    dershaneDersleri(id),
    yanitim(),
  ]);
  if (!riza.length) return undefined;
  const izinliGunler = izin ? [0, 1, 2, 3, 4, 5, 6].map((g) => gunEkle(hafta, g)).filter((t) => t >= izin.baslangic && t <= izin.bitis) : [];
  const gunler = Object.keys(dersler).map(Number);
  const sabit = randevular.find((r) => r.tur === 'sabit' && r.durum === 'var' && r.tarih >= hafta && r.tarih <= gunEkle(hafta, 6));
  const saat = Number(saatYaz().replace('.', '')) / 100;
  const kapanis = kartAcik(tarih, saat, tercihGunu(gunler.length ? gunler : null, sabit && haftaninGunu(sabit.tarih)), [...tatiller.map((t) => t.gun), ...izinliGunler]);
  if (!kapanis && !(k && izin)) return undefined;
  return { durum: !k ? 'acik' : k.okundu ? 'okundu' : 'gonderildi', kapanis: kapanis ?? tarih };
}

interface BekleyenSatiri { id: string; ogrenci_id: string; gonderildi_at: string; degisti: boolean; karar: 'okundu' | 'gorusulecek' | 'gorusuldu' | null }
/** Öğrenci yanıtını değiştirince kimlik de değişir: eski yanıta verilen karar yenisine geçmez. */
const kimligi = (y: { id: string; gonderildi_at: string }) => `${y.id}|${y.gonderildi_at}`;
export const yoklamaKimligi = (id: string) => {
  const [p_yoklama, p_gonderildi] = id.split('|');
  return { p_yoklama, p_gonderildi };
};
const bekleyenler = () => al<BekleyenSatiri[]>(vt.rpc('yoklama_bekleyen'));

/** Koçun okuyacağı yoklamalar, okuma sırasıyla. Yanıtlar burada gelmez. */
export async function gelenYoklamalar(ayar: RandevuAyari, randevular: Randevu[]) {
  const tarih = bugunTarihi();
  const [l, ogrenciler, telefonlar] = await Promise.all([
    bekleyenler(),
    al<OgrenciSatiri[]>(vt.from('ogrenci').select(OGRENCI)),
    al<{ hesap_id: string; telefon: string }[]>(vt.from('iletisim').select('hesap_id, telefon')),
  ]);
  return okumaSirasi(l.flatMap((y) => {
    const o = ogrenciler.find((x) => x.id === y.ogrenci_id);
    if (!o) return [];
    const an = new Date(y.gonderildi_at);
    const gun = bugunTarihi(an);
    const gelis = `${y.degisti ? 'değiştirildi, ' : ''}${gun === tarih ? 'bugün' : gun === gunEkle(tarih, -1) ? 'dün' : ['pazartesi', 'salı', 'çarşamba', 'perşembe', 'cuma', 'cumartesi', 'pazar'][haftaninGunu(gun)]} ${saatYaz(an)}`;
    return [{ id: kimligi(y), karar: y.karar, ogrenciId: o.id, ad: o.hesap.ad, sinif: sinifAdi(o), telefon: telefonlar.find((t) => t.hesap_id === o.id)?.telefon, gelis, an: an.getTime(), gorusme: bugunkuGorusme(ayar, randevular, o.id, Date.now())?.saat }];
  }));
}

export const yoklama = {
  yenidenDogrula: (hesap) => ekranBasinda(hesap.kullaniciAdi),

  async yoklamaOku() {
    const l = await bekleyenler();
    if (!l.length) return [];
    const y = await al<{ id: string; gonderildi_at: string; yanit: (number | null)[]; onceki: (number | null)[] }[]>(vt.rpc('yoklama_oku', { p_yoklamalar: l.map((x) => x.id) }));
    return y.map((x) => ({ id: kimligi(x), yanitlar: SORULAR.map(({ ad }, i) => ({ ad, once: x.onceki[i], simdi: x.yanit[i] })) }));
  },

  yoklamaYanitim: async () => (await yanitim())?.yanit ?? null,

  yoklamaGonder: (_hesap, [p_uyku, p_stres, p_odak, p_motivasyon]) => al<boolean>(vt.rpc('yoklama_yaz', { p_uyku: p_uyku ?? null, p_stres: p_stres ?? null, p_odak: p_odak ?? null, p_motivasyon: p_motivasyon ?? null })),

  async izinYaz(_hesap, izin) {
    await al(vt.rpc('izin_yaz', { p_sure: izin }));
  },
} satisfies Partial<Servis>;
