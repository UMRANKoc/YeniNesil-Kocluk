import { isGunuFarki, kampSatirlari, kocSatirlari, mesajSatirlari, type KocKaynagi, type KocOgrencisi } from '../../koc/satirlar';
import { bugunTarihi, saatYaz } from '../../ortak/tarih';
import { kocunGorusmeleri } from '../../randevu/mantik';
import { KuralHatasi, UlasilamadiHatasi, type KocIsareti, type KocSatiri, type KocVerisi, type Servis } from '../tipler';
import { al, vt } from './baglanti';
import { nedenAdi } from './bugun';
import { kampVerisi } from './kamp';
import { mesajlariOku } from './mesaj';
import { sinifAdi, type OgrenciSatiri } from './ortak';
import { kisininRandevulari } from './randevu';
import { gelenYoklamalar, kocunIzni, yoklamaKimligi } from './yoklama';

type Gelen = Omit<KocKaynagi, 'ogrenciler' | 'yerler' | 'tatiller' | 'ayar' | 'isler'> & {
  ayar: KocKaynagi['ayar'] & { en_cok_ogrenci: number };
  ogrenciler: (Omit<KocOgrencisi, 'sinif'> & Pick<OgrenciSatiri, 'sinif' | 'sube'>)[];
  isler: (Omit<KocKaynagi['isler'][number], 'neden'> & { neden: string | null })[];
  toplu: { isaretsiz: number; isaretsiz_an: string | null; sonucsuz: number; sonucsuz_an: string | null; kitap: number };
};

/** Son okunan liste. Karar, satırın ekrandaki hâliyle birlikte yazılır. */
let satirlar = new Map<string, KocSatiri>();

async function kocVerisi(): Promise<KocVerisi> {
  const tarih = bugunTarihi();
  const simdi = Date.now();
  const [k, r, izin, m, tatiller, sorumlu, kamplar] = await Promise.all([
    al<Gelen>(vt.rpc('koc_listem')),
    kisininRandevulari(),
    kocunIzni(),
    // Mesajlar gelmezse liste eksik olduğunu söyleyerek açılır.
    mesajlariOku().catch((e) => {
      if (e instanceof UlasilamadiHatasi) return null;
      throw e;
    }),
    al<{ gun: string }[]>(vt.from('tatil').select('gun').order('gun')),
    al<string | null>(vt.rpc('kurum_sorumlusu')),
    kampVerisi(),
  ]);
  const yoklamalar = await gelenYoklamalar(r.ayar, r.randevular);
  const kapali = m?.ayar.tatiller ?? tatiller.map((t) => t.gun);
  const l = kocSatirlari(
    {
      ...k,
      ogrenciler: k.ogrenciler.map((o) => ({ ...o, sinif: sinifAdi(o) })),
      isler: k.isler.map((x) => ({ ...x, neden: nedenAdi(x.neden) })),
      yerler: r.yerler.filter((y) => y.kime !== 'veli'),
      tatiller: kapali,
    },
    m ? mesajSatirlari(m.ayar, m.yazismalar, simdi) : [],
    m?.yazismalar ?? [],
    tarih,
    simdi,
    kampSatirlari(kamplar),
  );
  satirlar = new Map(l.satirlar.map((s) => [s.id, s]));
  const { toplu: t } = k;
  const toplu = [
    { n: t.isaretsiz, ad: 'işaretsiz ödev', alt: 'Kontrol et' },
    { n: t.sonucsuz, ad: 'testin sonucu eksik', alt: 'Öğrenci henüz girmedi' },
    { n: t.kitap, ad: 'kitap onayı', alt: 'Öğrenci ekledi' },
  ].filter((x) => x.n > 0).map(({ n, ad, alt }) => ({ ad: `${n} ${ad}`, alt }));
  const enEski = [t.isaretsiz_an, t.sonucsuz_an].filter((x) => x !== null).sort()[0];
  return {
    tarih,
    saat: saatYaz(),
    satirlar: l.satirlar,
    gorusmeler: kocunGorusmeleri(r.ayar, r.randevular, tarih, simdi),
    yoklamalar: yoklamalar.map(({ karar: _, an: __, ...y }) => ({ ...y, telefon: y.telefon ?? '' })),
    izin: izin?.sure,
    sorumlu: sorumlu ?? undefined,
    toplu,
    topluEnEski: enEski ? `${Math.max(1, isGunuFarki(enEski, tarih, kapali))} iş günü` : '',
    uzunKalan: l.uzunKalan,
    mesajlarEksik: !m,
    ayar: { enCokOgrenci: k.ayar.en_cok_ogrenci },
    isaretler: {
      ...l.isaretler,
      ...Object.fromEntries(yoklamalar.flatMap((y): [string, KocIsareti][] => [
        ...(y.karar ? [[y.id, { is: y.karar === 'okundu' ? 'okundu' : 'gorusecek' }] as [string, KocIsareti]] : []),
        ...(y.karar === 'gorusuldu' ? [['gorus-' + y.id, { is: 'gorustu' }] as [string, KocIsareti]] : []),
      ])),
      ...Object.fromEntries(r.randevular.flatMap((x) => (x.tarih === tarih && x.not ? [[x.id, { is: 'not' as const, notlar: [x.not.karar, x.not.odev, x.not.sonraki] }]] : []))),
    },
  };
}

