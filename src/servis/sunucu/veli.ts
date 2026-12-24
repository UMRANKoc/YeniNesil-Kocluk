import { bugunTarihi, gunEkle, haftaninGunu } from '../../ortak/tarih';
import { bugunkuGorusme } from '../../randevu/mantik';
import { acilisAni, veliyeAcik, veliyeGiden } from '../../sinav/mantik';
import { dersDers } from '../../veli/mantik';
import { KuralHatasi, type Hesap, type PlanDersi, type Servis, type Sinav, type VeliBilgisi } from '../tipler';
import { al, vt } from './baglanti';
import { OGRENCI, sinifAdi, type OgrenciSatiri } from './ortak';
import { kisininRandevulari } from './randevu';
import { sablonlariOku, sinavlariOku, type Sablon } from './sinav';
import { kocunIzni } from './yoklama';

/** Özet pazartesi veliye bu saatte açılır; saati veritabanı uygular. */
const OZET_SAATI = '18.00';
/** Koç en geç bu kadar günde bir açıklama yazar. */
const ACIKLAMA_ARASI = 28;

interface OzetSatiri {
  gonderildi: string;
  aciklama: string | null;
  acilis: string;
  acildi: boolean;
  planlanan: number;
  yapilan: number;
  sonucu_girilmedi: number;
  yarim: number;
  yarim_devredilen: number;
  devredilen: number;
  cikarilan: number;
  mazeretli: number;
  islenmeyen: number;
  bekleyen: number;
}
interface PlanSatiri { ders: string; konu: string | null; tur: 'test' | 'not' | 'video' | 'konu_ogren' | 'deneme'; soru_sayisi: number | null }

const sonlari = (o: OzetSatiri) => ({
  yapildi: o.yapilan,
  sonucsuz: o.sonucu_girilmedi,
  yarim: o.yarim - o.yarim_devredilen,
  yarimDevir: o.yarim_devredilen,
  devir: o.devredilen,
  cikarildi: o.cikarilan,
  karar: o.bekleyen,
  // Dershanede konu işlenmediyse bu da öğrenciden kaynaklanmaz.
  mazeret: o.mazeretli + o.islenmeyen,
});

