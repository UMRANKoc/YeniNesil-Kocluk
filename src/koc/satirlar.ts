import { sayiIyelik } from '../ortak/metin';
import { gunEkle, haftaninGunu, sonrakiGunAdi, uzunTarih } from '../ortak/tarih';
import { kocaDusen } from '../hafta/mantik';
import { durum } from '../kamp/mantik';
import { anYazisi, aramaYazisi, bekleyenler, buyukBas, kalanYazisi, saatYazisi, sonAn } from '../mesaj/mantik';
import type { GunHali, KampVerisi, KocIsareti, KocSatiri, MesajAyari, Secenek, Yazisma } from '../servis/tipler';

// "Bugün kime bakmalıyım" satırları: hangi kayıt hangi işi doğurur. Veritabanı yalnız kayıtları verir.

/** Dershanesiz geçen haftalar ve çok "Çalışamam". */
export const HAFTA_ISI = {
  dershane: (ad: string) => ({ neden: '2 haftadır dershane günü işaretlemedi', baslik: `${ad} dershaneye gidiyor mu?`, bilgi: 'Ailesiyle konuş. Sen karar verene dek yeni konu verilmez, son derslerin testleri sürer.', kararlar: [
    { ad: 'Takvimden devam et', alt: 'Dershaneye ara verdi. Her hafta gün sorusu da durur.', sonuc: 'Konu takvimiyle ilerleyecek' },
    { ad: 'Dershaneyi bekle', alt: 'Dönecek, konu sırası dershaneyle sürsün.', sonuc: 'Dershanesi beklenecek' },
  ] }),
  calisamaz: (ad: string) => ({ neden: 'Çok günde “Çalışamam” dedi', baslik: `${ad} bu hafta çok az çalışabiliyor`, bilgi: 'Görüşmede sor, neden olduğunu yazılı isteme.', kararlar: [{ ad: 'Tamam', alt: 'Görüşmede soracağım.', sonuc: 'Görüşmede soracaksın' }] }),
};

/** En geç tarihini de aşan kamp: koç yeni tarihi onaylayınca satır kalkar. */
export const kampSatirlari = (v: KampVerisi): KocSatiri[] =>
  v.kamplar.filter((k) => !k.yeni).flatMap((k): KocSatiri[] => {
    const { ogrenci: o, asti, kayma } = durum(v, k);
    return asti ? [{ id: 'kamp-' + k.id, ogrenciId: o.id, ad: o.ad, sinif: o.sinif, grup: 'sira', neden: `Kampı ${kayma} gün kaydı, yeni tarihi onayını bekliyor: ${k.ad}`, sure: 'Bugün', gun: 0, is: { tur: 'kamp', kamp: k.id } }] : [];
  });

/** Mesaj kutusundan düşenler: konuşma isteği ve 3 saatten az kalan söz. gorusulen: bugün görüşüldü denen yazışmalar. */
export function mesajSatirlari(ayar: MesajAyari, yazismalar: Yazisma[], simdi: number, gorusulen: (id: string) => boolean = () => false): KocSatiri[] {
  return yazismalar.flatMap((y): KocSatiri[] => {
    const ortak = { ogrenciId: y.ogrenciId, ad: y.ogrenci, sinif: y.sinif, gun: 0 };
    if (y.konus || y.gorus || gorusulen(y.id))
      return [{ ...ortak, id: 'konus-' + y.id, grup: 'once', neden: y.konus || !y.gorus ? 'Seninle konuşmak istiyor' : 'Bugün görüşeceğim dedin', sure: y.konus ? aramaYazisi(ayar, y.konus, simdi) : 'Bugün', is: { tur: 'ara', telefon: y.telefon ?? '', yazisma: y.id } }];
    const son = sonAn(ayar, y);
    if (!son || son - simdi > 3.5 * 3_600_000) return [];
    return [{ ...ortak, id: 'yanit-' + y.id, grup: 'sira', neden: `${y.veli ? 'Veli mesajı' : 'Mesajı'}: ${kalanYazisi(son, simdi)}`, sure: `${bekleyenler(y).length} mesaj`, is: { tur: 'yanit', yazisma: y.id } }];
  });
}

