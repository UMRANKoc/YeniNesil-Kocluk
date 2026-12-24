import { ayniGunler } from '../../hafta/mantik';
import { suruyor } from '../../kamp/mantik';
import { bugunTarihi, gunEkle, haftaninGunu, programHaftasi } from '../../ortak/tarih';
import { dakika, gonderEngeli, gorevMetni, gunlereUydur, kaynakYazisi, nedenYazisi, oneriKur, otomatikGerekce } from '../../program/mantik';
import { oneriAdaylari, type KonuAdi } from '../../program/oneri';
import { KuralHatasi, type GunHali, type KonuBilgisi, type OgrenciHaftasi, type ProgramBilgisi, type ProgramGorevi, type ProgramListesi, type ProgramTaslagi, type Servis } from '../tipler';
import { nedenAdi } from './bugun';
import { al, vt } from './baglanti';
import { baslangicOku } from './hafta';
import { bitisleriYenile, kampAdaylari, kampVerisi } from './kamp';
import { degisenGunler, dershaneDersleri, GOREV, gorevleriOku, haftaOku, ilkMi, OGRENCI, programGorevi, sinavYazisi, sinifAdi, sinirlar, tek, type GorevSatiri, type HaftaSatirlari, type OgrenciSatiri } from './ortak';

const AYAR = { enAzGorev: 4, enAzKayit: 6, baslangicOrani: 0.7, notDakika: 10, ogrenDakika: 25, videoDakika: 25 };
/** Son konular bu kadar geriden okunur. */
const GERI_GUN = 56;

type KonuSatiri = { ad: string; ders: { ad: string } } | null;
const konuAdi = (k: KonuSatiri): KonuAdi[] => (k ? [{ ders: k.ders.ad, konu: k.ad }] : []);
const tekrarsiz = (l: KonuAdi[]) => l.filter((a, i) => l.findIndex((b) => b.ders === a.ders && b.konu === a.konu) === i);

/** Kitaptaki konular önce, kitabı olmayan ana konular sonra. */
async function konulariOku(o: OgrenciSatiri) {
  const [kitapta, hepsi] = await Promise.all([
    al<{ ders: string; konu: string; kitap: string; siradaki: number; soru: number; son: number }[]>(vt.rpc('kitap_konulari', { p_ogrenci: o.id })),
    al<{ ad: string; ders: { ad: string } }[]>(vt.from('konu').select('ad, ders!inner(ad, sinav, sira)').eq('ders.sinav', o.sinav).eq('sinif', o.sinif === 'mezun' ? '12' : o.sinif).is('ust_id', null).not('onay_at', 'is', null).order('sira')),
  ]);
  const konular: Record<string, KonuBilgisi[]> = {};
  for (const k of kitapta) (konular[k.ders] ??= []).push({ ad: k.konu, kitap: k.kitap, siradakiTest: k.siradaki, soru: k.soru, sonTest: k.son });
  for (const k of hepsi) {
    const l = (konular[k.ders.ad] ??= []);
    if (!l.some((x) => x.ad === k.ad)) l.push({ ad: k.ad, kitap: '', siradakiTest: 1, soru: 1, sonTest: 0 });
  }
  return konular;
}

/** Geçen haftadan yarım kalan, daha karar verilmemiş son iş. */
function bekleyenIs(l: GorevSatiri[], tarih: string, simdiki: GorevSatiri[]): ProgramBilgisi['bekleyen'] {
  const g = l.find((x) => {
    // Kampın işini kamp kendisi yeniden önerir.
    if (/^k[vt]-/.test(x.anahtar ?? '')) return false;
    const i = tek(x.gorev_isareti);
    // Bu programa zaten konduysa karar verilmiştir ve taslakta görünür.
    return i?.durum === 'yarim' && !i.kontrol_at && x.gun < tarih && x.gun >= gunEkle(tarih, -10) && x.devir_sayisi < 2 && !l.some((y) => y.onceki_id === x.id && !simdiki.includes(y));
  });
  if (!g) return undefined;
  const i = tek(g.gorev_isareti)!;
  const x = programGorevi(g);
  const kalan = x.soru && i.yapilan_soru ? x.soru - i.yapilan_soru : x.soru;
  const neden = nedenAdi(i.neden);
  return {
    gorev: { ...x, id: 'kalan-' + g.id, gun: 0, soru: kalan || x.soru, aralik: undefined, once: undefined, dersGunu: undefined, kalan: true, elle: true, neden: 'Geçen haftadan' },
    baslik: x.soru ? `${x.konu}, kalan ${kalan} soru` : `${x.konu}, yarım kaldı`,
    aciklama: [i.yapilan_soru && x.soru ? `${x.soru} sorunun ${i.yapilan_soru} tanesi yapıldı.` : 'Bir kısmı yapıldı.', neden && `Neden: ${neden}`].filter(Boolean).join(' '),
    bilgi: [g.kaynak && `${g.kaynak}.`, g.devir_sayisi ? 'Daha önce bir kez devredildi.' : 'Daha önce devredilmedi.'].filter(Boolean).join(' '),
  };
}

