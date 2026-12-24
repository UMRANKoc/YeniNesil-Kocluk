import { gunSiniri } from '../../hafta/mantik';
import { durum, haftaSatirlari, hesapla, oburleri, sinavi, suruyor, videoIsi } from '../../kamp/mantik';
import { izlemesi, dakikasi, videolariEsle, type DersKonusu, type GelenVideo } from '../../kamp/esle';
import { isGunuFarki } from '../../koc/satirlar';
import { bugunTarihi, programHaftasi } from '../../ortak/tarih';
import { KuralHatasi, type GunHali, type Kamp, type KampAyari, type KampOgrencisi, type KampVerisi, type KampVideosu, type KaymaNedeni, type KonuBilgisi, type ProgramGorevi, type Servis, type VideoListesi } from '../tipler';
import { al, kapi, KapiHatasi, vt } from './baglanti';
import { sinifAdi, sinirlariAyir, type OgrenciSatiri, type SinirTablosu } from './ortak';

// Bitiş, tempo ve kayma hesabı ekranla aynıdır (kamp/mantik.ts). Videonun bittiği programdaki işaretten gelir.

interface VideoSatiri {
  id: string;
  konu: string;
  no: number;
  sn: number;
  gomulebilir: boolean;
  cocuk: boolean;
  kalkti: boolean;
  izlenen: number;
  bitti: boolean;
  takildi: string | null;
  test: string | null;
  videosu_programda: boolean;
  testi_programda: boolean;
}
interface KampSatiri {
  id: string; ogrenci_id: string; ad: string; ders: string; tempo: number; hiz: number; basla: string; ilk: string; en_gec: string; bitis: string;
  neden: KaymaNedeni; neden_bitis: string | null; soruldu: string | null; durdu: boolean; yeni: boolean; videolar: VideoSatiri[];
}
interface Gelen {
  ayar: Omit<KampAyari, 'sinavAdi' | 'sinav' | 'tatiller'> & { olculen: number };
  sinavlar: Record<string, string>;
  tatiller: string[];
  sinir: Record<string, SinirTablosu>;
  ogrenciler: (Omit<OgrenciSatiri, 'hesap'> & { ad: string; dershane: boolean; ilk_hafta: string; gunler: GunHali[]; verilen: number; yapilan: number; bitirdi: string[]; eksik: string[] })[];
  kamplar: KampSatiri[];
  kayitli: KampVerisi['kayitli'];
}

/** Geçmişi bu kadar bile olmayan öğrenci, haftalık programdaki gibi başlangıç oranıyla sayılır. Yoksa yeni öğrenciye hiç kamp sığmazdı. */
const EN_AZ_KAYIT = 6;
const BASLANGIC = { verilen: 10, yapilan: 7 };

function videoCevir(g: Gelen, x: VideoSatiri): KampVideosu {
  const izleme = izlemesi(x);
  const bugun = bugunTarihi();
  return {
    id: x.id, konu: x.konu, no: x.no, dk: dakikasi(x.sn),
    ...(izleme && { izleme }),
    ...(x.bitti && { bitti: x.izlenen >= g.ayar.olculen ? 'olctu' : 'isaret' }),
    ...(x.test && { test: true }),
    ...(x.takildi && { takildi: isGunuFarki(bugunTarihi(new Date(x.takildi)), bugun, g.tatiller) }),
    // Video bitti ama testi hiçbir programda beklemiyor: ilk haftada yeniden verilir.
    ...(x.bitti && !x.takildi && !x.test && !x.testi_programda && { testAcildi: true }),
    ...(!x.bitti && x.videosu_programda && { programda: true }),
    ...(!x.bitti && x.kalkti && { acilmiyor: true }),
  };
}

function ogrenciCevir(g: Gelen, o: Gelen['ogrenciler'][number]): KampOgrencisi {
  const sinir = sinirlariAyir(g.sinir[o.sinif === 'mezun' ? 'mezun' : o.sinav]);
  return {
    id: o.id, ad: o.ad, sinif: sinifAdi(o), dershaneli: o.dershane,
    sinir: o.gunler.map((_, i) => gunSiniri(sinir, o.gunler, i)),
    ...(o.verilen < EN_AZ_KAYIT ? BASLANGIC : { verilen: o.verilen, yapilan: o.yapilan }), bitirdi: o.bitirdi,
    ...(o.dershane && { eksik: o.eksik }),
    ilkHafta: o.ilk_hafta,
    sinav: { ad: o.sinav, gun: g.sinavlar[`${o.sinav_yili} ${o.sinav}`] ?? `${o.sinav_yili}-06-15` },
  };
}

