import { kalici } from '../../ortak/depo';
import { jetonBekle, silineniAl, type Jeton } from '../../ortak/jeton';
import type { GirisSonucu, Hesap, KodSonucu, Servis, VeliHesapSonucu } from '../tipler';
import { al, kapi, oturumuBitir, sunucudanCik, vt } from './baglanti';
import { kendim } from './hafta';

type Gelen = Hesap & { jeton: Jeton };
/** Jeton oturum kaydına karışmaz, ayrı saklanır. */
function hesapAl({ jeton, ...hesap }: Gelen): Hesap {
  jetonBekle(jeton);
  return hesap;
}
const sonucAl = <T extends GirisSonucu | KodSonucu>(s: T): T => (s.tur === 'tamam' ? { ...s, hesap: hesapAl(s.hesap as Gelen) } : s);

interface Durum { kisitli: boolean; sayi: string | null; yenileme_istendi_at: string | null; yedek_kod_var: boolean; bildirdi: boolean; acildi_at: string | null }

/** "Kısıt kalktı" haberi bu cihazda bir kez görünür. */
const GORULDU = 'acildi-goruldu';

async function veliHesabi(): Promise<VeliHesapSonucu> {
  const [d] = await al<Durum[]>(vt.rpc('hesap_durumum'));
  // Hesap artık kendini göremiyorsa şifre değişmiş ya da hesap kapanmıştır.
  if (!d) return oturumuBitir();
  const kim = await al<{ ad: string }[]>(vt.from('hesap').select('ad').eq('rol', 'veli'));
  return {
    tur: 'tamam',
    hesap: {
      hitap: kim[0]?.ad ?? '',
      kisitli: d.kisitli || undefined,
      sayi: d.sayi ?? undefined,
      bildirdi: d.bildirdi || undefined,
      istek: d.yenileme_istendi_at ?? undefined,
      yedek: d.yedek_kod_var || undefined,
      acildi: (d.acildi_at !== null && d.acildi_at !== kalici.oku(GORULDU)) || undefined,
    },
  };
}

export const giris = {
  girisYap: async (ad, sifre) => sonucAl(await kapi<GirisSonucu>('giris', { ad, sifre })),
  kodDogrula: async (islem, kod) => sonucAl(await kapi<KodSonucu>('kod', { islem, kod })),
  yeniBaglantiIste: (ad) => kapi('istek', { ad }),
  yedekKodGir: (ad, kod) => kapi('yedekKod', { ad, kod }),
  sifreYenile: async (kimden, sifre) =>
    hesapAl('islem' in kimden ? await kapi<Gelen>('sifreBelirle', { davet: kimden.islem, sifre }) : await kapi<Gelen>('cihazdanYenile', { sifre }, true)),
  sifreBildir: (kimden) => kapi('bildir', kimden),
  veliHesabi,
  async veliHesapYaz(_hesap, is) {
    if (is === 'aramaIste') await al(vt.rpc('beni_ara'));
    else if (is === 'istemedim') await al(vt.rpc('yenilemeyi_istemedim'));
    else {
      const [d] = await al<Durum[]>(vt.rpc('hesap_durumum'));
      kalici.yaz(GORULDU, d?.acildi_at);
    }
    return veliHesabi();
  },
  veliIzinleri: () => al(vt.rpc('izinlerim')),
  veliIzniYaz: (_hesap, p_ogrenci, tur, p_ver) => al(vt.rpc('izin_degistir', { p_ogrenci, p_tur: tur === 'hesap' ? 'hesap_acma' : 'yoklama', p_ver })),
  kendiIzinleri: () => al(vt.rpc('kendi_izinlerim')),
  async kendiIzniYaz(_hesap, is) {
    if (is.tur === 'veli') await al(vt.rpc('veliye_izin', { p_veli: is.veli, p_ver: is.ver }));
    else await al(vt.rpc('izin_degistir', { p_ogrenci: (await kendim()).id, p_tur: 'yoklama', p_ver: is.ver }));
    return al(vt.rpc('kendi_izinlerim'));
  },
  yedekKodAl: (_hesap, sifre) => kapi('yedekKodAl', { sifre }, true),
  async cikisYap() {
    const j = silineniAl();
    if (j) await sunucudanCik(j);
  },
  metinOku: (tur) => kapi('metinOku', { tur }),
  veriTaleplerim: () => al(vt.rpc('veri_taleplerim')),
  veriIste: (_hesap, p_ogrenci, p_tur) => al(vt.rpc('veri_iste', { p_ogrenci, p_tur })),
  davetOku: (davet) => kapi('davetOku', { davet }),
  davetDogrula: (davet, yazilan) => kapi('davetDogrula', { davet, yazilan }),
  davetKapat: (davet) => kapi('davetKapat', { davet }),
  veliOnayla: (davet, yoklama) => kapi('veliOnayla', { davet, yoklama }),
  async sifreBelirle(davet, sifre) {
    const h = await kapi<Gelen | null>('sifreBelirle', { davet, sifre });
    return h && hesapAl(h);
  },
} satisfies Partial<Servis>;