function ogrencininSozu(h: OgrenciHaftasi, onceki: OgrenciHaftasi, tarih: string, dersProgrami: boolean, ilkKez: boolean) {
  const sigmayan = onceki.sigmayan;
  return [
    ilkKez ? '' : h.yanit === 'bilmiyor' ? 'Gelecek haftasını henüz bilmiyor, günleri değişebilir.' : !h.yanit && h.hafta > tarih && dersProgrami ? 'Haftasını yanıtlamadı, geçen haftanın günleri kullanıldı.' : '',
    h.gunler.includes('dershane') && !dersProgrami ? 'Dershanenin ders programı girilmedi. O günlere “işlediğin dersin notu” konur.' : '',
    sigmayan.length ? `Geçen haftadan sığmayan ${sigmayan.length} görev: ${sigmayan.map((x) => x.konu).join(', ')}.` : '',
  ].filter(Boolean);
}

interface Okunan { b: ProgramBilgisi; h: HaftaSatirlari; kayitli?: ProgramTaslagi }

async function oku(id: string, hafta = programHaftasi(bugunTarihi())): Promise<Okunan> {
  const tarih = bugunTarihi();
  const [o] = await al<OgrenciSatiri[]>(vt.from('ogrenci').select(OGRENCI).eq('id', id));
  if (!o) throw new KuralHatasi('Bu öğrenci sana bağlı değil');
  const ilkKez = await ilkMi(id);
  const [h, onceki, dersler, sinir, baslangic, konular, gecmis, takvim, [deneme], [taslak], kampta, devir] = await Promise.all([
    haftaOku(id, hafta, tarih, ilkKez),
    haftaOku(id, gunEkle(hafta, -7), tarih, ilkKez),
    dershaneDersleri(id),
    sinirlar(o),
    baslangicOku(id),
    konulariOku(o),
    al<GorevSatiri[]>(vt.from('gorev').select(GOREV + ', haftalik_program!inner(gonderildi_at)').eq('ogrenci_id', id).gte('gun', gunEkle(tarih, -GERI_GUN)).is('silindi_at', null).not('haftalik_program.gonderildi_at', 'is', null).order('gun', { ascending: false })),
    al<{ konu: KonuSatiri }[]>(vt.from('konu_takvimi').select('konu(ad, ders(ad))').eq('ogrenci_id', id).eq('hafta_basi', hafta)),
    // Öğrenci konularını seçtiyse yalnız seçtikleri, daha seçmediyse yanlış çıkanların hepsi.
    al<{ deneme_eksigi: { programa: boolean; konu: KonuSatiri }[] }[]>(vt.from('deneme').select('deneme_eksigi(programa, konu(ad, ders(ad)))').eq('ogrenci_id', id).is('silindi_at', null).is('itiraz_at', null).order('tarih', { ascending: false }).limit(1)),
    al<{ taslak: ProgramTaslagi }[]>(vt.from('program_taslagi').select('taslak').eq('ogrenci_id', id).eq('hafta_basi', hafta)),
    kampVerisi(id),
    // Yönetici koçu ayırırken yazar, dört hafta görünür.
    al<{ govde: string }[]>(vt.from('devir_notu').select('govde').eq('ogrenci_id', id).gte('an', gunEkle(tarih, -28))),
  ]);
  const suren = h.program ? await gorevleriOku(h.program.id) : [];
  const biten = gecmis.filter((g) => g.gun < tarih && !g.sigmadi);
  const yapildi = (g: GorevSatiri) => tek(g.gorev_isareti)?.durum === 'yapildi';
  const [son2, son7] = [14, 7].map((n) => biten.filter((g) => g.gun >= gunEkle(tarih, -n)));
  const takvimKonulari = takvim.flatMap((x) => konuAdi(x.konu));
  const secilen = deneme?.deneme_eksigi.filter((x) => x.programa) ?? [];
  const eksikler = secilen.length ? secilen : (deneme?.deneme_eksigi ?? []);
  const calisilan = tekrarsiz(biten.flatMap((g) => (g.ders && g.konu ? [{ ders: g.ders.ad, konu: g.konu.ad }] : [])));
  const { gunler, tatiller } = h.hafta;
  const suGun = tarih >= hafta && tarih <= gunEkle(hafta, 6) ? haftaninGunu(tarih) : 0;
  for (const k of kampta.kamplar.filter(suruyor))
    for (const x of k.videolar.filter((y) => !y.bitti && !y.programda && !y.acilmiyor)) {
      const konu = konular[k.ders]?.find((y) => y.ad === x.konu);
      if (konu) konu.siradakiVideo = Math.min(konu.siradakiVideo ?? Infinity, x.no);
    }
  // Kampın konusuna o hafta başka öneri konmaz, sıra videodadır.
  const kamptan = kampAdaylari(kampta, id, hafta, konular);
  const kampKonusu = (a: { ders: string; konu: string }) => kamptan.some((x) => x.ders === a.ders && x.konu === a.konu);
  const b: ProgramBilgisi = {
    ogrenci: { id, ad: o.hesap.ad, sinif: `${sinifAdi(o)} · ${Object.keys(dersler).length || h.kendi.includes('dershane') ? 'Dershaneli' : 'Dershaneye gitmiyor'}` },
    hafta,
    ilkGun: suGun,
    durum: ilkKez && !baslangic?.bitti ? 'gunlerYok' : 'hazir',
    tatiller,
    dersler,
    sinir,
    gunler,
    ilkHafta: ilkKez ? { sinif: sinavYazisi(o), sinifYanlis: baslangic?.sinif_dogru === false, bekliyor: !baslangic?.koc_bakti_at } : undefined,
    son2Hafta: { verilen: son2.length, yapilan: son2.filter(yapildi).length },
    son7GunEksiksiz: son7.length > 0 && son7.every(yapildi),
    satirlar: [...devir.map((d) => `Önceki koçundan devir notu: ${d.govde}`), ...ogrencininSozu(h.hafta, onceki.hafta, tarih, Object.keys(dersler).length > 0, ilkKez)],
    haftaninKonusu: (takvimKonulari[0] ?? calisilan[0])?.konu ?? '',
    adaylar: [...kamptan, ...oneriAdaylari({ gunler, dersler, konular, takvim: takvimKonulari, eksikler: eksikler.flatMap((x) => konuAdi(x.konu)), calisilan }).filter((a) => !kampKonusu(a))],
    konular,
    bekleyen: bekleyenIs(gecmis, tarih, gecmis.filter((x) => suren.some((y) => y.id === x.id))),
    baslayan: h.hafta.baslayan,
    gonderim: h.program && { zaman: h.program.gonderildi_at, geriAlinir: !h.program.ogrenci_acti_at && bugunTarihi(new Date(h.program.gonderildi_at)) === tarih && !h.hafta.baslayan.length },
    ayar: AYAR,
  };
  const kayitli = taslak?.taslak;
  const bos: ProgramTaslagi = { gorevler: [], gunler, silinen: [], kararVerildi: true, gerekce: '', gerekceEski: false };
  if (h.program) {
    // Gönderilen programda geçerli olan görev satırlarıdır: öğrenci taşımış olabilir.
    b.taslak = { ...bos, ...kayitli, gunler, gorevler: h.hafta.gorevler!, sigmayan: h.hafta.sigmayan };
  } else if (kayitli) {
    // Öğrenci gününü değiştirdiyse taslaktaki öneri yeniden kurulur.
    const t = { ...kayitli, gunler };
    b.taslak = ayniGunler(kayitli.gunler, gunler) ? t : { ...t, gorevler: oneriKur(b, t) };
  }
  return { b, h, kayitli };
}

