import { kalici } from '../ortak/depo';
import { adUyar, kullaniciAdiDuzelt } from '../ortak/metin';
import { bosYanit, dinlenmeGunu, haftaSayilari, kocIsleri, secilenKitaplar } from '../baslangic/mantik';
import { baglantiTuru, durum as kampDurumu, haftaSatirlari, hesapla, oburleri, suruyor } from '../kamp/mantik';
import { kocUygula, siradaki, uygula } from '../kitap/mantik';
import { gonderEngeli, yeniTaslak } from '../program/mantik';
import { bugunTarihi, gunEkle, haftaninGunu, programHaftasi, saatYaz } from '../ortak/tarih';
import { elifOnayi, GORUSMELER, satirlar, TOPLU, YOKLAMA_YANITLARI, YOKLAMALAR } from './denemeKoc';
import { PROFILLER } from './denemeBaslangic';
import { gununGorevleri, PROGRAM_KISILERI, PROGRAMLAR, programAnahtari, programTemeli } from './denemeProgram';
import { veliKur, type VeliHali } from './denemeVeli';
import { KAMP_AYARI, KAMP_OGRENCILERI, LISTELER, ornekKamplar } from './denemeKamp';
import { KITAP_AYARI, KITAP_KONULARI, ORNEK_RAF, ornekExcel, ornekOgrenciler } from './denemeKitap';
import { DAVETLER, HESAPLAR } from './denemeVerisi';
import { UlasilamadiHatasi, type BaslangicBilgisi, type BaslangicKarari, type BaslangicYaniti, type Bekleme, type BugunVerisi, type Gorev, type Hesap, type Isaret, type Isaretler, type Kamp, type KampVerisi, type KitaplarBilgisi, type KitapTesti, type KocIsareti, type KocKitapOgrencisi, type KocKitapVerisi, type RafKitabi, type ProgramBilgisi, type ProgramGorevi, type ProgramTaslagi, type Servis } from './tipler';

// Uydurma sunucu. Durumu bu tarayıcıda tutar, dışarıya hiçbir şey göndermez.
// Şifre hiçbir yere yazılmaz: 15 karakter ve üstü uyar, kısası uymaz.
// Koç kodu ve veli kodunda 000000 uymaz, diğer 6 haneli kodlar uyar.

export type DenemeHali = 'normal' | 'dinlenme' | 'programYok' | 'yukleniyor' | 'hata' | 'bos' | 'mesajsiz' | VeliHali;

interface Sayac {
  sayi: number;
  bekleme?: Bekleme;
  son: number;
}

interface Durum {
  hal: DenemeHali;
  sayaclar: Record<string, Sayac>;
  davetler: Record<string, 'kullanilmis' | 'kapali'>;
  davetYanlis: Record<string, number>;
  onayBekleyen: string[];
  isaretler: Record<string, Isaretler>;
  koc: Record<string, Record<string, KocIsareti>>;
  programlar: Record<string, KayitliProgram>;
  baslangic: Record<string, KayitliBaslangic>;
  /** Öğrencinin velisine hemen açtığı denemeler. */
  paylasilan: string[];
  /** Yoksa örnek kamplar. */
  kamplar?: Kamp[];
  /** Yoksa örnek kitaplar. */
  kitap?: KitapKaydi;
  /** Koçun son kitap işinden önceki hâl. */
  kitapGeri?: { id: string; onceki?: KitapKaydi; sonraki: string };
}

interface KitapKaydi {
  ogrenciler: KocKitapOgrencisi[];
  raf: RafKitabi[];
}

/** Kayıt varsa öğrenciye başlangıç soruları açılır. */
interface KayitliBaslangic {
  yanit: BaslangicYaniti;
  gonderilen?: BaslangicYaniti;
  bakildi?: string;
  /** Koç bir kez baktıysa sonraki değişiklik programı kilitlemez. */
  acildi?: boolean;
  kocla?: boolean;
  kararlar: BaslangicKarari[];
}

interface KayitliProgram {
  taslak: ProgramTaslagi;
  gonderildi?: string;
  /** Deneme sayfasının "hafta başladı" hâli. */
  baslayan?: string[];
}

const ANAHTAR = 'deneme-sunucu';
const GUN = 24 * 60 * 60 * 1000;
const BEKLEME_DAKIKA = [1, 5, 15, 30];

const bos = (): Durum => ({ hal: 'normal', sayaclar: {}, davetler: {}, davetYanlis: {}, onayBekleyen: [], isaretler: {}, koc: {}, programlar: {}, baslangic: {}, paylasilan: [] });
const oku = (): Durum => ({ ...bos(), ...kalici.oku<Partial<Durum>>(ANAHTAR) });