export async function kampVerisi(ogrenci?: string): Promise<KampVerisi> {
  const g = await al<Gelen>(vt.rpc('kamplarim', { p_hafta: programHaftasi(bugunTarihi()), p_ogrenci: ogrenci ?? null }));
  const { olculen: _, ...ayar } = g.ayar;
  return {
    alindi: new Date().toISOString(),
    tarih: bugunTarihi(),
    ayar: { ...ayar, sinavAdi: 'LGS', sinav: Object.values(g.sinavlar).sort().find((t) => t >= bugunTarihi()) ?? `${Number(bugunTarihi().slice(0, 4)) + 1}-06-15`, tatiller: g.tatiller },
    ogrenciler: g.ogrenciler.map((o) => ogrenciCevir(g, o)),
    kamplar: g.kamplar.map((k): Kamp => {
      const videolar = k.videolar.map((x) => videoCevir(g, x));
      const testler = k.videolar.flatMap((x) => x.test ?? []);
      return {
        id: k.id, ogrenciId: k.ogrenci_id, ad: k.ad, ders: k.ders, videolar, tempo: k.tempo, hiz: k.hiz, basla: k.basla, ilk: k.ilk, enGec: k.en_gec, neden: k.neden,
        ...(k.neden_bitis && { nedenBitis: k.neden_bitis }),
        ...(k.yeni && { yeni: true }),
        ...(k.durdu && { durdu: true }),
        ...(testler.length === videolar.length && { bitti: testler.sort().at(-1) }),
        ...(k.soruldu && { soruldu: k.soruldu }),
      };
    }),
    kayitli: g.kayitli,
  };
}

const bitisi = (v: KampVerisi, k: Kamp) => durum({ ...v, kamplar: v.kamplar.map((x) => (x.id === k.id ? k : x)) }, k).hesap.bitis;

/** Program gidince velinin gördüğü bitiş tarihleri yenilenir. */
export async function bitisleriYenile(ogrenci: string) {
  const v = await kampVerisi(ogrenci);
  for (const k of v.kamplar.filter(suruyor)) await al(vt.rpc('kamp_yaz', { p_kamp: k.id, p_yeni: { bitis: bitisi(v, k) } }));
}

/** Haftanın kamp videoları ve testleri, öneride en önde. siradaki: konunun kitaptaki sıradaki boş testi. */
export function kampAdaylari(v: KampVerisi, ogrenci: string, hafta: string, konular: Record<string, KonuBilgisi[]>): ProgramGorevi[] {
  // Hafta gönderildiyse kampın sırası sonraki haftadan başlar.
  if (v.ogrenciler.find((o) => o.id === ogrenci)?.ilkHafta !== hafta) return [];
  const verilen = new Map<string, number>();
  return v.kamplar.filter((k) => k.ogrenciId === ogrenci && suruyor(k)).flatMap((k) =>
    haftaSatirlari(durum(v, k).buHafta.filter((p) => p.hafta === hafta && !p.video.acilmiyor)).map(({ gun, video: x, test }): ProgramGorevi => {
      const ortak = { gun, ders: k.ders, konu: x.konu, neden: test ? 'Videonun testi' : 'Takvimde sıradaki konu' };
      const video = `kv-${k.id}-${x.id}`;
      if (!test) return { ...ortak, id: video, is: 'video', no: x.no, dk: videoIsi(v.ayar, x.dk, k.hiz) };
      const bagli = { ...ortak, id: `kt-${k.id}-${x.id}`, once: x.bitti ? undefined : video };
      const b = konular[k.ders]?.find((y) => y.ad === x.konu);
      const yer = `${k.ders}|${x.konu}`;
      const no = (b?.siradakiTest ?? 1) + (verilen.get(yer) ?? 0);
      verilen.set(yer, (verilen.get(yer) ?? 0) + 1);
      // Kitabında boş test kalmadıysa videonun notu gözden geçirilir.
      return b?.kitap && no <= (b.sonTest ?? Infinity) ? { ...bagli, is: 'test', no, soru: b.soru } : { ...bagli, is: 'not' };
    }),
  );
}