const satir = (b: ProgramBilgisi, t: ProgramTaslagi, sigmadi: boolean) => (x: ProgramGorevi) => {
  const { id, gun, ...ek } = x;
  return { anahtar: id, gun, is: x.is, ders: x.ders, konu: x.konu, baslik: gorevMetni(x).gorev.slice(0, 200), kaynak: kaynakYazisi(b, x), soru: x.soru ?? null, sure: dakika(b, x), neden: nedenYazisi(t, x), no: x.no ?? null, sigmadi, ek };
};

/**
 * Koçun kaydı. Yalnız koçun değiştirdiği gün yazılır ki öğrencinin bu arada yaptığı değişiklik eski ekrandan silinmesin.
 */
async function yaz(id: string, hafta: string, taslak: ProgramTaslagi, gonder: boolean) {
  const { b, h, kayitli } = await oku(id, hafta);
  if (gonder && (b.ilkHafta?.bekliyor || b.durum !== 'hazir')) throw new KuralHatasi('Önce ilk haftasının günlerine bak');
  const temel = kayitli?.gunler ?? h.hafta.gunler;
  const degisen = taslak.gunler.map((x, g): GunHali | null => (g >= b.ilkGun && x !== temel[g] && x !== h.hafta.gunler[g] ? x : null));
  const gunler = h.hafta.gunler.map((x, g) => degisen[g] ?? x);
  let t: ProgramTaslagi = { ...taslak, gunler };
  // Öğrenci bu arada gününü değiştirdiyse görevler yeni günlere yerleşir.
  if ((gonder || b.gonderim) && !ayniGunler(gunler, taslak.gunler)) t = gunlereUydur(b, t).taslak;
  const engel = gonder && gonderEngeli(b, t);
  if (engel) throw new KuralHatasi(engel);
  const yazilsin = gonder || !!b.gonderim;
  await al(vt.rpc('program_yaz', {
    p_ogrenci: id,
    p_hafta: hafta,
    // Gönderilmemiş taslakta eski günler kalır, okununca öneri yeni günlere göre kurulur.
    p_taslak: yazilsin ? t : taslak,
    // Öğrencinin kendi gününe dönen değişiklik "Geri al"dır.
    p_gunler: degisenGunler(hafta, h.hafta.gunler, gunler).map(({ g, gun, secim }) => ({ gun, secim: secim === h.kendi[g] ? null : secim })),
    p_gorevler: yazilsin ? [...t.gorevler.map(satir(b, t, false)), ...(t.sigmayan ?? []).map(satir(b, t, true))] : [],
    p_gonder: gonder,
    p_aciklama: t.gerekce || otomatikGerekce(b),
  }));
}