function degistir(f: (d: Durum) => void) {
  const d = oku();
  f(d);
  kalici.yaz(ANAHTAR, d);
}

async function yol(ms = 600) {
  await new Promise((r) => setTimeout(r, ms));
  if (!navigator.onLine) throw new UlasilamadiHatasi('internet');
}

/** 5. yanlışta 1 dakika, sonrakilerde 5, 15 ve en çok 30. 24 saatte sıfırlanır. */
export function yanlisSay(eski: Sayac | undefined, simdi: number): Sayac {
  const sayi = (eski && simdi - eski.son < GUN ? eski.sayi : 0) + 1;
  if (sayi < 5) return { sayi, son: simdi };
  const dakika = BEKLEME_DAKIKA[Math.min(sayi - 5, BEKLEME_DAKIKA.length - 1)];
  return { sayi, son: simdi, bekleme: { dakika, bitis: simdi + dakika * 60_000 } };
}

function sinirla<T>(hangi: 'sifre' | 'kod', dogru: boolean, tamam: () => T) {
  const s = oku().sayaclar[hangi];
  if (s?.bekleme && s.bekleme.bitis > Date.now()) return { tur: 'bekle' as const, bekleme: s.bekleme };
  if (dogru) {
    degistir((d) => delete d.sayaclar[hangi]);
    return tamam();
  }
  const yeni = yanlisSay(s, Date.now());
  degistir((d) => (d.sayaclar[hangi] = yeni));
  return yeni.bekleme ? { tur: 'bekle' as const, bekleme: yeni.bekleme } : { tur: 'uymadi' as const };
}

function gecerliDavet(davet: string) {
  const d = DAVETLER[davet];
  if (!d || d.durum || oku().davetler[davet]) throw new UlasilamadiHatasi('sunucu');
  return d;
}

async function gunlukOku() {
  if (oku().hal === 'yukleniyor') await new Promise(() => {});
  await yol(500);
  const d = oku();
  if (d.hal === 'hata') {
    // Bir kez hata verir, "Yeniden dene" ile düzelir.
    degistir((s) => (s.hal = 'normal'));
    throw new UlasilamadiHatasi('sunucu');
  }
  return d;
}

const yeniBaslangic = (): KayitliBaslangic => ({ yanit: bosYanit(), kararlar: [] });

function kampKurVerisi(): KampVerisi {
  const d = oku();
  const tarih = bugunTarihi();
  const hafta = programHaftasi(tarih);
  const sayi = (l: (typeof LISTELER)['mat']) => l.videolar.length + l.konusuz.length;
  return {
    alindi: new Date().toISOString(),
    tarih,
    ayar: KAMP_AYARI,
    ogrenciler: KAMP_OGRENCILERI.map((o) => ({ ...o, ilkHafta: d.programlar[programAnahtari(o.id, hafta)]?.gonderildi ? gunEkle(hafta, 7) : hafta })),
    kamplar: d.kamplar ?? ornekKamplar(hafta),
    kayitli: (['mat', 'fen'] as const).map((id) => ({ id, ad: LISTELER[id].ad, kanal: LISTELER[id].kanal, sayi: sayi(LISTELER[id]) })),
  };
}

const kamplariDegistir = (f: (l: Kamp[]) => Kamp[]) => {
  const l = f(kampKurVerisi().kamplar);
  degistir((d) => (d.kamplar = l));
  return kampKurVerisi();
};

const kitapKaydi = (): KitapKaydi => oku().kitap ?? { ogrenciler: ornekOgrenciler(bugunTarihi()), raf: ORNEK_RAF };

function kocKitapVer(): KocKitapVerisi {
  return { alindi: new Date().toISOString(), tarih: bugunTarihi(), ayar: KITAP_AYARI, toplam: 34, konular: KITAP_KONULARI, ...kitapKaydi() };
}

function kitaplarVer(id: string): KitaplarBilgisi {
  const { ogrenciler, raf } = kitapKaydi();
  const o = ogrenciler.find((x) => x.id === id);
  const program = (bugunKur(id).program?.gorevler ?? []).flatMap((g) => g.test ?? []);
  return { tarih: bugunTarihi(), kitaplar: o?.kitaplar ?? [], onay: o?.onay ?? [], sor: o?.sor ?? [], program, raf: o ? raf.filter((r) => o.sinif.startsWith(r.sinif[0])) : [] };
}