const yoklamaKarari = (id: string, p_karar: string) => al(vt.rpc('yoklama_karar_ver', { ...yoklamaKimligi(id), p_karar }));

async function kocIsaretGonder(tarih: string, id: string, isaret: KocIsareti | null) {
  if (isaret?.is === 'not') return void (await al(vt.rpc('randevu_yap', { p_is: { tur: 'not', id, not: { karar: isaret.notlar[0], odev: isaret.notlar[1], sonraki: isaret.notlar[2] } } })));
  // Yoklama satırları: kararı yoklamanın kendi kaydında durur.
  if (id.startsWith('gorus-')) {
    if (isaret === null || isaret.is === 'gorustu') await yoklamaKarari(id.slice(6), isaret ? 'gorusuldu' : 'gorusulecek');
    // "Ulaşamadım" ve "haber verdim" görüşünce kapanır, o güne ait nottur.
    if (isaret?.is === 'gorustu') return;
  } else if (id.includes('|')) {
    if (isaret) await yoklamaKarari(id, isaret.is === 'gorusecek' ? 'gorusulecek' : 'okundu');
    return;
  }
  // Bağlantı kopukken verilen karar uygulama yeniden açılınca gider, liste önce okunur.
  if (!satirlar.has(id) && !id.startsWith('gorus-')) await kocVerisi();
  let veri = satirlar.get(id);
  if (!veri && id.startsWith('gorus-')) {
    const { yoklamalar } = await kocVerisi();
    const y = yoklamalar.find((x) => 'gorus-' + x.id === id);
    if (y) veri = { id: '', ogrenciId: y.ogrenciId, ad: '', sinif: '', grup: 'once', neden: '', gun: 0, is: { tur: 'ara', telefon: '' } };
  }
  if (!veri) {
    if (!isaret) return;
    throw new KuralHatasi('Bu iş artık listede değil');
  }
  await al(vt.rpc('koc_isareti_yaz', { p_gun: tarih, p_satir: id, p_veri: veri, p_isaret: isaret }));
}

export const koc = {
  kocVerisi,
  kocIsaretGonder: (_hesap, tarih, id, isaret) => kocIsaretGonder(tarih, id, isaret),

  async baglantiHazirla(_hesap, kisi, ogrenci) {
    const [t] = await al<{ telefon: string }[]>(vt.from('iletisim').select('telefon').eq('hesap_id', kisi));
    if (!t) throw new KuralHatasi('Numarası kayıtlı değil. Yöneticiye yaz.');
    const [d] = await al<{ jeton: string }[]>(vt.rpc('davet_uret', { p_hesap: kisi }));
    const yazi = ogrenci ? 'Şifre yenileme bağlantın hazır. 72 saat geçerli. Sen istemediysen açma.' : 'Şifre yenileme bağlantınız hazır. 72 saat geçerlidir. Siz istemediyseniz açmayın.';
    return `https://wa.me/${t.telefon.slice(1)}?text=${encodeURIComponent(`${yazi}\n${location.origin}${import.meta.env.BASE_URL}#/davet/${d.jeton}`)}`;
  },
} satisfies Partial<Servis>;