const programOku = async (id: string) => (await oku(id)).b;

export const program = {
  async programListesi(): Promise<ProgramListesi> {
    const hafta = programHaftasi(bugunTarihi());
    const l = await al<(OgrenciSatiri & {
      haftalik_program: { hafta_basi: string; gonderildi_at: string | null }[];
      program_taslagi: { hafta_basi: string }[];
      baslangic_yaniti: { bitti: boolean; koc_bakti_at: string | null } | { bitti: boolean; koc_bakti_at: string | null }[] | null;
      dershane_dersi: { gun: number }[];
    })[]>(vt.from('ogrenci').select(OGRENCI + ', haftalik_program(hafta_basi, gonderildi_at), program_taslagi(hafta_basi), baslangic_yaniti(bitti, koc_bakti_at), dershane_dersi(gun)').not('koc_onayi_at', 'is', null));
    const kisiler = l
      .filter((o) => !o.haftalik_program.some((p) => p.hafta_basi === hafta && p.gonderildi_at))
      .map((o) => {
        const ilk = !o.haftalik_program.some((p) => p.gonderildi_at);
        const y = tek(o.baslangic_yaniti);
        const not = ilk && !y?.koc_bakti_at ? (y?.bitti ? 'Günlerini gönderdi' : 'Günlerini bekliyor') : o.program_taslagi.some((t) => t.hafta_basi === hafta) ? 'Taslağın duruyor' : 'Önerisi hazır';
        return { id: o.id, ad: o.hesap.ad, sinif: sinifAdi(o), not };
      })
      .sort((a, b) => a.ad.localeCompare(b.ad, 'tr'));
    return { hafta, toplam: kisiler.length, kisiler };
  },
  programOku: (_hesap, id) => programOku(id),
  programKaydet: (_hesap, id, hafta, taslak) => yaz(id, hafta, taslak, false),
  async programGonder(_hesap, id, hafta, taslak) {
    await yaz(id, hafta, taslak, true);
    // Program gitti; velinin gördüğü bitiş tarihi yenilenemezse sonraki programda yenilenir.
    await bitisleriYenile(id).catch((e) => console.error(e));
    return programOku(id);
  },
  async programGeriCek(_hesap, id, hafta) {
    const { b, h } = await oku(id, hafta);
    if (b.gonderim?.geriAlinir) await al(vt.rpc('program_geri_al', { p_program: h.program!.id }));
    return programOku(id);
  },
  async ilkHaftaKarari(_hesap, id, karar) {
    if (karar === 'sinifKalsin') await al(vt.rpc('sinif_dogru', { p_ogrenci: id }));
    else if ((await baslangicOku(id))?.sinif_dogru !== false) await al(vt.rpc('baslangic_bakildi', { p_ogrenci: id }));
    return programOku(id);
  },
} satisfies Partial<Servis>;