/** Öğrencinin kitap kaydını değiştirir. Kaydı yoksa boş açılır. */
function kitapDegistir(id: string, f: (v: KitaplarBilgisi) => KitaplarBilgisi) {
  const v = f(kitaplarVer(id));
  degistir((d) => {
    const k = (d.kitap ??= kitapKaydi());
    const yeni = { kitaplar: v.kitaplar, onay: v.onay, sor: v.sor };
    if (k.ogrenciler.some((o) => o.id === id)) k.ogrenciler = k.ogrenciler.map((o) => (o.id === id ? { ...o, ...yeni } : o));
    else k.ogrenciler.push({ id, ad: HESAPLAR[id].ad.split(' ')[0], sinif: '', eksik: [], denemeler: {}, kapananFark: [], ilkKayit: bugunTarihi(), ...yeni });
  });
}

/** Bugün ekranındaki işaret kitaba da işlenir. */
function isaretiKitabaYaz(id: string, tarih: string, g: Gorev | undefined, isaret: Isaret | null) {
  if (!g?.test) return;
  const { konu, no } = g.test;
  kitapDegistir(id, (v) => {
    const k = v.kitaplar.find((x) => x.tur === 'ana' && x.konular.some((c) => c.ad === konu));
    if (!k) return v;
    if (isaret?.durum === 'yarim')
      return { ...v, kitaplar: v.kitaplar.map((x) => (x !== k ? x : { ...x, konular: x.konular.map((c) => (c.ad !== konu ? c : { ...c, testler: c.testler.map((t): KitapTesti => (t.no === no && !t.bakildi ? { no, plan: t.plan, durum: 'yarim', tarih, kalan: isaret.kac ? g.soru! - isaret.kac : undefined } : t)) })) })) };
    const sonuc = isaret?.durum !== 'yapildi' ? { durum: 'cozmedi' as const } : isaret.yanlis === undefined ? { durum: 'bekliyor' as const } : { durum: 'cozuldu' as const, dogru: g.soru! - isaret.yanlis - isaret.bos!, yanlis: isaret.yanlis };
    return uygula(v, { tur: 'test', kitap: k.id, konu, no, sonuc, tarih });
  });
}

/** Öneri ve "sıradaki test" ana kitaptaki yerden başlar. Yedek ve onaysız kitaptan test önerilmez. */
function kitaptanSirala(id: string, b: ProgramBilgisi) {
  const ana = (kitapKaydi().ogrenciler.find((o) => o.id === id)?.kitaplar ?? []).filter((k) => k.tur === 'ana');
  const kayma: Record<string, number | null> = {};
  b.konular = Object.fromEntries(
    Object.entries(b.konular).map(([ders, l]) => [
      ders,
      l.map((k) => {
        const kitap = ana.find((x) => x.konular.some((c) => c.ad === k.ad && c.testler.some((t) => t.plan)));
        const konu = kitap?.konular.find((c) => c.ad === k.ad);
        if (!kitap || !konu) return k;
        const no = siradaki(konu, false)?.no;
        kayma[k.ad] = no === undefined ? null : no - k.siradakiTest;
        return { ...k, kitap: kitap.ad, siradakiTest: no ?? konu.testler.length + 1, soru: konu.soru, sonTest: konu.testler.length };
      }),
    ]),
  );
  const son = (a: ProgramGorevi) => b.konular[a.ders]?.find((k) => k.ad === a.konu)?.sonTest ?? Infinity;
  b.adaylar = b.adaylar
    .map((a) => (a.is === 'test' && kayma[a.konu] ? { ...a, no: a.no! + kayma[a.konu]! } : a))
    .filter((a) => a.is !== 'test' || (kayma[a.konu] !== null && a.no! <= son(a)));
}

/** Süren kampların o haftaki videoları ve testleri, öneride en önde. */
function kampAdaylari(id: string, b: ProgramBilgisi) {
  const v = kampKurVerisi();
  // Hafta gönderildiyse kampın sırası sonraki haftadan başlar, eski öneri değişmez.
  if (v.ogrenciler.find((o) => o.id === id)?.ilkHafta !== b.hafta) return;
  const kamplar = v.kamplar.filter((k) => k.ogrenciId === id && suruyor(k));
  const kampIsi = (a: ProgramGorevi) => a.is === 'video' || a.neden === 'Videonun testi';
  const adaylar = kamplar.flatMap((k) =>
    haftaSatirlari(kampDurumu(v, k).buHafta.filter((p) => p.hafta === b.hafta)).map(({ gun, video: x, test }): ProgramGorevi => {
      const konu = ((b.konular = { ...b.konular })[k.ders] ??= []).find((y) => y.ad === x.konu);
      if (!konu) b.konular[k.ders] = [...b.konular[k.ders], { ad: x.konu, kitap: `Örnek ${k.ders} Soru Bankası`, siradakiTest: 1, soru: 12 }];
      const ortak = { gun, ders: k.ders, konu: x.konu, neden: test ? 'Videonun testi' : 'Takvimde sıradaki konu' };
      return test ? { ...ortak, id: `kt-${k.id}-${x.id}`, is: 'test', no: x.no, soru: 12, once: x.bitti ? undefined : `kv-${k.id}-${x.id}` } : { ...ortak, id: `kv-${k.id}-${x.id}`, is: 'video', no: x.no };
    }),
  );
  b.adaylar = [...adaylar, ...b.adaylar.filter((a) => !kampIsi(a))];
}

