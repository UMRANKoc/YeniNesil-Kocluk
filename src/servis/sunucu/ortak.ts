import { gunEkle, haftaninGunu } from '../../ortak/tarih';
import type { GunHali, GunSinirlari, OgrenciHaftasi, ProgramGorevi } from '../tipler';
import { al, vt } from './baglanti';

// Program, Haftam ve Bugün ekranlarının ortak okumaları.

export interface OgrenciSatiri { id: string; sinav: 'LGS' | 'YKS'; sinav_yili: number; sinif: string; sube: string | null; hesap: { ad: string } }
export const OGRENCI = 'id, sinav, sinav_yili, sinif, sube, hesap!ogrenci_id_fkey(ad)';
export const sinifAdi = (o: Pick<OgrenciSatiri, 'sinif' | 'sube'>) => (o.sinif === 'mezun' ? 'Mezun' : o.sube ? `${o.sinif}/${o.sube}` : `${o.sinif}. sınıf`);
export const sinavYazisi = (o: OgrenciSatiri) => `${o.sinif === 'mezun' ? 'Mezun' : `${o.sinif}. sınıf`}, ${o.sinav_yili} ${o.sinav}`;

/** Bire bir bağ kimi zaman tek satır, kimi zaman liste gelir. */
export const tek = <T>(x: T | T[] | null | undefined): T | undefined => (Array.isArray(x) ? x[0] : x ?? undefined);

export type SinirTablosu = Record<'ders' | 'okul' | 'hafta_sonu' | 'derssiz_okul' | 'derssiz_hafta_sonu', number>;
export const sinirlariAyir = (s: SinirTablosu): GunSinirlari => ({ dershaneli: { ders: s.ders, okul: s.okul, haftasonu: s.hafta_sonu }, dershanesiz: { ders: s.ders, okul: s.derssiz_okul, haftasonu: s.derssiz_hafta_sonu } });
export async function sinirlar(o: OgrenciSatiri): Promise<GunSinirlari> {
  const [a] = await al<{ deger: Record<string, SinirTablosu> }[]>(vt.from('ayar').select('deger').eq('anahtar', 'gunluk_sinir'));
  return sinirlariAyir(a.deger[o.sinif === 'mezun' ? 'mezun' : o.sinav]);
}

/** Pazartesi 0 → dersler. */
export async function dershaneDersleri(id: string): Promise<Record<number, string[]>> {
  const l = await al<{ gun: number; ders: { ad: string } }[]>(vt.from('dershane_dersi').select('gun, ders(ad)').eq('ogrenci_id', id).order('gun').order('sira'));
  const sonuc: Record<number, string[]> = {};
  for (const x of l) (sonuc[x.gun - 1] ??= []).push(x.ders.ad);
  return sonuc;
}

export interface GorevSatiri {
  id: string;
  gun: string;
  tur: 'test' | 'not' | 'video' | 'konu_ogren' | 'deneme';
  baslik: string;
  kaynak: string | null;
  soru_sayisi: number | null;
  sure_dk: number;
  neden: string;
  anahtar: string | null;
  ek: Partial<ProgramGorevi>;
  sigmadi: boolean;
  onceki_id: string | null;
  devir_sayisi: number;
  ders: { ad: string } | null;
  konu: { ad: string } | null;
  gorev_isareti: IsaretSatiri | IsaretSatiri[] | null;
  video: { youtube_id: string } | null;
}
export interface IsaretSatiri {
  durum: 'yapildi' | 'yarim' | 'yapilmadi' | 'islenmedi' | 'mazeretli';
  neden: string | null;
  yapilan_soru: number | null;
  yanlis: number | null;
  bos: number | null;
  dershanede: boolean;
  anladi: boolean | null;
  takildi: boolean;
  kontrol_at: string | null;
}
export const GOREV = 'id, gun, tur, baslik, kaynak, soru_sayisi, sure_dk, neden, anahtar, ek, sigmadi, onceki_id, devir_sayisi, ders(ad), konu(ad), video:kamp_video(youtube_id), gorev_isareti(durum, neden, yapilan_soru, yanlis, bos, dershanede, anladi, takildi, kontrol_at)';
export const gorevleriOku = (program: string) => al<GorevSatiri[]>(vt.from('gorev').select(GOREV).eq('program_id', program).is('silindi_at', null).order('gun').order('sira'));