export interface KocOgrencisi {
  id: string;
  ad: string;
  soyad: string;
  /** "8/A" */
  sinif: string;
  onayli: boolean;
  /** Şifresini belirledi. */
  acik: boolean;
  acildi_at: string | null;
  telefon: string | null;
  programli: boolean;
  ilk_yanit_at: string | null;
  ders_gunleri: number[];
  /** Geçen, bu ve gelecek hafta. */
  haftalar: (GunHali | 'tatil')[][] | null;
  gelecek_yanitli: boolean;
  takvimden: boolean;
  son_isaret: string | null;
  isaretsiz: string | null;
  bos_yerler: { gun: string; yer: number }[];
  randevu_var: boolean;
  son_temas: string | null;
  deneme: number;
  son_deneme: string | null;
}
export interface BekleyenIs { id: string; ogrenci_id: string; gun: string; tur: 'test' | 'not' | 'video' | 'konu_ogren' | 'deneme'; ders: string; konu: string; soru: number | null; yapilan: number | null; durum: 'yarim' | 'yapilmadi' | null; neden?: string; devir: number }
/** Koçun daha önce verdiği karar ve satırın o günkü hâli. */
export interface Kayit { satir: string; gun: string; veri: KocSatiri; isaret: KocIsareti; an: string }
export interface KocKaynagi {
  ayar: { sessiz_gun: number; uzun_gun: number; uzun_gunde: number; soru_is_gunu: number; deneme: number };
  ogrenciler: KocOgrencisi[];
  isler: BekleyenIs[];
  yapilanlar: { ogrenci_id: string; ders: string; gun: string }[];
  takilanlar: { id: string; ogrenci_id: string; konu: string; an: string; test: boolean }[];
  itirazlar: { id: string; ogrenci_id: string; tur: 'benim_degil' | 'sayi_yanlis'; ders: string | null; an: string }[];
  istekler: { hesap_id: string; rol: 'ogrenci' | 'veli'; ad: string; an: string; ogrenci_id: string; gecmis: string[] }[];
  kayitlar: Kayit[];
  /** Koçun ilk boş yerleri. */
  yerler: { id: string; tarih: string; saat: string }[];
  /** Resmî tatiller ve koçun izinli günleri. */
  tatiller: string[];
}

const IS_ADI = { test: 'testi', deneme: 'denemesi', video: 'videosu', not: 'notu', konu_ogren: 'konusu' };
const GUNLER = ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar'];
/** Bu satırlar, verilen kararla kapanır; sebebi kayıtta kalsa da geri gelmez. */
const KARARLA = /^(gun|is|uc|sessiz)-/;
const KAPATAN = new Set<KocIsareti['is']>(['secim', 'gorustu']);
const gunu = (an: string) => new Date(Date.parse(an) + 3 * 3_600_000).toISOString().slice(0, 10);

/** Aradaki iş günleri: dün soruldu 1, cumadan pazartesiye 1. */
export function isGunuFarki(once: string, sonra: string, tatiller: string[] = []) {
  let n = 0;
  for (let t = gunEkle(once, 1); t <= sonra; t = gunEkle(t, 1)) if (haftaninGunu(t) < 5 && !tatiller.includes(t)) n++;
  return n;
}

type Taslak = KocSatiri & { onem: number; kayitlar?: string[] };

