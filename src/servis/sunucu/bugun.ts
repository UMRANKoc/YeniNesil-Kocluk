import { NEDEN_ADI } from '../../bugun/mantik';
import { gorevMetni, nedenYazisi } from '../../program/mantik';
import { bugunTarihi, gunEkle, haftaninGunu, saatYaz } from '../../ortak/tarih';
import { bugunkuGorusme, randevuHaberi } from '../../randevu/mantik';
import type { BugunVerisi, Gorev, Isaret, Servis } from '../tipler';
import { al, vt } from './baglanti';
import { baslangicOku, kendim } from './hafta';
import { dershaneDersleri, gorevleriOku, haftaOku, ilkMi, programGorevi, tek, type GorevSatiri, type IsaretSatiri } from './ortak';
import { kisininRandevulari } from './randevu';
import { kocunIzni, yoklamaDurumu } from './yoklama';

/** Pazartesi 08.00'de öğrenciye, 18.00'de velisine açılır. Saatleri veritabanı işletir. */
const OZET = { ogrenci: '08.00', veli: '18.00' };
/** Konusu seçilmeyen deneme bu kadar gün hatırlatılır. */
const DENEME_GUN = 3;

const NEDEN: Record<string, string> = NEDEN_ADI;
export const nedenAdi = (n: string | null) => Object.entries(NEDEN).find(([, v]) => v === n)?.[0];

const isaretOku = (i: IsaretSatiri): Isaret => ({
  // Mazereti koç yazar; öğrencide "yapılmadı" gibi durur ama değiştirilemez.
  durum: i.durum === 'mazeretli' ? 'yapilmadi' : i.durum,
  dershane: i.dershanede || undefined,
  yanlis: i.yanlis ?? undefined,
  bos: i.bos ?? undefined,
  anladi: i.anladi ?? undefined,
  takildi: i.takildi || undefined,
  kac: i.yapilan_soru ?? undefined,
  neden: nedenAdi(i.neden),
});

function bugunGorevi(g: GorevSatiri, gunun: GorevSatiri[], gunler: Parameters<typeof nedenYazisi>[0]['gunler']): Gorev {
  const x = programGorevi(g);
  return {
    id: g.id,
    tur: x.is === 'ogren' ? 'not' : x.is,
    ders: x.ders,
    ...gorevMetni(x),
    kaynak: g.kaynak ?? '',
    sure: g.sure_dk,
    neden: nedenYazisi({ gunler }, x),
    soru: x.soru,
    test: x.is === 'test' && x.no && !x.aralik && !x.kalan ? { konu: x.konu, no: x.no } : undefined,
    // Videonun testi başka gündeyse o gün videoyu beklemez.
    bagli: gunun.find((y) => y.tur === 'video' && y.anahtar && y.anahtar === x.once)?.id,
    devir: x.kalan,
    ...(g.tur === 'video' && g.video && { baglanti: `https://www.youtube.com/watch?v=${g.video.youtube_id}` }),
  };
}

/** Görevlerin üstünde ve altında duran kartlar. */
async function kartlar(id: string, tarih: string): Promise<Pick<BugunVerisi, 'kocIzinli' | 'yoklama' | 'gorusme' | 'randevuHaberi' | 'ozetHazir' | 'deneme' | 'kendiIzni'>> {
  const g = haftaninGunu(tarih);
  const saat = saatYaz();
  const [r, izin, ozet, karne, denemeler, [ben]] = await Promise.all([
    kisininRandevulari(),
    kocunIzni(),
    g === 0 && saat >= OZET.ogrenci && saat < OZET.veli
      ? al<unknown[]>(vt.from('haftalik_program').select('id').eq('ogrenci_id', id).eq('hafta_basi', gunEkle(tarih, -7)).not('gonderildi_at', 'is', null))
      : [],
    al<'istendi' | 'okundu' | 'geldi' | null>(vt.rpc('karne_haberi')),
    al<{ deneme_ders: { yanlis: number; bos: number }[]; deneme_secimi: { secildi_at: string | null } | { secildi_at: string | null }[] | null }[]>(
      vt.from('deneme').select('deneme_ders(yanlis, bos), deneme_secimi(secildi_at)').eq('ogrenci_id', id).is('silindi_at', null).is('itiraz_at', null).gte('girildi_at', new Date(Date.now() - DENEME_GUN * 86_400_000).toISOString()),
    ),
    al<{ veli_onayi_gerekli: boolean }[]>(vt.from('ogrenci').select('veli_onayi_gerekli').eq('id', id)),
  ]);
  const simdi = Date.now();
  return {
    kendiIzni: ben.veli_onayi_gerekli ? undefined : true,
    kocIzinli: izin?.sure,
    yoklama: await yoklamaDurumu(id, r.randevular, izin),
    gorusme: bugunkuGorusme(r.ayar, r.randevular, id, simdi),
    randevuHaberi: randevuHaberi(r.randevular, id, simdi),
    ozetHazir: ozet.length ? OZET.veli : undefined,
    deneme: karne ?? (denemeler.some((d) => !tek(d.deneme_secimi)?.secildi_at && d.deneme_ders.some((x) => x.yanlis + x.bos > 0)) ? 'konular' : undefined),
  };
}

