import { kayanKamplar } from '../../koc/toplu';
import { bugunTarihi } from '../../ortak/tarih';
import { KuralHatasi, type Servis, type TopluGorevi, type TopluVerisi } from '../tipler';
import { al, vt } from './baglanti';
import { kampVerisi } from './kamp';
import { sinifAdi, type OgrenciSatiri } from './ortak';

interface Gelen {
  eksikler: { id: string; ogrenci_id: string; eksik: TopluGorevi['eksik']; gun: string; ders: string | null; konu: string; tur: string; soru: number | null }[];
  sorulan: Record<string, string>;
  aciklamalar: { ogrenci_id: string; en_gec: string; bekleyen_deneme: boolean }[];
  kitaplar: { ogrenci_id: string; sayi: number }[];
  ogrenciler: ({ id: string; ad: string } & Pick<OgrenciSatiri, 'sinif' | 'sube'>)[];
}

async function topluIsler(): Promise<TopluVerisi> {
  const [v, kamplar, tatiller] = await Promise.all([al<Gelen>(vt.rpc('toplu_islerim')), kampVerisi(), al<{ gun: string }[]>(vt.from('tatil').select('gun'))]);
  const kisi = (id: string) => {
    const o = v.ogrenciler.find((x) => x.id === id)!;
    return { ad: o.ad, sinif: sinifAdi(o) };
  };
  return {
    tarih: bugunTarihi(),
    tatiller: tatiller.map((t) => t.gun),
    ogrenciler: v.ogrenciler.flatMap((o) => {
      const isler = v.eksikler.filter((g) => g.ogrenci_id === o.id).map((g): TopluGorevi => ({ id: g.id, gun: g.gun, ders: g.ders ?? undefined, konu: g.konu, soru: g.tur === 'test' ? g.soru ?? undefined : undefined, eksik: g.eksik }));
      return isler.length ? [{ id: o.id, ...kisi(o.id), soruldu: v.sorulan[o.id] ? bugunTarihi(new Date(v.sorulan[o.id])) : undefined, isler }] : [];
    }),
    aciklamalar: v.aciklamalar.map((a) => ({ ogrenciId: a.ogrenci_id, ...kisi(a.ogrenci_id), enGec: a.en_gec, bekleyenDeneme: a.bekleyen_deneme })),
    kitaplar: v.kitaplar.map((k) => ({ ogrenciId: k.ogrenci_id, ...kisi(k.ogrenci_id), sayi: k.sayi })),
    kamplar: kayanKamplar(kamplar),
  };
}

export const toplu = {
  topluIsler,
  async topluYaz(_hesap, is) {
    if (is.tur === 'aciklama') await al(vt.from('koc_aciklamasi').insert({ id: is.id, ogrenci_id: is.ogrenciId, govde: is.yazi }));
    else if (is.tur === 'aciklamaSil') {
      const silinen = await al<unknown[]>(vt.from('koc_aciklamasi').delete().eq('id', is.id).select('id'));
      if (!silinen.length) throw new KuralHatasi('Açıklama artık yok');
    } else if (is.tur === 'sor') await al(vt.rpc('toplu_yap', { p_is: { tur: 'sor', mesajlar: is.mesajlar.map((m) => ({ id: m.id, ogrenci: m.ogrenciId, yazi: m.yazi })) } }));
    else await al(vt.rpc('toplu_yap', { p_is: is }));
    return topluIsler();
  },
} satisfies Partial<Servis>;