function programKur(id: string) {
  const b = programTemeli(id, bugunTarihi());
  const d = oku();
  if (b.durum === 'hazir') {
    kitaptanSirala(id, b);
    kampAdaylari(id, b);
  }
  const bas = d.baslangic[id];
  if (bas) {
    // İlk program: kayıt yok, öneri yanıtlardan kurulur.
    Object.assign(b, { son2Hafta: { verilen: 0, yapilan: 0 }, bekleyen: undefined, satirlar: [] });
    const y = bas.gonderilen;
    if (!y) b.durum = 'sorularYanitsiz';
    else {
      const profil = PROFILLER[id];
      const kitaplar = secilenKitaplar(profil, y).map((k) => k.ad);
      b.baslangic = { profil, yanit: y, kararlar: bas.kararlar, bekliyor: !bas.acildi, degisti: !!bas.acildi && !bas.bakildi };
      if (y.gun === 'uygun') b.gunSayilari = haftaSayilari(profil, y);
      b.dinlenme = dinlenmeGunu(y);
      // Elinde olmayan kitaptan test verilmez.
      b.adaylar = b.adaylar.map((a) => (a.is !== 'test' || kitaplar.includes(b.konular[a.ders].find((k) => k.ad === a.konu)!.kitap) ? a : { ...a, is: 'not', no: undefined, soru: undefined, aralik: undefined }));
    }
  }
  const kayit = d.programlar[programAnahtari(id, b.hafta)];
  const isaretli = [0, 1, 2, 3, 4, 5, 6].flatMap((g) => Object.keys(d.isaretler[`${id}|${gunEkle(b.hafta, g)}`] ?? {}));
  b.taslak = kayit?.taslak;
  b.baslayan = kayit?.gonderildi ? [...(kayit.baslayan ?? []), ...isaretli.filter((x) => kayit.taslak.gorevler.some((t) => t.id === x))] : [];
  if (kayit?.gonderildi) b.gonderim = { zaman: kayit.gonderildi, geriAlinir: !b.baslayan.length };
  return b;
}

const programYaz = (id: string, hafta: string, f: (k: KayitliProgram | undefined) => KayitliProgram) =>
  degistir((d) => {
    const a = programAnahtari(id, hafta);
    d.programlar[a] = f(d.programlar[a]);
  });

function baslangicKur(id: string): BaslangicBilgisi {
  const d = oku();
  const { yanit, gonderilen, bakildi, kocla } = d.baslangic[id] ?? yeniBaslangic();
  const hafta = programHaftasi(bugunTarihi());
  return { profil: PROFILLER[id], yanit, gonderilen, bakildi, kocla: !!kocla, programBaslangici: d.programlar[programAnahtari(id, hafta)]?.gonderildi ? hafta : undefined };
}

function veliVer({ kullaniciAdi, rol }: Hesap, cocuk?: string) {
  const h = HESAPLAR[kullaniciAdi];
  const kisiler = rol === 'veli' ? h.cocuklar! : [kullaniciAdi];
  const id = kisiler.includes(cocuk ?? '') ? cocuk! : kisiler[0];
  const { hal, programlar, baslangic, paylasilan } = oku();
  return veliKur({
    id,
    kisiler,
    onizleme: rol === 'ogrenci',
    bugun: bugunTarihi(),
    hal,
    paylasilan,
    baslangicta: !!baslangic[id],
    kamplar: kampKurVerisi().kamplar.filter((k) => k.ogrenciId === id && suruyor(k) && !k.yeni).map((k) => {
      const { hesap, kayma } = kampDurumu(kampKurVerisi(), k);
      return { ad: k.ad, bitis: hesap.bitis, ilk: kayma > 0 ? k.ilk : undefined, neden: kayma > 0 ? k.neden : undefined };
    }),
    program: (hafta) => {
      const k = programlar[programAnahtari(id, hafta)];
      return k?.gonderildi ? k.taslak : undefined;
    },
  });
}