async function videolariGetir(nereden: { baglanti: string } | { kayitli: string }): Promise<VideoListesi | null> {
  let kamp: string | null;
  if ('kayitli' in nereden) kamp = nereden.kayitli;
  else
    try {
      ({ kamp } = await kapi<{ kamp: string | null }>('getir', { baglanti: nereden.baglanti }, true, 'videolar'));
    } catch (e) {
      if (e instanceof KapiHatasi && e.neden === 'kurulmadi') throw new KuralHatasi('YouTube bağlantısı daha kurulmadı. Yönetici ayarlardan açar. Bağlantın duruyor.');
      if (e instanceof KapiHatasi) throw new KuralHatasi('Bu bağlantı açılmadı. Video ya da liste bağlantısını yeniden kopyala.');
      throw e;
    }
  if (!kamp) return null;
  const l = await al<{ ad: string; kanal: string; videolar: GelenVideo[]; konular: DersKonusu[] }>(vt.rpc('kamp_listesi', { p_kamp: kamp }));
  return l.videolar.length ? videolariEsle(l, l.konular) : null;
}

const idler = (l: KampVideosu[], f: (x: KampVideosu) => unknown) => l.filter(f).map((x) => x.id);

export const kamp = {
  kampVerisi: () => kampVerisi(),
  videolariGetir: (_hesap, nereden) => videolariGetir(nereden),

  async kampKur(_hesap, yeni) {
    const v = await kampVerisi();
    const o = v.ogrenciler.find((x) => x.id === yeni.ogrenciId);
    if (!o) throw new KuralHatasi('Bu öğrenci sana bağlı değil');
    const h = hesapla(v.ayar, o, yeni.videolar, { basla: o.ilkHafta, tempo: yeni.tempo, hiz: yeni.hiz, oburleri: oburleri(v, o.id) });
    if (!h) throw new KuralHatasi('Haftada kampa boş yer kalmadı.');
    if (h.enGec >= sinavi(v, o).gun) throw new KuralHatasi(`Kamp ${sinavi(v, o).ad} gününe yetişmiyor. Video çıkar ya da tempoyu artır.`);
    const id = await al<string>(vt.rpc('kamp_kur', {
      p_kamp: { ogrenci: o.id, ad: yeni.ad, ders: yeni.ders, tempo: yeni.tempo, hiz: yeni.hiz, basla: o.ilkHafta, ilk: h.bitis, enGec: h.enGec, videolar: yeni.videolar.map(({ id, konu, no }) => ({ id, konu, no })) },
    }));
    return { id, veri: await kampVerisi() };
  },

  async kampSil(_hesap, id) {
    await al(vt.rpc('kamp_sil', { p_kamp: id }));
    return kampVerisi();
  },

  /** Ekran kampın tamamını verir, kayda yalnız değişen yer gider. */
  async kampYaz(_hesap, yeni, mesaj) {
    const v = await kampVerisi();
    const eski = v.kamplar.find((k) => k.id === yeni.id);
    if (!eski) throw new KuralHatasi('Bu kamp artık yok');
    const once = new Map(eski.videolar.map((x) => [x.id, x]));
    const sonra = new Map(yeni.videolar.map((x) => [x.id, x]));
    // Yerine konan video, aynı konunun aynı sırasındadır.
    const yerine = Object.fromEntries(eski.videolar.flatMap((x) => {
      const y = sonra.has(x.id) ? undefined : yeni.videolar.find((z) => !once.has(z.id) && z.konu === x.konu && z.no === x.no);
      return y ? [[x.id, y.id]] : [];
    }));
    const konan = Object.values(yerine);
    await al(vt.rpc('kamp_yaz', {
      p_kamp: yeni.id,
      p_yeni: {
        tempo: yeni.tempo, hiz: yeni.hiz, neden: yeni.neden, nedenBitis: yeni.nedenBitis ?? null, enGec: yeni.enGec, soruldu: yeni.soruldu ?? null, durdu: !!yeni.durdu,
        bitis: bitisi(v, yeni),
        acilan: idler(eski.videolar, (x) => x.takildi !== undefined && sonra.has(x.id) && sonra.get(x.id)!.takildi === undefined),
        takilan: idler(yeni.videolar, (x) => x.takildi !== undefined && once.has(x.id) && once.get(x.id)!.takildi === undefined),
        cikan: idler(eski.videolar, (x) => !sonra.has(x.id) && !(x.id in yerine)),
        giren: idler(yeni.videolar, (x) => !once.has(x.id) && !konan.includes(x.id)),
        yerine,
      },
      p_mesaj: mesaj ?? null,
    }));
    return kampVerisi();
  },
} satisfies Partial<Servis>;

