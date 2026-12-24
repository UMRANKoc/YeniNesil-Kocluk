import { odevUyarisi } from '../../mesaj/mantik';
import { bugunTarihi, gunEkle } from '../../ortak/tarih';
import { bugunkuGorusme } from '../../randevu/mantik';
import { fotoKucult } from '../../mesaj/foto';
import { KuralHatasi, type Mesaj, type MesajEki, type MesajAyari, type MesajIsi, type MesajVerisi, type Servis } from '../tipler';
import { al, dosyaAdresi, dosyaGonder, KapiHatasi, kapi, vt } from './baglanti';
import { sinifAdi, type OgrenciSatiri } from './ortak';
import { kisininRandevulari } from './randevu';
import { kocunIzni } from './yoklama';

interface MesajSatiri { id: string; koc: boolean; an: string; yazi: string; okundu?: string; ilk?: string; geri?: true; sorum?: string; soruldu?: true; kapandi?: true; gorusme?: true; aradi?: true; ekler?: MesajEki[] }
interface YazismaSatiri extends Pick<OgrenciSatiri, 'sinif' | 'sube'> {
  id: string;
  ogrenci_id: string;
  ad: string;
  veli: string | null;
  telefon: string | null;
  mesajlar: MesajSatiri[];
  konus: string | null;
  gorus: string | null;
  gorus_yanit: boolean | null;
  ulasilamadi: string | null;
}
type Kutu = Pick<MesajVerisi, 'alicilar'> & { koc: string | null; duyuru: string | null; yazismalar: YazismaSatiri[] };

const ani = (an?: string | null) => (an ? Date.parse(an) : undefined);
const mesajOku = ({ koc, an, okundu, ...m }: MesajSatiri): Mesaj => ({ ...m, kim: koc ? 'koc' : 'karsi', an: Date.parse(an), okundu: ani(okundu) });

/** Tatiller ve koçun izinli günleri: yanıt ve arama sözü bu günlerde işlemez. */
export async function mesajAyari(): Promise<MesajAyari> {
  const tarih = bugunTarihi();
  const [[a], tatiller, izin] = await Promise.all([
    al<{ deger: Record<'baslangic' | 'bitis' | 'ayni_gun_arama_son' | 'ertesi_gun_arama' | 'duzeltme_dk', number> }[]>(vt.from('ayar').select('deger').eq('anahtar', 'mesaj_saatleri')),
    al<{ gun: string }[]>(vt.from('tatil').select('gun').gte('gun', gunEkle(tarih, -30)).order('gun')),
    kocunIzni(),
  ]);
  const izinli: string[] = [];
  for (let t = izin?.baslangic; t && t <= izin!.bitis; t = gunEkle(t, 1)) izinli.push(t);
  return {
    acilis: a.deger.baslangic,
    kapanis: a.deger.bitis,
    aramaSiniri: a.deger.ayni_gun_arama_son,
    aramaSaati: a.deger.ertesi_gun_arama,
    tatiller: [...tatiller.map((t) => t.gun), ...izinli],
    duzeltDakika: a.deger.duzeltme_dk,
    vazgecSaniye: 10,
    ekMb: 10,
    ekSayisi: 3,
  };
}

export async function mesajlariOku(): Promise<MesajVerisi> {
  const [k, ayar, izin] = await Promise.all([al<Kutu>(vt.rpc('mesajlarim')), mesajAyari(), kocunIzni()]);
  // Koçu daha onaylamamış öğrencinin ne kutusu ne randevusu vardır.
  const r = k.yazismalar.length ? await kisininRandevulari() : null;
  return {
    koc: k.koc ?? '',
    kocIzinli: izin?.sure,
    ayar,
    duyuru: k.duyuru ?? undefined,
    alicilar: k.alicilar ?? undefined,
    yazismalar: k.yazismalar.map((y) => ({
      id: y.id,
      ogrenciId: y.ogrenci_id,
      ogrenci: y.ad,
      sinif: sinifAdi(y),
      veli: y.veli ?? undefined,
      telefon: y.telefon ?? undefined,
      mesajlar: y.mesajlar.map(mesajOku),
      konus: ani(y.konus),
      gorus: ani(y.gorus),
      gorusYanit: y.gorus_yanit || undefined,
      ulasilamadi: ani(y.ulasilamadi),
      gorusme: y.veli || !r ? undefined : bugunkuGorusme(r.ayar, r.randevular, y.ogrenci_id, Date.now())?.saat,
    })),
  };
}

export const mesajIsle = (is: MesajIsi & { sablon?: string }) => al(vt.rpc('mesaj_yap', { p_is: is }));

const EKLENEMEDI: Record<string, string> = { yetki: 'Bugünlük bu kadar dosya eklenebiliyor.', istek: 'Bu dosya açılamadı. Fotoğraf ya da PDF eklenebilir.' };
/** Adres bir saat açılır, yenisi biraz önceden istenir. */
const ADRES_SURESI = 50 * 60_000;
const adresler = new Map<string, { an: number; adres: string }>();

export const mesaj = {
  mesajlariOku,
  async mesajEkiYukle(_hesap, dosya) {
    const pdf = /\.pdf$/i.test(dosya.name) || dosya.type === 'application/pdf';
    const giden = pdf ? dosya : await fotoKucult(dosya);
    if (!giden) throw new KuralHatasi('Bu cihaz bu fotoğrafı açamadı. JPG ya da PNG olarak eklenebilir.');
    try {
      return await dosyaGonder<MesajEki>(giden);
    } catch (e) {
      throw e instanceof KapiHatasi && EKLENEMEDI[e.neden] ? new KuralHatasi(EKLENEMEDI[e.neden]) : e;
    }
  },
  async mesajEkiAc(_hesap, id) {
    const eski = adresler.get(id);
    if (eski && Date.now() - eski.an < ADRES_SURESI) return eski.adres;
    const { adres } = await kapi<{ adres: string | null }>('ac', { ek: id }, true, 'dosya');
    if (!adres) return null;
    adresler.set(id, { an: Date.now(), adres: dosyaAdresi(adres) });
    return dosyaAdresi(adres);
  },
  async mesajYaz({ rol }, is) {
    // Hangi kutuya gittiğini bilmeden de iki kalıptan biri uyar.
    const uyari = rol === 'koc' && is.tur === 'gonder' && (odevUyarisi(is.yazi, false) || odevUyarisi(is.yazi, true));
    await mesajIsle(uyari ? { ...is, sablon: 'odev_uyarisi' } : is);
    return mesajlariOku();
  },
} satisfies Partial<Servis>;