function bugunKur(kullaniciAdi: string): BugunVerisi {
  const d = oku();
  const h = HESAPLAR[kullaniciAdi];
  const tarih = bugunTarihi();
  const ortak = { tarih, yeniMesaj: !!h.yeniMesaj, gorusme: h.gorusme, isaretler: d.isaretler[kullaniciAdi + '|' + tarih] ?? {}, ozetHazir: d.hal === 'erken' ? '18.00' : undefined };
  if (d.onayBekleyen.includes(kullaniciAdi)) return { ...ortak, durum: 'onayBekliyor' };
  const pazartesi = gunEkle(tarih, -haftaninGunu(tarih));
  if (d.baslangic[kullaniciAdi] && !d.programlar[programAnahtari(kullaniciAdi, pazartesi)]?.gonderildi) return { ...ortak, durum: 'baslangic' };
  if (!h.program) return { ...ortak, durum: 'programYok' };
  if (d.hal === 'dinlenme' || d.hal === 'programYok') return { ...ortak, durum: d.hal };
  const g = haftaninGunu(tarih);
  const kayit = d.programlar[programAnahtari(kullaniciAdi, pazartesi)];
  if (kayit?.gonderildi) {
    // Koç bu haftanın programını gönderdiyse öğrenci onu görür.
    const b = programTemeli(kullaniciAdi, tarih);
    const gorevler = gununGorevleri(b, kayit.taslak, g);
    if (!gorevler.length) return { ...ortak, durum: 'dinlenme' };
    const ders = kayit.taslak.derssiz.includes(g) ? undefined : b.dersler[g];
    return { ...ortak, durum: 'hazir', program: { ...h.program, gorevler, satir: ders ? ['Bugün derste:', ders.join(', ')] : ['Bu hafta:', b.haftaninKonusu] } };
  }
  return { ...ortak, durum: 'hazir', program: h.program };
}