async function veliOku(hesap: Hesap, cocuk?: string): Promise<VeliBilgisi> {
  const tarih = bugunTarihi();
  const buHafta = gunEkle(tarih, -haftaninGunu(tarih));
  const onizleme = hesap.rol === 'ogrenci';
  // Veliye çocukları, öğrenciye kendisi gelir.
  const cocuklar = await al<(OgrenciSatiri & { koc_id: string; koc: { ad: string; soyad: string | null } | null })[]>(vt.from('ogrenci').select(OGRENCI + ', koc_id, koc:hesap!ogrenci_koc_id_fkey(ad, soyad)').order('id'));
  const o = cocuklar.find((x) => x.id === cocuk) ?? cocuklar[0];
  if (!o) throw new KuralHatasi('Hesabına bağlı öğrenci yok');
  const ozetAl = async (h: string) => (await al<OzetSatiri[]>(vt.rpc('veli_haftalik_ozet', { p_ogrenci: o.id, p_hafta: h })))[0] as OzetSatiri | undefined;
  const planAl = async (h: string): Promise<PlanDersi[]> =>
    dersDers((await al<PlanSatiri[]>(vt.rpc('veli_haftalik_plan', { p_ogrenci: o.id, p_hafta: h }))).map((x) => ({ ders: x.ders, konu: x.konu, is: x.tur === 'konu_ogren' ? 'ogren' : x.tur, soru: x.soru_sayisi })));
  const gelecek = gunEkle(buHafta, 7);
  // Koç araya program göndermediği hafta girebilir, son açılan özet biraz geride kalır.
  const gecen = [1, 2, 3, 4, 5].map((n) => gunEkle(buHafta, -7 * n));
  const [suren, sonraki, gecmis, [aciklama], r, sablonlar, izin, kamplar] = await Promise.all([
    ozetAl(buHafta),
    ozetAl(gelecek),
    Promise.all(gecen.map(ozetAl)),
    al<{ govde: string; yazildi_at: string }[]>(vt.from('koc_aciklamasi').select('govde, yazildi_at').eq('ogrenci_id', o.id).order('yazildi_at', { ascending: false }).limit(1)),
    kisininRandevulari(),
    sablonlariOku(o.id),
    kocunIzni(o.koc_id),
    al<{ ad: string; bitis: string; ilk: string; neden: string }[]>(vt.rpc('veli_kamplari', { p_ogrenci: o.id })),
  ]);
  const [s, ayt] = sablonlar;
  const [plan, gelecekPlan, sinavlar, aytler] = await Promise.all([suren && planAl(buHafta), sonraki && planAl(gelecek), sinavlariOku(o.id, s, !onizleme), ayt ? sinavlariOku(o.id, ayt, !onizleme) : []]);

  const i = gecmis.findIndex((x) => x?.acildi);
  const son = gecmis[i];
  const ozetGunu = gunEkle(gecen[Math.max(i, 0)], 7);
  const yazildi = aciklama && bugunTarihi(new Date(aciklama.yazildi_at));
  const ilkHafta = gecen.filter((_, n) => gecmis[n]).at(-1) ?? buHafta;
  const gecikme = suren && gecmis.some(Boolean) ? Math.round((Date.parse(suren.gonderildi) - Date.parse(buHafta)) / 86_400_000) : 0;

  const an = Date.now();
  // Veliye gelen satırlar zaten açılmıştır; telefonun saati geri olsa da görünür.
  const gorunen = (l: Sinav[]) => (onizleme ? l : l.map((x) => ({ ...x, paylasildi: true })));
  const [ilkler, sonlar] = [gorunen(sinavlar), gorunen(aytler)];
  const hepsi = [...ilkler, ...sonlar].sort((x, y) => x.tarih.localeCompare(y.tarih) || x.kayit.localeCompare(y.kayit));
  const bilgi = (b: Sablon, l: Sinav[]) => ({ dersler: b.dersler.map(({ ad, soru, bolum }) => ({ ad, soru, bolum })), goturme: b.goturme, esik: b.esik, sinavlar: veliyeGiden(b, l, an) });
  const acik = hepsi.filter((x) => !x.silindi && !x.itiraz && veliyeAcik(s, x, an));
  const bekleyen = onizleme ? hepsi.filter((x) => !x.silindi && !x.itiraz && !x.gelen && !veliyeAcik(s, x, an)).at(-1) : undefined;
  const konulu = acik.at(-1);
  return {
    tarih,
    alindi: new Date().toISOString(),
    cocuk: { id: o.id, ad: o.hesap.ad, sinif: sinifAdi(o) },
    koc: [o.koc?.ad, o.koc?.soyad].filter(Boolean).join(' '),
    cocuklar: cocuklar.map((x) => ({ id: x.id, ad: x.hesap.ad })),
    kocIzinli: izin?.sure,
    gorusmeler: cocuklar.flatMap((c) => {
      const g = bugunkuGorusme(r.ayar, r.randevular, c.id, an);
      return g ? [{ cocuk: c.id, ad: c.hesap.ad, saat: g.saat }] : [];
    }),
    ozetSaati: OZET_SAATI,
    biten: son && {
      hafta: gecen[i],
      sonlar: sonlari(son),
      oncekiPlan: gecmis[i + 1]?.planlanan,
      // Öğrenci 08.00'de, velisi 18.00'de görür.
      acilmadi: (onizleme && an < Date.parse(`${ozetGunu}T${OZET_SAATI.replace('.', ':')}:00+03:00`)) || undefined,
    },
    suren: { hafta: buHafta, neden: suren?.aciklama ?? undefined, plan, gecGun: gecikme > 0 ? gecikme : undefined },
    gelecek: { hafta: gelecek, plan: gelecekPlan },
    kamplar: kamplar.map((k) => ({ ad: k.ad, bitis: k.bitis, ...(k.bitis > k.ilk && { ilk: k.ilk, neden: k.neden }) })),
    aciklama: aciklama && { tarih: yazildi!, metin: yazildi! >= (son ? ozetGunu : buHafta) ? aciklama.govde : undefined },
    aciklamaEnGec: gunEkle(yazildi ?? ilkHafta, ACIKLAMA_ARASI),
    sinav: bilgi(s, ilkler),
    ayt: ayt?.alan && bilgi(ayt, sonlar),
    konular: konulu?.secili?.length ? { tarih: konulu.tarih, adlar: konulu.secili } : undefined,
    bekleyen: bekleyen && { sinav: veliyeGiden(s, [{ ...bekleyen, paylasildi: true }], an)[0], tur: s.tur && (sonlar.includes(bekleyen) ? 'AYT' : 'TYT'), acilis: new Date(acilisAni(s, bekleyen)).toISOString() },
  };
}

export const veli = {
  veliOku,
  async denemePaylas(hesap, sinavId) {
    await al(vt.rpc('deneme_paylas', { p_deneme: sinavId }));
    return veliOku(hesap);
  },
} satisfies Partial<Servis>;