async function bugunuGetir(): Promise<BugunVerisi> {
  const tarih = bugunTarihi();
  const [d] = await al<{ onay_bekliyor: boolean }[]>(vt.rpc('durumum'));
  if (d?.onay_bekliyor) return { tarih, isaretler: {}, durum: 'onayBekliyor' };
  const o = await kendim();
  const ortak = { tarih, isaretler: {}, ...(await kartlar(o.id, tarih)) };
  if (await ilkMi(o.id)) return { ...ortak, durum: 'ilkHafta' };
  const g = haftaninGunu(tarih);
  const h = await haftaOku(o.id, gunEkle(tarih, -g), tarih, false);
  if (!h.program) return { ...ortak, durum: 'programYok' };
  const gunun = (await gorevleriOku(h.program.id)).filter((x) => x.gun === tarih && !x.sigmadi);
  if (!h.program.ogrenci_acti_at) await al(vt.rpc('program_acildi', { p_program: h.program.id }));
  if (!gunun.length) return { ...ortak, durum: 'dinlenme' };
  const [dersler, baslangic, kitaplar] = await Promise.all([
    dershaneDersleri(o.id),
    baslangicOku(o.id),
    al<{ kitap: { ders: { ad: string } } | null }[]>(vt.from('ogrenci_kitap').select('kitap(ders(ad))').eq('ogrenci_id', o.id)),
  ]);
  const { gunler } = h.hafta;
  const kitapli = new Set(kitaplar.map((k) => k.kitap?.ders.ad));
  const ders = gunler[g] === 'calisir' || gunler[g] === 'dinlenme' ? undefined : dersler[g];
  const konu = h.hafta.gorevler?.find((x) => !x.genel)?.konu;
  return {
    ...ortak,
    durum: 'hazir',
    isaretler: Object.fromEntries(gunun.flatMap((x) => { const i = tek(x.gorev_isareti); return i ? [[x.id, isaretOku(i)]] : []; })),
    program: {
      dershane: gunler.includes('dershane'),
      satir: ders ? ['Bugün derste:', ders.join(', ')] : ['Bu hafta:', konu ?? 'tekrar'],
      gorevler: gunun.map((x) => {
        const y = bugunGorevi(x, gunun, gunler);
        // Ders notunda bir kez kitap sorulur.
        return y.tur === 'not' && x.ders && !kitapli.has(y.ders) && !baslangic?.kitap_yok.includes(y.ders) ? { ...y, kitapSor: true } : y;
      }),
    },
  };
}

export const bugun = {
  bugunuGetir,
  async isaretGonder(_hesap, _tarih, gorevId, i) {
    if (!i) return void (await al(vt.from('gorev_isareti').delete().eq('gorev_id', gorevId)));
    const o = await kendim();
    await al(vt.from('gorev_isareti').upsert({
      gorev_id: gorevId,
      ogrenci_id: o.id,
      durum: i.durum,
      neden: i.neden ? NEDEN[i.neden] : null,
      yapilan_soru: i.kac ?? null,
      yanlis: i.yanlis ?? null,
      bos: i.bos ?? null,
      dershanede: !!i.dershane,
      anladi: i.anladi ?? null,
      takildi: !!i.takildi,
    }, { onConflict: 'gorev_id' }));
  },
} satisfies Partial<Servis>;