export const denemeServisi: Servis = {
  async girisYap(ad, sifre) {
    await yol(900);
    const kullaniciAdi = kullaniciAdiDuzelt(ad);
    const hesap = HESAPLAR[kullaniciAdi];
    return sinirla('sifre', !!hesap && [...sifre].length >= 15, () =>
      hesap.rol === 'koc'
        ? { tur: 'kod' as const, islem: kullaniciAdi }
        : { tur: 'tamam' as const, hesap: { kullaniciAdi, rol: hesap.rol } },
    );
  },

  async kodDogrula(islem, kod) {
    await yol();
    return sinirla('kod', /^\d{6}$/.test(kod) && kod !== '000000', () => ({
      tur: 'tamam' as const,
      hesap: { kullaniciAdi: islem, rol: HESAPLAR[islem].rol },
    }));
  },

  async yeniBaglantiIste() {
    await yol(900);
  },

  async cikisYap() {},

  async davetOku(davet) {
    await yol();
    const d = DAVETLER[davet];
    // Bozuk bağlantı da "süresi dolmuş" görünür: ikisinde de yapılacak iş aynı.
    if (!d) return { durum: 'dolmus', tur: 'ogrenci' };
    return { durum: d.durum ?? oku().davetler[davet] ?? 'gecerli', tur: d.tur };
  },

  async davetDogrula(davet, yazilan) {
    await yol(400);
    const d = gecerliDavet(davet);
    const uydu =
      d.tur === 'veli'
        ? /^\d{6}$/.test(yazilan) && yazilan !== '000000'
        : d.tur === 'yenileme'
          ? kullaniciAdiDuzelt(yazilan) === d.kullaniciAdi
          : adUyar(yazilan, HESAPLAR[d.kullaniciAdi].ad);
    if (uydu) {
      degistir((s) => delete s.davetYanlis[davet]);
      return { tur: 'tamam', kullaniciAdi: d.kullaniciAdi, ogrenciAdi: 'Elif Naz', hitap: d.tur === 'veli' ? 'Sevgi Hanım' : '' };
    }
    const yanlis = (oku().davetYanlis[davet] ?? 0) + 1;
    const kapandi = yanlis >= (d.tur === 'veli' ? 5 : 3);
    degistir((s) => {
      s.davetYanlis[davet] = yanlis;
      if (kapandi) s.davetler[davet] = 'kapali';
    });
    return { tur: kapandi ? 'kapandi' : 'uymadi' };
  },

  async davetKapat(davet) {
    await yol(300);
    degistir((d) => (d.davetler[davet] = 'kapali'));
  },

  async veliOnayla(davet) {
    await yol(400);
    gecerliDavet(davet);
  },

  async sifreBelirle(davet) {
    await yol(900);
    const { tur, kullaniciAdi } = gecerliDavet(davet);
    degistir((d) => {
      d.davetler[davet] = 'kullanilmis';
      if (tur === 'ogrenci') d.baslangic[kullaniciAdi] = yeniBaslangic();
      if (tur === 'ogrenci') d.onayBekleyen = [...new Set([...d.onayBekleyen, kullaniciAdi])];
    });
    return { kullaniciAdi, rol: HESAPLAR[kullaniciAdi].rol };
  },

  async bugunuGetir({ kullaniciAdi }) {
    await gunlukOku();
    return bugunKur(kullaniciAdi);
  },

  async isaretGonder({ kullaniciAdi }, tarih, gorevId, isaret) {
    await yol(250);
    isaretiKitabaYaz(kullaniciAdi, tarih, bugunKur(kullaniciAdi).program?.gorevler.find((g) => g.id === gorevId), isaret);
    degistir((d) => {
      const anahtar = kullaniciAdi + '|' + tarih;
      const gun = { ...d.isaretler[anahtar] };
      if (isaret) gun[gorevId] = isaret;
      else delete gun[gorevId];
      d.isaretler[anahtar] = gun;
    });
  },

  async kocVerisi() {
    const d = await gunlukOku();
    const tarih = bugunTarihi();
    const isaretler = d.koc[tarih] ?? {};
    let liste = satirlar(tarih);
    if (d.onayBekleyen.includes('elif.n27') || isaretler[elifOnayi.id]) liste.splice(liste.findIndex((s) => s.id === 'mert'), 0, elifOnayi);
    // Başlangıç sorularındaki öğrencinin daha ödevi yoktur.
    liste = liste.filter((s) => s.is.tur !== 'plan' || !d.baslangic[s.ogrenciId]);
    for (const [id, bas] of Object.entries(d.baslangic)) {
      const o = PROGRAMLAR[id]?.ogrenci;
      if (o && ((bas.gonderilen && !bas.bakildi) || (bas.kocla && !bas.gonderilen)))
        liste.splice(liste.findIndex((s) => s.id === 'mert'), 0, { id: 'baslangic-' + id, ogrenciId: id, ad: o.ad, sinif: o.sinif.split(' · ')[0], grup: 'sira', neden: bas.gonderilen ? 'Başlangıç yanıtlarını gönderdi, programı bekliyor' : 'Başlangıç sorularını seninle doldurmak istiyor', sure: 'Bugün', gun: 0, is: { tur: 'baslangic' } });
    }
    if (d.hal === 'bos') liste = liste.filter((s) => s.grup === 'uzun' || s.grup === 'bekleyen');
    if (d.hal === 'mesajsiz') degistir((s) => (s.hal = 'normal'));
    return {
      tarih,
      saat: saatYaz(),
      satirlar: liste.map((s) => (d.hal === 'mesajsiz' && s.is.tur === 'yanit' ? { ...s, sure: 'Son bilgi 11.05' } : s)),
      gorusmeler: GORUSMELER,
      yoklamalar: d.hal === 'bos' ? [] : YOKLAMALAR,
      toplu: TOPLU,
      topluEnEski: '3 iş günü',
      uzunKalan: 4,
      mesajlarEksik: d.hal === 'mesajsiz',
      ayar: { enCokOgrenci: 5 },
      isaretler,
    };
  },

  async kocIsaretGonder(_, tarih, satirId, isaret) {
    await yol(250);
    degistir((d) => {
      const gun = { ...d.koc[tarih] };
      if (isaret) gun[satirId] = isaret;
      else delete gun[satirId];
      d.koc[tarih] = gun;
      if (satirId === elifOnayi.id) d.onayBekleyen = isaret?.is === 'onayla' ? [] : ['elif.n27'];
    });
  },

  async veliOku(hesap, cocuk) {
    await gunlukOku();
    return veliVer(hesap, cocuk);
  },

  async denemePaylas(hesap, sinavId) {
    await yol(400);
    degistir((d) => (d.paylasilan = [...new Set([...d.paylasilan, sinavId])]));
    return veliVer(hesap);
  },

  async baslangicOku({ kullaniciAdi }) {
    await gunlukOku();
    return baslangicKur(kullaniciAdi);
  },

  async baslangicYaz({ kullaniciAdi }, yanit, is) {
    await yol(250);
    degistir((d) => {
      const k = (d.baslangic[kullaniciAdi] ??= yeniBaslangic());
      k.yanit = yanit;
      if (is === 'kocla') k.kocla = true;
      if (is === 'gonder') Object.assign(k, { gonderilen: yanit, bakildi: undefined, kocla: false });
    });
    return baslangicKur(kullaniciAdi);
  },

  async baslangicKarar(_, id, karar) {
    await yol(300);
    degistir((d) => {
      const k = d.baslangic[id];
      if (!k?.gonderilen) return;
      if (karar !== 'bakildi') k.kararlar = [...k.kararlar.filter((x) => x !== 'gidiyor' && x !== 'gitmiyor'), karar];
      else if (!kocIsleri('', PROFILLER[id], k.gonderilen, k.kararlar).length) Object.assign(k, { bakildi: bugunTarihi(), acildi: true });
    });
    return programKur(id);
  },

  async programListesi() {
    const d = await gunlukOku();
    const hafta = programHaftasi(bugunTarihi());
    const kayit = (id: string) => d.programlar[programAnahtari(id, hafta)];
    const kisiler = PROGRAM_KISILERI.filter((k) => !kayit(k.id)?.gonderildi).map((k) => {
      const bas = d.baslangic[k.id];
      if (bas && !bas.acildi) return { ...k, not: bas.gonderilen ? 'Başlangıç yanıtları geldi' : 'Başlangıç soruları eksik' };
      return kayit(k.id) ? { ...k, not: 'Taslağın duruyor' } : k;
    });
    return { hafta, toplam: 34 - PROGRAM_KISILERI.length + kisiler.length, kisiler };
  },

  async programOku(_, id) {
    await gunlukOku();
    return programKur(id);
  },

  async programKaydet(_, id, hafta, taslak) {
    await yol(250);
    programYaz(id, hafta, (k) => ({ ...k, taslak }));
  },

  async programGonder(_, id, hafta, taslak) {
    await yol(500);
    const b = programKur(id);
    if (b.baslangic?.bekliyor || gonderEngeli(b, taslak)) throw new UlasilamadiHatasi('sunucu');
    programYaz(id, hafta, () => ({ taslak, gonderildi: new Date().toISOString() }));
    if (oku().kamplar) kamplariDegistir((l) => l.map((k) => (k.ogrenciId === id ? { ...k, yeni: undefined } : k)));
    return programKur(id);
  },

  async programGeriCek(_, id, hafta) {
    await yol(400);
    if (programKur(id).gonderim?.geriAlinir) programYaz(id, hafta, (k) => ({ taslak: k!.taslak }));
    return programKur(id);
  },

  async kampVerisi() {
    await gunlukOku();
    return kampKurVerisi();
  },

  async videolariGetir(_, nereden) {
    await yol(900);
    if ('kayitli' in nereden) return LISTELER[nereden.kayitli as 'mat'];
    if (/gizli/i.test(nereden.baglanti)) return null;
    if (/hata/i.test(nereden.baglanti)) throw new UlasilamadiHatasi('sunucu');
    return LISTELER[baglantiTuru(nereden.baglanti) === 'liste' ? 'fen' : 'tek'];
  },

  async kampKur(_, yeni) {
    await yol(500);
    const v = kampKurVerisi();
    const o = v.ogrenciler.find((x) => x.id === yeni.ogrenciId)!;
    const h = hesapla(v.ayar, o, yeni.videolar, { basla: o.ilkHafta, tempo: yeni.tempo, hiz: yeni.hiz, oburleri: oburleri(v, o.id) });
    if (!h || h.enGec >= v.ayar.sinav) throw new UlasilamadiHatasi('sunucu');
    const id = 'k' + Date.now();
    return { id, veri: kamplariDegistir((l) => [...l, { ...yeni, id, basla: o.ilkHafta, ilk: h.bitis, enGec: h.enGec, neden: 'Program yenilendi', yeni: true }]) };
  },

  async kampSil(_, id) {
    await yol(300);
    return kamplariDegistir((l) => l.filter((k) => k.id !== id || !k.yeni));
  },

  async kampYaz(_, kamp) {
    await yol(300);
    return kamplariDegistir((l) => l.map((k) => (k.id === kamp.id ? { ...kamp, ilk: k.ilk } : k)));
  },

  async kitaplarOku({ kullaniciAdi }) {
    await gunlukOku();
    return kitaplarVer(kullaniciAdi);
  },

  async kitapYaz({ kullaniciAdi }, is) {
    await yol(250);
    kitapDegistir(kullaniciAdi, (v) => uygula(v, is));
    // Programdaki testse o günün görevi de işaretlenir.
    if (is.tur !== 'test' && is.tur !== 'geri') return kitaplarVer(kullaniciAdi);
    const konu = is.tur === 'test' ? is.konu : is.konu.ad;
    const gorev = bugunKur(kullaniciAdi).program?.gorevler.find((g) => g.test?.konu === konu && (is.tur === 'geri' || g.test.no === is.no));
    const kitap = kitaplarVer(kullaniciAdi).kitaplar.find((k) => k.id === is.kitap);
    if (gorev && kitap?.tur === 'ana') {
      const t = kitap.konular.find((c) => c.ad === konu)?.testler.find((x) => x.no === gorev.test!.no);
      degistir((d) => {
        const anahtar = kullaniciAdi + '|' + bugunTarihi();
        const gun = { ...d.isaretler[anahtar] };
        if (t?.durum === 'cozuldu') gun[gorev.id] = { durum: 'yapildi', yanlis: t.yanlis, bos: gorev.soru! - t.dogru! - t.yanlis! };
        else if (t?.durum === 'bekliyor' || t?.durum === 'once') gun[gorev.id] = { durum: 'yapildi' };
        else if (t?.durum !== 'yarim') delete gun[gorev.id];
        d.isaretler[anahtar] = gun;
      });
    }
    return kitaplarVer(kullaniciAdi);
  },

  async kocKitaplari() {
    await gunlukOku();
    return kocKitapVer();
  },

  async kocKitapYaz(_, is) {
    await yol(300);
    const id = 'g' + Date.now();
    const { ogrenciler, raf } = kocUygula(kocKitapVer(), is, 'r' + Date.now());
    const kitap = { ogrenciler, raf };
    degistir((d) => {
      d.kitapGeri = { id, onceki: d.kitap, sonraki: JSON.stringify(kitap) };
      d.kitap = kitap;
    });
    return { veri: kocKitapVer(), geri: id };
  },

  async kitapGeriAl(_, geri) {
    await yol(300);
    const { kitapGeri, kitap } = oku();
    // Bu arada öğrenci yazdıysa geri alma onun yazdığını silerdi.
    if (kitapGeri?.id !== geri || JSON.stringify(kitap) !== kitapGeri.sonraki) throw new UlasilamadiHatasi('sunucu');
    degistir((d) => {
      d.kitap = kitapGeri.onceki;
      d.kitapGeri = undefined;
    });
    return kocKitapVer();
  },

  async excelOku(_, dosya, ders) {
    await yol(900);
    return /hata/i.test(dosya.name) ? null : ornekExcel(ders);
  },

  async yenidenDogrula() {
    await yol(300);
    return true;
  },

  async yoklamaOku() {
    await yol(300);
    return YOKLAMA_YANITLARI;
  },
};

