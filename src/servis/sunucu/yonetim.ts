import { jetonDegistir, type Jeton } from '../../ortak/jeton';
import { acikPaketler, AYAR, bul, formEksigi, iletisim, isGunuEkle, kodGerekir, yonet } from '../../yonetim/mantik';
import type { OgretmenSayfasi, Paket, YonetimIsi, YonetimSonucu, YonetimVerisi, YonetimYaniti } from '../../yonetim/tipler';
import { KuralHatasi, type Bekleme, type Servis } from '../tipler';
import { al, kapi, KapiHatasi, vt } from './baglanti';

/** Giriş hesabı açan, silen ya da ikinci adımı sıfırlayan işler işlevden geçer. */
const ISLEVDE: YonetimIsi['tur'][] = ['hesapAc', 'girisYenile', 'veriSil'];
/** Yıldan bağımsız resmî tatiller. Dinî bayramlar "tatil" tablosundan gelir. */
const SABIT_TATIL = ['01-01', '04-23', '05-01', '05-19', '07-15', '08-30', '10-29'];

type Yanit = Partial<YonetimSonucu> & { hal: 'tamam' | 'red' | 'kod'; neden?: string; her?: boolean; yeniBaglanti?: boolean };
type Bekle = { tur: 'bekle'; bekleme: Bekleme };

async function oku(): Promise<YonetimVerisi> {
  const [v, talepler] = await Promise.all([al<YonetimVerisi>(vt.rpc('yonetim_oku')), al<YonetimVerisi['talepler']>(vt.rpc('veri_talepleri'))]);
  return { ...v, talepler, tatiller: [...SABIT_TATIL, ...v.tatiller] };
}

const ARAMA: Partial<Record<NonNullable<YonetimSonucu['arama']>, string>> = { dogrulandi: 'Doğrulandı.', korundu: 'Hesap korumada.' };

/** Ekranda söylenecek söz ve geri alınabilirlik sitenin kuralından, bağlantı ve kodlar sunucudan gelir. */
function sozu(v: YonetimVerisi, is: YonetimIsi, y: Yanit): YonetimSonucu {
  const { link, veliLink, veliKod, kod, arama, kul, id } = y;
  const gelen = { link, veliLink, veliKod, kod, arama, kul, id };
  if (is.tur === 'geriAl') return { ...gelen, mesaj: 'Geri alındı.' };
  if (is.tur === 'veliArama')
    return {
      ...gelen,
      mesaj: arama === 'kapandi' ? (is.ne === 'kendisi' ? 'Bildirim kapandı. Veli “Beni arayın”a basınca yeniden doğrularsın.' : 'Satır listenden kalktı.')
        : arama === 'duruyor' ? (is.ne === 'ulasilamadi' ? 'Satır listede kalır, ertesi iş günü yeniden ara.' : 'Bu arama artık beklemiyor.')
        : ARAMA[arama!] ?? '',
    };
  const { mesaj, geriAlinir } = yonet(v, is, { saat: '', rastgele: () => '', kod: () => '' }).sonuc;
  return { ...gelen, geriAlinir, mesaj: y.yeniBaglanti ? `${bul(v, 'id' in is ? is.id : '')?.ad}: hesabı açıldı. Girmesi için yeni bağlantı gönder.` : mesaj };
}

export const yonetim = {
  yonetimVerisi: oku,

  async yonetimIsi(_, is, kod): Promise<YonetimYaniti> {
    try {
      const v = await oku();
      if (kod !== undefined) {
        const s = await kapi<{ tur: 'tamam'; jeton: Jeton } | { tur: 'uymadi' } | Bekle>('kodTazele', { kod }, true);
        if (s.tur === 'uymadi') return { hal: 'kod', her: kodGerekir(v, is) === 'her', uymadi: true };
        if (s.tur === 'bekle') return { hal: 'red', neden: `Kod çok kez uymadı. ${s.bekleme.dakika} dakika sonra yeniden dene.` };
        jetonDegistir(s.jeton);
      }
      // Eksik iş sunucuya gitmez, kod da sorulmaz.
      if (is.tur !== 'geriAl' && is.tur !== 'veliArama') yonet(v, is, { saat: '', rastgele: () => '', kod: () => '' });
      if (is.tur === 'talepBitir') {
        await al(vt.rpc('veri_talebi_bitir', { p_id: is.id }));
        return { hal: 'tamam', sonuc: sozu(v, is, { hal: 'tamam' }), veri: await oku() };
      }
      const y = ISLEVDE.includes(is.tur) ? await kapi<Yanit>('yonetimIsi', { yapilacak: is }, true) : await al<Yanit>(vt.rpc('yonetim_yap', { p_is: is }));
      if (y.hal === 'red') return { hal: 'red', neden: y.neden! };
      if (y.hal === 'kod') return { hal: 'kod', her: !!y.her };
      return { hal: 'tamam', sonuc: sozu(v, is, y), veri: await oku() };
    } catch (e) {
      if (e instanceof KuralHatasi) return { hal: 'red', neden: e.message };
      throw e;
    }
  },

  async paketleriGor(link) {
    const v = await kapi<{ paketler: Paket[]; tarih: string; tatiller: string[] }>('paketleriGor', { link });
    return { paketler: acikPaketler(v.paketler, link), donusGunu: isGunuEkle(v.tarih, AYAR.donusIsGunu, [...SABIT_TATIL, ...v.tatiller]) };
  },

  async bilgiIste(f) {
    if (formEksigi(f)) throw new KuralHatasi(formEksigi(f));
    const s = await kapi<{ tur: 'tamam'; kod: string } | Bekle>('bilgiIste', { form: { ad: f.ad, kim: f.kim, sinif: f.sinif, tanitim: f.tanitim, ...iletisim(f.iletisim) } });
    if (s.tur === 'bekle') throw new KuralHatasi(`Buradan çok istek geldi. ${s.bekleme.dakika} dakika sonra yeniden deneyin.`);
    return s.kod;
  },
  bilgiSil: async (kod) => void (await kapi('bilgiSil', { kod })),

  onaySayfasi: (link) => kapi<OgretmenSayfasi | null>('onaySayfasi', { link }).catch((e) => {
    if (e instanceof KapiHatasi) return null;
    throw e;
  }),
  onayGonder: (link, yanit) => kapi<boolean>('onayGonder', { link, yanit }),
} satisfies Partial<Servis>;