/** Sitenin yazdığı görevde ekran bilgisi ek'te durur, veritabanının açtığında satırdan çıkarılır. */
export const programGorevi = (g: GorevSatiri): ProgramGorevi => ({
  ders: g.ders?.ad ?? 'Dershane',
  konu: g.konu?.ad ?? g.baslik,
  is: g.tur === 'konu_ogren' ? 'ogren' : g.tur === 'deneme' ? 'test' : g.tur,
  soru: g.soru_sayisi ?? undefined,
  neden: g.neden,
  kalan: g.onceki_id ? true : undefined,
  ...g.ek,
  id: g.anahtar ?? g.id,
  gun: haftaninGunu(g.gun),
});

interface GunSatiri { gun: string; secim: GunHali | 'tatil'; yazan: 'ogrenci' | 'koc' | 'site' | null; ogrenci_secimi: GunHali }
/** Yanıt adları: ekranda "bilmiyor", veritabanında "belirsiz". */
export const YANIT = { ayni: 'ayni', boyle: 'boyle', bilmiyor: 'belirsiz' } as const;

export interface HaftaSatirlari {
  hafta: OgrenciHaftasi;
  /** Koçun değişikliği karışmadan öğrencinin günleri. */
  kendi: GunHali[];
  program?: { id: string; gonderildi_at: string; ogrenci_acti_at: string | null };
}

export async function haftaOku(id: string, hafta: string, tarih: string, ilkKez: boolean): Promise<HaftaSatirlari> {
  const [gunler, tatiller, yanit, [program]] = await Promise.all([
    al<GunSatiri[]>(vt.rpc('haftanin_gunleri', { p_ogrenci: id, p_hafta: hafta })),
    al<{ gun: string }[]>(vt.from('tatil').select('gun').gte('gun', hafta).lte('gun', gunEkle(hafta, 6))),
    al<{ yanit: string }[]>(vt.from('hafta_yaniti').select('yanit').eq('ogrenci_id', id).eq('hafta_basi', hafta)),
    al<NonNullable<HaftaSatirlari['program']>[]>(vt.from('haftalik_program').select('id, gonderildi_at, ogrenci_acti_at').eq('ogrenci_id', id).eq('hafta_basi', hafta).not('gonderildi_at', 'is', null)),
  ]);
  const gorevler = program && (await gorevleriOku(program.id));
  const yer = gunler.findIndex((g) => g.yazan === 'site' && g.secim === 'dinlenme');
  const suren = tarih >= hafta && tarih <= gunEkle(hafta, 6);
  return {
    kendi: gunler.map((g) => g.ogrenci_secimi),
    program,
    hafta: {
      hafta,
      gunler: gunler.map((g) => (g.secim === 'tatil' ? g.ogrenci_secimi : g.secim)),
      kocunGunleri: gunler.flatMap((g, i) => (g.yazan === 'koc' && g.secim !== g.ogrenci_secimi ? [i] : [])),
      tatiller: tatiller.map((t) => haftaninGunu(t.gun)).sort(),
      ilkGun: suren ? haftaninGunu(tarih) + (ilkKez ? 0 : 1) : 0,
      yanit: (Object.entries(YANIT).find(([, v]) => v === yanit[0]?.yanit)?.[0] as OgrenciHaftasi['yanit']) ?? undefined,
      tasinan: yer >= 0 && yer < 6 && gunler[6].secim !== 'dinlenme' ? { asil: 6, yer } : undefined,
      gorevler: gorevler?.filter((g) => !g.sigmadi).map(programGorevi),
      sigmayan: gorevler?.filter((g) => g.sigmadi).map(programGorevi) ?? [],
      baslayan: gorevler?.filter((g) => tek(g.gorev_isareti)).map((g) => g.anahtar ?? g.id) ?? [],
    },
  };
}

/** Öğrenciye daha hiç program gitmedi. */
export const ilkMi = async (id: string) => !(await al<unknown[]>(vt.from('haftalik_program').select('id').eq('ogrenci_id', id).not('gonderildi_at', 'is', null).limit(1))).length;

export const degisenGunler = (hafta: string, once: GunHali[], sonra: GunHali[]) => sonra.flatMap((x, g) => (x === once[g] ? [] : [{ g, gun: gunEkle(hafta, g), secim: x }]));