/** Yalnızca deneme sayfasının düğmeleri. */
export const denemeAyari = {
  halSec: (hal: DenemeHali) => degistir((d) => (d.hal = hal)),
  /** O haftanın programı gönderilmiş ve ilk gününe başlanmış olsun. */
  haftaBasladi(id: string) {
    const b = programTemeli(id, bugunTarihi());
    const t = yeniTaslak(b);
    const taslak = { ...t, kararVerildi: true, gorevler: b.bekleyen ? [...t.gorevler, b.bekleyen.gorev] : t.gorevler };
    const ilk = Math.min(...taslak.gorevler.map((x) => x.gun));
    programYaz(id, b.hafta, () => ({ taslak, gonderildi: new Date().toISOString(), baslayan: taslak.gorevler.filter((x) => x.gun === ilk).map((x) => x.id) }));
  },
  /** Program ve başlangıç yanıtları silinir, öğrenci alışılmış hâline döner. */
  /** bos: hiç kamp yok. */
  kampSifirla: (bos = false) => degistir((d) => (d.kamplar = bos ? [] : undefined)),
  /** bos: öğrencilerin kitabı ve kütüphane yok. */
  kitapSifirla: (bos = false) => degistir((d) => {
    d.kitap = bos ? { ogrenciler: ornekOgrenciler(bugunTarihi()).map((o) => ({ ...o, kitaplar: [], onay: [], sor: [], eskiKitap: undefined })), raf: [] } : undefined;
    d.isaretler = {};
  }),
  paylasimSil: () => degistir((d) => (d.paylasilan = [])),
  programSil: () => degistir((d) => Object.assign(d, { programlar: {}, baslangic: {} })),
  baslangicSil: (id: string) => degistir((d) => delete d.baslangic[id]),
  /** ornek: karardaki yanıtlar gönderilmiş olsun. */
  baslangicAc(id: string, ornek = false) {
    const ortak = { ...bosYanit(), sinif: 'dogru' as const, kitap: 'var' as const, gun: 'uygun' as const };
    const ORNEK: Record<string, BaslangicYaniti> = {
      'elif.n27': { ...ortak, dershane: 'evet', dershaneGunleri: [1, 3, 5], kitaplar: ['tr', 'ma', 'pa', 'fe'], baslanan: ['Örnek Türkçe Soru Bankası', 'Örnek Matematik Soru Bankası', 'Örnek Paragraf Kitabı'], gunSayilari: { 4: 2 } },
      'kerem.a27': { ...ortak, dershane: 'belirsiz', kitap: 'sonra', gun: 'belirsiz' },
    };
    degistir((d) => {
      d.programlar = {};
      d.baslangic[id] = { ...yeniBaslangic(), ...(ornek && { yanit: ORNEK[id], gonderilen: ORNEK[id] }) };
    });
  },
  kocOnayla: (kullaniciAdi: string) => degistir((d) => (d.onayBekleyen = d.onayBekleyen.filter((k) => k !== kullaniciAdi))),
};