export function kocSatirlari(k: KocKaynagi, gelen: KocSatiri[], yazismalar: Yazisma[], bugun: string, simdi: number, kamplar: KocSatiri[] = []) {
  const beklenen = (once: string) => {
    const gun = isGunuFarki(once, bugun, k.tatiller);
    return { gun, sure: once === bugun ? 'Bugün' : gun <= 1 ? 'Dünden beri' : `${gun} iş günüdür` };
  };
  const l: Taslak[] = [];
  const uzunlar: { gun: number; satir: Taslak }[] = [];

  for (const o of k.ogrenciler) {
    const ortak = { ogrenciId: o.id, ad: o.ad, sinif: o.sinif, grup: 'sira' as const };
    if (!o.onayli) {
      if (o.acik) {
        const acilis = o.acildi_at ? buyukBas(anYazisi(Date.parse(o.acildi_at), simdi)) : 'Bugün';
        const { gun, sure } = beklenen(o.acildi_at ? gunu(o.acildi_at) : bugun);
        l.push({ ...ortak, id: 'onay-' + o.id, onem: 1, neden: 'Hesabını açtı, onayını bekliyor', gun, sure: gun > 1 ? sure : acilis, is: { tur: 'onay', yazilanAd: `${o.ad} ${o.soyad}`.trim(), acilis } });
      }
      continue;
    }
    if (o.ilk_yanit_at) l.push({ ...ortak, id: 'ilk-' + o.id, onem: 1, neden: 'Günlerini gönderdi, ilk programını bekliyor', ...beklenen(gunu(o.ilk_yanit_at)), is: { tur: 'ilkHafta' } });

    // Günler: çarşambadan sonra gelecek hafta da bilinir.
    if (o.haftalar) {
      const son = o.gelecek_yanitli ? 2 : 1;
      const tur = kocaDusen(o.takvimden ? [] : o.ders_gunleri, o.haftalar[son - 1] as GunHali[], o.haftalar[son] as GunHali[]);
      const pazartesi = gunEkle(bugun, 7 * (son - 1) - haftaninGunu(bugun));
      if (tur) {
        const { neden, ...is } = HAFTA_ISI[tur](o.ad);
        l.push({ ...ortak, id: `gun-${o.id}-${tur}-${pazartesi}`, onem: 2, neden, gun: 0, sure: 'Bugün', is: { tur: 'hafta', ...is } });
      }
    }

    const isler = k.isler.filter((x) => x.ogrenci_id === o.id);
    // Aynı günde iki boş yer varsa gün iki kez yazar.
    const yerler = o.bos_yerler.flatMap((x) => Array<string>(x.yer).fill(x.gun));
    const secenekler = (l: BekleyenIs[]): Secenek[] => {
      const [is] = l;
      const kalan = is.soru ? is.soru - (is.durum === 'yarim' ? is.yapilan ?? 0 : 0) : 0;
      const gunler = [...new Set(yerler)].slice(0, 2);
      const adi = (g: string) => (g === gunEkle(bugun, 1) ? 'Yarın' : GUNLER[haftaninGunu(g)]);
      const s: Secenek[] = [];
      if (yerler.length >= l.length && l.every((x) => x.devir < 2)) {
        const g = yerler[0];
        const ad = adi(g) === 'Yarın' ? ['Yarına koy', 'Yarına kondu'] : [`${adi(g)} gününe koy`, `${adi(g)} gününe kondu`];
        s.push({ ad: ad[0], alt: l.length > 1 ? 'Yalnız ilki, kalanı sonraki boş günlere' : uzunTarih(g), sonuc: ad[1], kod: ['koy', ...yerler.slice(0, l.length)].join(' ') });
      }
      if (l.length === 1 && kalan > 1 && gunler.length === 2) s.push({ ad: 'Böl', alt: `${Math.ceil(kalan / 2)} soru ve ${Math.floor(kalan / 2)} soru: ${gunler.map(adi).join(', ')}`, sonuc: 'Bölündü', kod: ['bol', ...gunler].join(' ') });
      if (!s.length) s.push({ ad: 'Gelecek programa bırak', alt: 'Önündeki günlerde boş yer yok', sonuc: 'Gelecek programa kaldı', kod: 'birak' });
      return [...s, { ad: 'Sil', alt: l.length > 1 ? 'Hepsi programdan çıkar' : 'Programdan çıkar', sonuc: 'Programdan çıkarıldı', kod: 'sil' }];
    };

    // Üst üste yapılmayan 3 ödev tek iştir. Tek yapılmayan toplu işlerde görünür.
    for (const ders of new Set(isler.map((x) => x.ders))) {
      const son = k.yapilanlar.find((x) => x.ogrenci_id === o.id && x.ders === ders)?.gun ?? '';
      const uc = isler.filter((x) => x.ders === ders && x.durum === 'yapilmadi' && x.devir < 2 && x.gun > son).slice(-3);
      if (uc.length < 3) continue;
      const neden = uc.findLast((x) => x.neden)?.neden;
      l.push({ ...ortak, id: 'uc-' + uc[2].id, onem: 2, kayitlar: uc.map((x) => x.id), neden: `${ders} dersinde üst üste 3 ödev yapılmadı${neden ? `. Neden: ${neden}` : ''}`, ...beklenen(uc[2].gun), is: {
        tur: 'plan', baslik: 'Bu 3 ödev ne olsun?', bilgi: `${ders}.${neden ? ` Yazdığı neden: ${neden}.` : ''}`, konusunca: 'Konuyu konuştunuz. 3 ödev planlanmayı bekliyor',
        secenekler: [{ ad: 'Önce konuyu konuşalım', alt: 'Mesaj gider, ödevler bekler', sonuc: '', hazir: `${ders} ödevlerinde neresi zor geldi? Uygun olunca konuşalım.`, ozel: 'konus' }, ...secenekler(uc)],
      } });
    }
    for (const x of isler) {
      const ad = `${x.konu} ${IS_ADI[x.tur]}`;
      if (x.devir >= 2)
        l.push({ ...ortak, id: 'is-' + x.id, onem: 2, neden: `${ad} 2 kez devredildi`, ...beklenen(x.gun), is: { tur: 'plan', baslik: 'Bu görev ne olsun?', bilgi: `${x.ders}, ${ad}. 2 kez devredildiği için bir daha devredilemez.`, secenekler: secenekler([x]) } });
      else if (x.durum === 'yarim') {
        const kalan = x.soru && x.yapilan ? x.soru - x.yapilan : 0;
        l.push({ ...ortak, id: 'is-' + x.id, onem: 2, neden: `${ad} yarım${kalan ? `: ${x.soru} sorunun ${sayiIyelik(x.yapilan!)} yapıldı` : ' kaldı'}${x.neden ? `. Neden: ${x.neden}` : ''}`, ...beklenen(x.gun), is: { tur: 'plan', baslik: kalan ? `Kalan ${kalan} soru ne olsun?` : 'Yarım kalan iş ne olsun?', bilgi: `${x.ders}, ${ad}.${x.devir ? ' Daha önce bir kez devredildi.' : ''}`, secenekler: secenekler([x]) } });
      }
    }

    if (o.deneme >= k.ayar.deneme && !o.randevu_var)
      l.push({ ...ortak, id: `incele-${o.id}-${o.son_deneme}`, onem: 2, neden: `Son ${o.deneme} deneme birlikte incelenmeli`, gun: 0, sure: 'Bugün', is: { tur: 'incele', secenekler: k.yerler.slice(0, 2).map((y) => {
        const ad = `${uzunTarih(y.tarih)}, ${y.saat}`;
        return { ad, alt: 'Senin boş yerin', sonuc: `Davet gitti: ${ad}`, kod: y.id };
      }) } });

    const ilkSessiz = o.isaretsiz && (o.son_isaret && o.son_isaret > o.isaretsiz ? o.son_isaret : gunEkle(o.isaretsiz, -1));
    const sessiz = ilkSessiz ? (Date.parse(bugun) - Date.parse(ilkSessiz)) / 86_400_000 - 1 : 0;
    if (sessiz >= k.ayar.sessiz_gun)
      l.push({ ...ortak, id: `sessiz-${o.id}-${ilkSessiz}`, onem: 3, neden: `${sessiz} gündür işaret yok, nedeni bilinmiyor`, ...beklenen(gunEkle(ilkSessiz!, k.ayar.sessiz_gun + 1)), is: { tur: 'soru', dugme: 'Halini sor', hazir: 'Birkaç gündür işaret görmedim. Nasıl gidiyor?' } });

    const uzun = o.programli && o.son_temas ? (Date.parse(bugun) - Date.parse(gunu(o.son_temas))) / 86_400_000 : 0;
    if (uzun >= k.ayar.uzun_gun) uzunlar.push({ gun: uzun, satir: { ...ortak, grup: 'uzun', id: 'uzun-' + o.id, onem: 9, neden: `${uzun} gündür konuşmadınız`, gun: 0, is: { tur: 'soru', dugme: 'Mesaj yaz', hazir: '' } } });
  }

  const kisi = (id: string) => {
    const o = k.ogrenciler.find((x) => x.id === id);
    return o && { ogrenciId: id, ad: o.ad, sinif: o.sinif, grup: 'sira' as const };
  };
  for (const x of k.takilanlar) {
    const o = kisi(x.ogrenci_id);
    if (o) l.push({ ...o, id: 'takildi-' + x.id, onem: 1, neden: `${x.konu} videosunda takıldı${x.test ? ', testi bekliyor' : ''}`, ...beklenen(gunu(x.an)), is: { tur: 'soru', dugme: 'Takıldığı yeri sor', hazir: `${x.konu} videosunda hangi dakikada takıldın? Yaz, birlikte bakalım.`, test: `${x.konu} testi` } });
  }
  for (const x of k.itirazlar) {
    const o = kisi(x.ogrenci_id);
    if (o) l.push({ ...o, id: 'karne-' + x.id, onem: 1, neden: `Karnesi için: ${x.tur === 'benim_degil' ? 'Bu karne benim değil' : `${x.ders ?? 'Bir derste'} sayılar yanlış`}`, ...beklenen(gunu(x.an)), is: { tur: 'karne' } });
  }
  for (const x of k.istekler) {
    const o = kisi(x.ogrenci_id);
    const an = Date.parse(x.an);
    if (o) l.push({ ...o, id: `baglanti-${x.hesap_id}-${an}`, onem: 1, neden: x.rol === 'veli' ? 'Velisi yeni giriş bağlantısı istedi' : 'Yeni giriş bağlantısı istedi', ...beklenen(gunu(x.an)), is: {
      tur: 'baglanti', hesapId: x.hesap_id, ogrenci: x.rol === 'ogrenci' || undefined, hitap: x.ad, saat: saatYazisi(an),
      gecmis: [...x.gecmis.map((g) => `${buyukBas(anYazisi(Date.parse(g), simdi))} Bağlantı hazırlandı.`), `${buyukBas(anYazisi(an, simdi))} Giriş ekranından bağlantı istendi.`],
    } });
  }

  // Önceki günlerin kararları
  const eskiler = (id: string) => k.kayitlar.filter((x) => x.satir === id && x.gun < bugun);
  l.push(...kamplar.map((s) => ({ ...s, onem: 2 })));

  const sirada = l.flatMap((s): Taslak[] => {
    const eski = eskiler(s.id);
    if (KARARLA.test(s.id) && eski.some((x) => KAPATAN.has(x.isaret.is))) return [];
    const son = eski.at(-1);
    const y = son?.isaret.is === 'mesaj' && yazismalar.find((x) => x.ogrenciId === s.ogrenciId && !x.veli);
    const yanitladi = !!y && y.mesajlar.some((m) => m.kim === 'karsi' && m.an > Date.parse(son!.an));
    const x = { ...s, ertelendi: eski.some((e) => e.isaret.is === 'yarin') || undefined };
    if (son?.isaret.is === 'konusuldu' && s.is.tur === 'plan' && s.is.konusunca) x.neden = s.is.konusunca;
    if (son?.isaret.is === 'yarin' && isGunuFarki(son.gun, bugun, k.tatiller) <= 1) x.sure = sonrakiGunAdi(son.gun) === 'Yarın' ? 'Dünden kaldı' : 'Cumadan kaldı';
    if (son?.isaret.is === 'mesaj') {
      if (yanitladi && s.id.startsWith('sessiz-')) return [];
      if (yanitladi) x.neden += '. Yanıt yazdı';
      else if (isGunuFarki(son.gun, bugun, k.tatiller) < k.ayar.soru_is_gunu) return [{ ...x, grup: 'bekleyen', neden: `${buyukBas(anYazisi(Date.parse(son.an), simdi))} soruldu`, gun: 0 }];
      else x.neden += '. Sorduğuna yanıt gelmedi';
    }
    return [x];
  });
  // Önce bugün dolan söz, sonra 2 iş günüdür bekleyen, sonra öğrenciyi durduran iş; sessizlik en sonda.
  const sira = (s: Taslak) => (s.gun >= 2 ? 0 : s.onem);
  sirada.sort((x, y) => sira(x) - sira(y) || y.gun - x.gun);

  // Bugün karar verilenler, geri alınabilsin diye sebebi kalksa da listede durur.
  const bugunku = k.kayitlar.filter((x) => x.gun === bugun);
  const canli = [...gelen, ...sirada];
  const gorunen = new Set(canli.map((s) => s.id));
  const kapanan = bugunku.filter((x) => !gorunen.has(x.satir) && x.veri.id).map((x): KocSatiri =>
    x.veri.is.tur === 'ara' ? { ...x.veri, is: { ...x.veri.is, telefon: k.ogrenciler.find((o) => o.id === x.veri.ogrenciId)?.telefon ?? '' } } : x.veri);
  uzunlar.sort((x, y) => y.gun - x.gun);
  const gosterilen = Math.max(0, k.ayar.uzun_gunde - kapanan.filter((s) => s.grup === 'uzun').length);
  return {
    satirlar: [...gelen.filter((s) => s.grup === 'once'), ...gelen.filter((s) => s.grup !== 'once'), ...sirada, ...uzunlar.slice(0, gosterilen).map((x) => x.satir), ...kapanan].map((s): KocSatiri => {
      const { onem: _, ...satir } = s as Taslak;
      return satir;
    }),
    uzunKalan: Math.max(0, uzunlar.length - gosterilen),
    // Mesajın kendisi burada durmaz, yazışmada durur.
    isaretler: Object.fromEntries(bugunku.map((x) => [x.satir, x.isaret.is === 'mesaj' ? { ...x.isaret, mesaj: '' } : x.isaret])),
  };
}
