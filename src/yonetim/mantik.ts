import { KuralHatasi } from '../servis/tipler';
import { kucuk, kullaniciAdiDuzelt } from '../ortak/metin';
import { gunEkle, gunFarki, haftaninGunu, kisaTarih } from '../ortak/tarih';
import type {
  AcikPaket, BilgiFormu, BilgiIstegi, IslemKaydi, KapatmaNedeni, KuralSayilari, KuralSurumu, OgretmenYaniti, Paket, PaketAlani, PaketKaydi, Teklif, Unite, UniteKonusu,
  YeniHesap, YonetimHesabi, YonetimIsi, YonetimSonucu, YonetimVerisi,
} from './tipler';

/** Öneri değerlerdir, denendikçe değişebilir. */
export const AYAR = { donusIsGunu: 2, istekGun: 90, teklifGun: 14, copGun: 30, kapanisHaberi: 7, onayGun: 3, farkUyari: 30, yenilemeGun: 30, aylikYenilemeGun: 7 };

/** Kişiye gösterilecek ret nedeni. */
export { KuralHatasi };
const red = (neden: string): never => {
  throw new KuralHatasi(neden);
};

export const tl = (n: number) => `${String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.')} TL`;
/** Yıl yalnız bu yıl değilse yazılır: "24 Aralık", "22 Ocak 2027" */
export const gunYaz = (t: string, bugun: string) => (t.slice(0, 4) === bugun.slice(0, 4) ? kisaTarih(t) : `${kisaTarih(t)} ${t.slice(0, 4)}`);

export function isGunuEkle(t: string, n: number, tatiller: string[]) {
  while (n > 0) {
    t = gunEkle(t, 1);
    if (haftaninGunu(t) < 5 && !tatiller.includes(t.slice(5)) && !tatiller.includes(t)) n--;
  }
  return t;
}

/** 31 Ocak + 1 ay, 28 Şubat olur. */
export function ayEkle(t: string, n: number) {
  const [y, a, g] = t.split('-').map(Number);
  const son = new Date(Date.UTC(y, a + n, 0));
  return `${son.toISOString().slice(0, 8)}${String(Math.min(g, son.getUTCDate())).padStart(2, '0')}`;
}

export const seviye = (sinif = '') => /^\d+/.exec(sinif)?.[0] ?? 'Mezun';
/** Kendisi 18 yaşını doldurmuş olabilir. */
export const yetiskinOlabilir = (sinif = '') => ['12', 'Mezun'].includes(seviye(sinif));

/** Sınava gireceği yıl. Eylülde sınıf atlar. */
export function sinavYili(sinif: string, bugun: string) {
  const [y, a] = bugun.split('-').map(Number);
  const s = seviye(sinif);
  return y + (a >= 9 ? 1 : 0) + (s === 'Mezun' ? 0 : Math.max(0, (Number(s) <= 8 ? 8 : 12) - Number(s)));
}

export function programAdi(sinif: string, bugun: string) {
  const yil = sinavYili(sinif, bugun);
  const lgs = Number(seviye(sinif)) <= 8;
  return `${yil <= 2027 ? (lgs ? '2018 programı' : 'Önceki program') : 'Maarif Modeli'}, ${yil} ${lgs ? 'LGS' : 'YKS'}`;
}

/** Hesap kapalıysa verilerini silmek için sorulacak gün: sınavdan 6 ay sonra. */
export const silmeGunu = (h: YonetimHesabi, bugun: string) => `${sinavYili(h.sinif ?? '', bugun)}-12-13`;

export const bul = (v: YonetimVerisi, id?: string) => v.hesaplar.find((h) => h.id === id);
export const velisi = (v: YonetimVerisi, id: string) => v.hesaplar.find((h) => h.tur === 'veli' && (h.ogr === id || h.ogrler?.includes(id)));
/** Öğrenci alabilecek koçlar. */
export const koclar = (v: YonetimVerisi) => v.hesaplar.filter((h) => h.koc && !h.kapali && !h.davet);
export const ogrencileri = (v: YonetimVerisi, id: string) => v.hesaplar.filter((h) => h.tur === 'ogrenci' && h.kocu === id && !h.kapali);
export const tekYonetici = (v: YonetimVerisi) => v.hesaplar.filter((h) => h.tur === 'yonetici' && !h.kapali && !h.davet).length < 2;
export const kayitli = (v: YonetimVerisi, paket: string) => v.hesaplar.filter((h) => !h.kapali && h.kayit?.paket === paket).length;
export const donusGunu = (v: YonetimVerisi, i: BilgiIstegi) => isGunuEkle(i.geldi, AYAR.donusIsGunu, v.tatiller);

const gecerli = (t: Teklif | undefined, paket: string, bugun: string) => (t?.paket === paket && t.son >= bugun ? t : undefined);

/** Bilgi isteyene yazılacak fiyat. Süresi dolmamış daha düşük söz korunur. */
export function teklifKur(v: YonetimVerisi, i: BilgiIstegi, paket: string): Teklif & { korunan?: boolean } {
  const k = yayindaki(v, paket);
  const eski = gecerli(i.teklif, paket, v.tarih);
  return eski && eski.fiyat < k.fiyat ? { ...eski, korunan: true } : { paket, ad: k.ad, fiyat: k.fiyat, son: gunEkle(v.tarih, AYAR.teklifGun) };
}

/** Yenileme yazısındaki fiyat. Tarihli zamdan önce yenileyen bugünkü fiyatı öder. */
export function yenilemeTeklifi(v: YonetimVerisi, h: YonetimHesabi, paket: string): Teklif {
  const k = yayindaki(v, paket);
  const bit = h.kayit?.bit ?? gunEkle(v.tarih, AYAR.teklifGun);
  return { paket, ad: k.ad, fiyat: gecerli(h.teklif, paket, v.tarih)?.fiyat ?? k.fiyat, son: k.ileri && k.ileri.tarih <= bit ? gunEkle(k.ileri.tarih, -1) : bit };
}

/** Yeni kaydın kilitlenecek hâli. Eski kayıt bitmediyse onun bitişinden başlar. */
export function yeniKayit(v: YonetimVerisi, paket: string, teklif?: Teklif, bitis?: string): PaketKaydi {
  const k = yayindaki(v, paket);
  const bas = bitis && bitis > v.tarih ? bitis : v.tarih;
  return { paket, ad: k.ad, ucret: gecerli(teklif, paket, v.tarih)?.fiyat ?? k.fiyat, bas, bit: ayEkle(bas, k.ay), iade: k.iade };
}
const yayindaki = (v: YonetimVerisi, id: string) => v.paketler.find((k) => k.id === id && k.yayin) ?? red('Önce paketi seç.');

/** Kapanış günü ve öğrenciye gidecek yazı. Kayıt bitmeden "Kayıt bitti" ile kapanmaz. */
export function kapanis(h: YonetimHesabi, neden: KapatmaNedeni, bugun: string) {
  const iste = ' Bilgilerini almak istersen o günden önce Bugün ekranının altındaki “Bilgilerim” bölümünden iste.';
  const enErken = gunEkle(bugun, AYAR.kapanisHaberi);
  const bit = (h.sonraki ?? h.kayit)?.bit ?? '';
  return {
    'Veli istedi': { gun: gunEkle(bugun, 1), yazi: 'Velinin isteğiyle koçluk kaydın kapanıyor.' + iste },
    'Kayıt bitti': { gun: bit > enErken ? bit : enErken, yazi: 'Koçluk kaydın bitiyor, hesabın o gün kapanacak.' + iste },
    Güvenlik: { gun: bugun, yazi: 'Hesabını korumak için girişini durdurduk. Koçun seni arayacak.' },
    'Yanlış açıldı': { gun: bugun, yazi: 'Bu hesap yanlışlıkla açılmıştı, kapattık. Bir şey yapman gerekmiyor.' },
  }[neden];
}

export const temizTel = (s = '') => {
  const n = s.replace(/[\s()+-]/g, '').replace(/^(90|0)?(?=5\d{9}$)/, '0');
  return /^05\d{9}$/.test(n) ? n : '';
};

function kullaniciAdiUret(v: YonetimVerisi, ad: string, sinif: string) {
  const p = kullaniciAdiDuzelt(ad).replace(/[^a-z ]/g, '').split(' ').filter(Boolean);
  const temel = (p.length > 1 ? `${p.slice(0, -1).join('')}.${p.at(-1)![0]}` : p[0] ?? 'ogrenci') + String(sinavYili(sinif, v.tarih)).slice(2);
  let kul = temel;
  for (let i = 2; v.hesaplar.some((h) => h.kul === kul); i++) kul = `${temel}-${i}`;
  return kul;
}

/** Fiyatı selamlamaya yazıp kişiye özel fiyat vermek engellenir. */
export const fiyatVar = (s: string) => /\d[\d. ]*(tl|₺|lira|bin)|%\s*\d|indirim|özel fiyat/i.test(s);

export function paketUyarisi(k: PaketAlani) {
  const s = kucuk(`${k.ad} ${k.icerik} ${k.iade}`);
  if (/garanti|kesin kazan/.test(s)) return { engel: true, metin: 'Net ya da başarı garantisi yazılamaz. Bu sözü çıkar.' };
  if (/terapi|tedavi|psikolog/.test(s)) return { engel: false, metin: 'Koçluk, psikolojik tedavi yerine geçmez. Bu sözü bir daha düşün.' };
  return null;
}

/** Yayınlamaya engel olan ilk eksik. */
export function paketEksigi(k: PaketAlani) {
  if (paketUyarisi(k)?.engel) return 'Garanti sözünü çıkarmadan yayınlanamaz.';
  const eksik = !k.ad.trim() ? 'paketin adı' : !k.fiyat ? 'fiyat' : !k.ay ? 'süre' : !k.gorusme ? 'görüşme sayısı' : !k.icerik.trim() ? 'neler dahil' : !k.iade.trim() ? 'iptal ve iade koşulu' : '';
  return eksik && `Yayınlamak için eksik: ${eksik}.`;
}

export const paketAlani = (k: PaketAlani): PaketAlani => ({ ad: k.ad, fiyat: k.fiyat, ay: k.ay, gorusme: k.gorusme, icerik: k.icerik, iade: k.iade, gor: k.gor });
/** Süresi dolmamış yazılı sözler. */
export const acikTeklifler = (v: YonetimVerisi, paket: string) =>
  [...v.istekler.filter((i) => i.durum !== 'Kapandı'), ...v.hesaplar].flatMap((x) => gecerli(x.teklif, paket, v.tarih) ?? []);

export const sayilar = (s: KuralSurumu): KuralSayilari => ({ oran: s.oran, sure: s.sure.map((x) => x.dakika), soru: s.dersler.map((x) => x.soru), katsayi: s.dersler.map((x) => x.katsayi) });

/** Değişen sayılar: [ad, eski, yeni] */
export function farklar(s: KuralSurumu, y: KuralSayilari): [string, number, number][] {
  const hepsi: [string, number, number | undefined][] = [
    ...s.sure.map((x, i): [string, number, number] => [`${x.ad}, dakika`, x.dakika, y.sure[i]]),
    ['Yanlış kuralı', s.oran, y.oran],
    ...s.dersler.flatMap((x, i): [string, number, number | undefined][] => [[`${x.ad}, soru`, x.soru, y.soru[i]], ...(x.katsayi ? [[`${x.ad}, katsayı`, x.katsayi, y.katsayi[i]] as [string, number, number | undefined]] : [])]),
  ];
  return hepsi.map(([ad, a, b]): [string, number, number] => [ad, a, b || 0]).filter(([, a, b]) => a !== b);
}

const sayilariYaz = (s: KuralSurumu, y: KuralSayilari): KuralSurumu => ({
  ...s,
  oran: y.oran,
  sure: s.sure.map((x, i) => ({ ...x, dakika: y.sure[i] })),
  dersler: s.dersler.map((x, i) => ({ ...x, soru: y.soru[i], ...(x.katsayi ? { katsayi: y.katsayi[i] } : {}) })),
});

/** Yetki ve kalıcı silme her seferinde, girişi ya da fiyatı değiştiren iş 10 dakikada bir kod ister. */
export function kodGerekir(v: YonetimVerisi, is: YonetimIsi): 'her' | 'on' | null {
  const calisan = 'id' in is && ['koc', 'yonetici'].includes(bul(v, is.id)?.tur ?? '');
  if (is.tur === 'veriSil' || is.tur === 'copSil') return 'her';
  if (is.tur === 'hesapAc') return is.hesap.tur === 'koc' || is.hesap.tur === 'yonetici' ? 'her' : null;
  if (is.tur === 'yenidenAc') return calisan ? 'her' : null;
  if (is.tur === 'kes') return bul(v, is.id)?.tur === 'yonetici' ? 'her' : null;
  return is.tur === 'girisYenile' || is.tur === 'paketYayinla' ? 'on' : null;
}

export interface Ortam {
  saat: string;
  /** Tahmin edilemeyen bağlantı parçası. */
  rastgele: () => string;
  /** Kurumun verdiği 6 haneli giriş kodu. */
  kod: () => string;
}

/** Hesapla ilgili bir satırı işlem kaydına ekler. */
export const kayitEkle = (v: YonetimVerisi, saat: string, hesap: string, yazi: string): YonetimVerisi => ({ ...v, kayit: [{ gun: v.tarih, saat, kim: `${bul(v, v.ben)!.ad}, yönetici`, tur: 'Hesap', yazi, hesap }, ...v.kayit] });

/** İşi uygular. Uymayan iş KuralHatasi verir, veri değişmez. */
export function yonet(v: YonetimVerisi, is: YonetimIsi, { saat, rastgele, kod }: Ortam): { veri: YonetimVerisi; sonuc: YonetimSonucu } {
  const bugun = v.tarih;
  const gun = (t: string) => gunYaz(t, bugun);
  const giris = () => `davet/${rastgele()}`;
  const bitir = (fark: Partial<YonetimVerisi>, sonuc: YonetimSonucu, tur: IslemKaydi['tur'], yazi: string, hesap?: string) => ({
    veri: { ...v, ...fark, kayit: [{ gun: bugun, saat, kim: `${bul(v, v.ben)!.ad}, yönetici`, tur, yazi, hesap }, ...v.kayit] },
    sonuc,
  });
  const h = 'id' in is ? bul(v, is.id) : undefined;
  const hesapYaz = (id: string, f: Partial<YonetimHesabi>, l = v.hesaplar) => l.map((x) => (x.id === id ? { ...x, ...f } : x));
  const hesap = () => h ?? red('Bu hesap artık yok.');
  const paket = () => v.paketler.find((k) => 'id' in is && k.id === is.id) ?? red('Bu paket artık yok.');
  const paketYaz = (id: string, f: Partial<Paket>) => ({ paketler: v.paketler.map((k) => (k.id === id ? { ...k, ...f } : k)) });
  const istek = () => v.istekler.find((i) => 'id' in is && i.id === is.id) ?? red('Bu istek artık yok.');
  const istekYaz = (id: string, f: Partial<BilgiIstegi>) => ({ istekler: v.istekler.map((i) => (i.id === id ? { ...i, ...f } : i)) });
  const unite = () => v.uniteler.find((u) => 'id' in is && u.id === is.id) ?? red('Bu ünite artık yok.');
  const uniteYaz = (id: string, f: Partial<Unite>) => ({ uniteler: v.uniteler.map((u) => (u.id === id ? { ...u, ...f } : u)) });

  switch (is.tur) {
    case 'veliArama': return red('Bu iş sunucuda yapılır.');
    case 'talepBitir': {
      const t = v.talepler.find((x) => x.id === is.id) ?? red('Bu istek artık beklemiyor.');
      return bitir({ talepler: v.talepler.filter((x) => x !== t) }, { mesaj: 'Yanıtlandı olarak kaydedildi.' }, 'Hesap', t.tur === 'silme' ? 'silme isteği yanıtlandı' : 'bilgi isteği yanıtlandı', t.ogr);
    }
    case 'dosyaAc':
      return bitir({}, { mesaj: '' }, 'Hesap', 'dosyası açıldı', hesap().id);
    case 'baglanti': {
      const x = hesap();
      if (x.kapali) red('Hesap kapalı. Önce yeniden aç.');
      return bitir({ hesaplar: hesapYaz(x.id, { girisIstegi: undefined, ...(x.tur === 'ogrenci' && { girisKodu: 'bekliyor' }) }) }, { mesaj: 'Bağlantı üretildi.', link: giris() }, 'Hesap', 'yeni giriş bağlantısı', x.id);
    }
    case 'ogrenciKodu': {
      const x = hesap();
      if (!x.girisKodu) red(`Önce ${x.tur === 'veli' ? 'veliye' : 'öğrenciye'} giriş bağlantısı gitmeli.`);
      if (x.tur === 'veli') return bitir({ hesaplar: hesapYaz(x.id, { girisKodu: 'verildi' }) }, { mesaj: 'Kod hazır.', kod: kod() }, 'Hesap', 'numarası arandı, giriş kodu verildi', x.id);
      if (is.nasil === 'veli' && !velisi(v, x.id)?.tel) red('Velisinin kayıtlı numarası yok. Kodu yüz yüze ver.');
      return bitir({ hesaplar: hesapYaz(x.id, { girisKodu: 'verildi' }) }, { mesaj: 'Kod hazır.', kod: kod() }, 'Hesap', `giriş kodu verildi, ${is.nasil === 'veli' ? 'velisinin numarasından' : 'yüz yüze'}`, x.id);
    }
    case 'telYaz': {
      const tel = temizTel(is.tel) || red('Telefonunu 05 ile başlayan 11 rakamla yaz.');
      if (tel === hesap().tel) red('Kayıtlı numarası zaten bu.');
      return bitir({ hesaplar: hesapYaz(hesap().id, { tel, eskiTel: hesap().tel, ayniTel: v.hesaplar.find((y) => y.tel === tel && !y.kapali)?.ad }) }, { mesaj: 'Numara değişti.' }, 'Hesap', 'telefon numarası değişti', is.id);
    }
    case 'girisYenile':
      return bitir({ hesaplar: hesapYaz(hesap().id, { girisBekler: false }) }, { mesaj: 'Bağlantı üretildi.', link: giris() }, 'Hesap', 'girişi yenilendi, eski oturumları kapandı', is.id);
    case 'oturumKapat':
      return bitir({}, { mesaj: 'Kapatıldı.' }, 'Hesap', 'oturumlar kapatıldı', hesap().id);

    case 'tatilEkle': {
      const ad = is.ad.trim();
      if (!is.gun || is.gun < bugun) red('Bugünden sonraki bir gün seç.');
      if (!ad) red('Tatilin adını yaz.');
      return bitir({ tatilListesi: [...v.tatilListesi.filter((t) => t.gun !== is.gun), { gun: is.gun, ad }].sort((a, b) => a.gun.localeCompare(b.gun)), tatiller: [...new Set([...v.tatiller, is.gun])] }, { mesaj: `${gun(is.gun)} tatil.` }, 'Ayar', `${gun(is.gun)} tatil: ${ad}`);
    }
    case 'tatilSil':
      return bitir({ tatilListesi: v.tatilListesi.filter((t) => t.gun !== is.gun), tatiller: v.tatiller.filter((t) => t !== is.gun) }, { mesaj: `${gun(is.gun)} artık tatil değil.` }, 'Ayar', `${gun(is.gun)} tatil olmaktan çıktı`);
    case 'sorumluSec': {
      const x = is.id ? hesap() : undefined;
      if (x && (x.tur !== 'yonetici' || x.kapali || x.davet)) red('Yalnız girişi açık bir yönetici seçilir.');
      return bitir({ sorumlu: x?.id }, { mesaj: x ? `Sorumlu: ${x.ad}.` : 'Sorumlu kaldırıldı.' }, 'Ayar', x ? `Koç izindeyken sorumlu: ${x.ad}` : 'Koç izindeyken sorumlu kaldırıldı');
    }

    case 'hesapAc':
      return hesapAc(is.hesap);
    case 'davetIptal': {
      const x = hesap();
      const geri = x.eskiKapali;
      return bitir(
        { hesaplar: geri ? hesapYaz(x.id, { davet: false, koc: false, kapali: geri, eskiKapali: undefined }) : v.hesaplar.filter((y) => y.id !== x.id && y.ogr !== x.id) },
        { mesaj: `Davet iptal edildi.${geri ? ' Hesap yine kapalı.' : ''}`, geriAlinir: true }, 'Hesap', 'davet iptal edildi', x.id,
      );
    }

    case 'kocSec': {
      const k = koclar(v).find((x) => x.id === is.koc) ?? red('Önce bir koç seç.');
      return bitir({ hesaplar: hesapYaz(hesap().id, { kocu: k.id, gecici: false }) }, { mesaj: `${hesap().ad}: koçu ${k.ad}.`, geriAlinir: true }, 'Hesap', `koçu ${k.ad} oldu`, is.id);
    }
    case 'yenilemeYazildi':
      return bitir({ hesaplar: hesapYaz(hesap().id, { teklif: yenilemeTeklifi(v, hesap(), is.paket) }) }, { mesaj: 'Kaydedildi. Veli “evet” derse öğrencinin hesabında “Kaydı yenile”ye bas.', geriAlinir: true }, 'Fiyat', 'yenileme yazısı veliye gönderildi', is.id);
    case 'kayitYenile': {
      const x = hesap();
      const y = yeniKayit(v, is.paket, x.teklif, (x.sonraki ?? x.kayit)?.bit);
      const suren = x.kayit && x.kayit.bit > bugun;
      return bitir(
        { hesaplar: hesapYaz(x.id, { ...(suren ? { sonraki: y } : { kayit: y }), teklif: undefined, ...(x.neden === 'Kayıt bitti' ? { kapanacak: undefined, neden: undefined } : {}) }) },
        { mesaj: `Kaydedildi. Yeni bitiş: ${gun(y.bit)}.`, geriAlinir: true }, 'Hesap', `kaydı ${gun(y.bit)} gününe uzadı`, x.id,
      );
    }

    case 'kapat': {
      const x = hesap();
      if (x.tur !== 'ogrenci') red(x.tur === 'yonetici' && tekYonetici(v) ? 'Önce başka bir yönetici ekle. Son yönetici kapatılamaz.' : 'Bu hesap buradan kapatılmaz.');
      const { gun: g } = kapanis(x, is.neden, bugun) ?? red('Önce nedeni seç.');
      return g === bugun
        ? bitir({ hesaplar: birlikte(x.id, { kapali: bugun, kapanacak: undefined, neden: is.neden }) }, { mesaj: `${x.ad}: hesabı kapandı.`, geriAlinir: true }, 'Hesap', `hesabı kapatıldı, neden: ${is.neden}`, x.id)
        : bitir({ hesaplar: hesapYaz(x.id, { kapanacak: g, neden: is.neden }) }, { mesaj: `${x.ad}: ${gun(g)} günü kapanacak.`, geriAlinir: true }, 'Hesap', `${gun(g)} günü kapanacak, neden: ${is.neden}`, x.id);
    }
    case 'kapatmaIptal':
      return bitir({ hesaplar: hesapYaz(hesap().id, { kapanacak: undefined, neden: undefined }) }, { mesaj: 'Hesap açık kalacak. Öğrenciye ve veliye haber gider.', geriAlinir: true }, 'Hesap', 'kapatma iptal edildi', is.id);
    case 'yenidenAc': {
      const x = hesap();
      if (x.tur !== 'ogrenci') return bitir({ hesaplar: hesapYaz(x.id, { kapali: undefined, koc: true, davet: true, eskiKapali: x.kapali }) }, { mesaj: `${x.ad}: yeni giriş kurunca açılır.`, link: giris() }, 'Hesap', 'hesabı yeniden açıldı', x.id);
      // Koçu bu arada ayrıldıysa açıkta kalmaz.
      const kocsuz = !koclar(v).some((k) => k.id === x.kocu);
      return bitir(
        { hesaplar: birlikte(x.id, { kapali: undefined, neden: undefined }).map((y) => (y.id === x.id && kocsuz ? { ...y, kocu: v.ben, gecici: true } : y)) },
        { mesaj: `${x.ad} ve velisi yeniden girebilir.${kocsuz ? ' Koçu ayrılmıştı, geçici olarak sensin.' : ''}`, geriAlinir: true }, 'Hesap', 'hesabı yeniden açıldı', x.id,
      );
    }

    case 'ayir': {
      const x = hesap();
      const l = ogrencileri(v, x.id);
      const kalan = l.filter((o) => is.yeni[o.id] === x.id || !koclar(v).some((k) => k.id === is.yeni[o.id])).length;
      if (x.tur !== 'koc') red('Yalnız koç ayrılabilir.');
      if (kalan) red(`${kalan} öğrencinin koçu seçilmedi.`);
      return bitir(
        { hesaplar: v.hesaplar.map((o) => (o.id === x.id ? { ...o, ...AYRILDI, kapali: bugun } : l.includes(o) ? { ...o, kocu: is.yeni[o.id], gecici: false } : o)) },
        { mesaj: `${x.ad} ayrıldı${l.length ? ', öğrencileri geçti' : ''}.`, geriAlinir: true }, 'Hesap', `ayrıldı, ${l.length} öğrencisi devredildi`, x.id,
      );
    }
    case 'kes': {
      const x = hesap();
      if (x.id === v.ben) red('Kendi erişimini kesemezsin.');
      return bitir(
        {
          hesaplar: v.hesaplar.map((o) => (o.id === x.id ? { ...o, ...AYRILDI, kapali: bugun } : o.tur === 'ogrenci' && o.kocu === x.id && !o.kapali ? { ...o, kocu: v.ben, gecici: true } : o)),
          uniteler: v.uniteler.map((u) => (u.gonder?.kim === x.ad ? { ...u, gonder: undefined } : u)),
        },
        { mesaj: `${x.ad}: erişimi kesildi.` }, 'Hesap', 'erişimi hemen kesildi', x.id,
      );
    }

    case 'veriSil': {
      const x = hesap();
      const kendi = is.kim === 'kendi';
      if (kendi && !yetiskinOlabilir(x.sinif)) red('Bu sınıfta isteği yalnız velisi verebilir.');
      if (!kendi && !velisi(v, x.id)) red('Önce velisinin hesabını ekle.');
      if (!is.dogrulandi) red('Önce isteği doğrula.');
      if (!kendi && !is.haber) red('Önce öğrenciye haber ver.');
      if (kucuk(is.ad) !== kucuk(x.ad)) red(`Ad aynı değil: ${x.ad}`);
      return bitir(
        { hesaplar: v.hesaplar.filter((o) => o.id !== x.id && o.ogr !== x.id), uniteler: v.uniteler.map((u) => ({ ...u, plan: u.plan.filter((p) => p !== x.id) })) },
        { mesaj: 'Silindi.' }, 'Hesap', `${kendi ? 'kendi' : 'veli'} isteğiyle kalıcı silindi`, x.id,
      );
    }

    case 'paketTaslak': {
      const alan = paketAlani(is.alan);
      if (!alan.ad.trim()) red('En azından paketin adını yaz.');
      const eski = v.paketler.find((k) => k.id === is.id);
      const fark = !eski ? { paketler: [...v.paketler, { ...alan, id: rastgele(), yayin: false }] } : paketYaz(eski.id, eski.yayin ? { taslak: alan } : alan);
      return bitir(fark, { mesaj: 'Taslak kaydedildi. Ziyaretçi görmez.', geriAlinir: true }, 'Fiyat', `${alan.ad.trim()}: taslak kaydedildi`);
    }
    case 'paketYayinla': {
      const alan = paketAlani(is.alan);
      const eksik = paketEksigi(alan);
      if (eksik) red(eksik);
      const eski = v.paketler.find((k) => k.id === is.id);
      const yay = eski?.yayin ? eski : undefined;
      const degisti = yay && yay.fiyat !== alan.fiyat;
      const ileri = degisti && is.gun ? { fiyat: alan.fiyat, tarih: is.gun } : undefined;
      if (is.gun && is.gun <= bugun) red('En erken yarını seç.');
      const yeni: Paket = {
        ...alan,
        id: eski?.id ?? rastgele(),
        yayin: true,
        // Kapatılan bağlantı yeniden açılınca eskisi çalışmaz.
        link: alan.gor === 'baglanti' ? (yay?.gor === 'baglanti' && yay.link) || rastgele() : undefined,
        beri: yay && (ileri || !degisti) ? yay.beri : bugun,
        fiyat: ileri ? yay!.fiyat : alan.fiyat,
        ileri: ileri ?? (degisti ? undefined : eski?.ileri),
      };
      const ne = ileri ? `${gun(ileri.tarih)} günü ${tl(ileri.fiyat)} olacak` : degisti ? `${tl(yay.fiyat)} yerine ${tl(alan.fiyat)}` : 'yayınlandı';
      return bitir({ paketler: eski ? v.paketler.map((k) => (k === eski ? yeni : k)) : [...v.paketler, yeni] }, { mesaj: ileri ? `${gun(ileri.tarih)} günü ${tl(ileri.fiyat)} olacak.` : 'Yayınlandı.', geriAlinir: true }, 'Fiyat', `${alan.ad}: ${ne}. Fiyatı görenler: ${GOREN[alan.gor]}`);
    }
    case 'paketSira': {
      const i = v.paketler.indexOf(paket());
      const l = [...v.paketler];
      const [k] = l.splice(i, 1);
      l.splice(Math.max(0, i + is.yon), 0, k);
      return bitir({ paketler: l }, { mesaj: 'Sırası değişti.', geriAlinir: true }, 'Fiyat', `${k.ad}: sırası değişti`);
    }
    case 'taslakSil':
      return bitir(paketYaz(paket().id, { taslak: undefined }), { mesaj: 'Taslak silindi. Yayındaki hâli duruyor.', geriAlinir: true }, 'Fiyat', `${paket().ad}: taslak silindi`);
    case 'ileriIptal':
      return bitir(paketYaz(paket().id, { ileri: undefined }), { mesaj: `İptal edildi. Fiyat ${tl(paket().fiyat)} kalacak.`, geriAlinir: true }, 'Fiyat', `${paket().ad}: tarihli fiyat iptal edildi`);
    case 'paketAt': {
      const n = kayitli(v, paket().id);
      return bitir({ paketler: v.paketler.filter((k) => k.id !== is.id), cop: [{ gun: bugun, paket: paket() }, ...v.cop] }, { mesaj: `Çöp kutusuna gitti.${n ? ` Kayıtlı ${n} öğrenci etkilenmez.` : ''}`, geriAlinir: true }, 'Fiyat', `${paket().ad}: çöp kutusuna atıldı`);
    }
    case 'copGeri': {
      const c = v.cop.find((x) => x.paket.id === is.id) ?? red('Bu kayıt artık yok.');
      const { link: _, ileri: __, ...k } = c.paket;
      return bitir({ cop: v.cop.filter((x) => x !== c), paketler: [...v.paketler, { ...k, yayin: false, gor: 'kapali' }] }, { mesaj: `${k.ad} taslak olarak döndü.`, geriAlinir: true }, 'Fiyat', `${k.ad}: çöp kutusundan alındı`);
    }
    case 'copSil': {
      const c = v.cop.find((x) => x.paket.id === is.id) ?? red('Bu kayıt artık yok.');
      if (kucuk(is.ad) !== kucuk(c.paket.ad)) red(`Ad aynı değil: ${c.paket.ad}`);
      return bitir({ cop: v.cop.filter((x) => x !== c) }, { mesaj: 'Kalıcı olarak silindi.' }, 'Fiyat', `${c.paket.ad}: kalıcı silindi`);
    }
    case 'fiyatlariKapat':
      return bitir({ paketler: v.paketler.map((k) => ({ ...k, gor: 'kapali', link: undefined, taslak: k.taslak && { ...k.taslak, gor: 'kapali' } })) }, { mesaj: 'Bütün fiyatlar kapandı. Eski bağlantılar da artık fiyat göstermez.', geriAlinir: true }, 'Fiyat', 'Bütün fiyatlar ziyaretçiye kapatıldı');

    case 'istekDonuldu':
      return bitir(istekYaz(istek().id, { durum: 'Dönüldü' }), { mesaj: `${istek().ad}: dönüldü.`, geriAlinir: true }, 'Fiyat', 'Bir bilgi isteğine dönüldü');
    case 'istekKapat':
      return bitir(istekYaz(istek().id, { durum: 'Kapandı' }), { mesaj: 'İstek kapandı.', geriAlinir: true }, 'Fiyat', 'Bir bilgi isteği kapandı');
    case 'istekSil':
      return bitir({ istekler: v.istekler.filter((i) => i !== istek()) }, { mesaj: 'Silindi.' }, 'Fiyat', 'Bir bilgi isteği silindi');
    case 'teklif': {
      const { korunan: _, ...t } = teklifKur(v, istek(), is.paket);
      return bitir(istekYaz(istek().id, { durum: 'Dönüldü', teklif: t }), { mesaj: `Kaydedildi. Fiyat ${gun(t.son)} gününe kadar bu kişi için değişmez.`, geriAlinir: true }, 'Fiyat', `Bir bilgi isteğine ${tl(t.fiyat)} yazılı fiyat verildi`);
    }

    case 'uniteGonder': {
      const kim = is.kim.trim();
      if (kim.length < 3) red('Önce öğretmeni seç ya da adını yaz.');
      return bitir(uniteYaz(unite().id, { gonder: { kim, gun: bugun, link: rastgele() } }), { mesaj: `Bağlantı hazır. ${kim} onaylayınca yayınlanır.`, geriAlinir: true }, 'Konu', `${unite().ad}: onay için öğretmene gönderildi`);
    }
    case 'uniteVazgec':
      return bitir(uniteYaz(unite().id, { gonder: undefined }), { mesaj: 'Eski bağlantı kapandı.' }, 'Konu', `${unite().ad}: onaylayan değişecek`);
    case 'uniteKaldir': {
      const n = plandakiler(v, unite()).length;
      return bitir(uniteYaz(unite().id, { onay: undefined, gonder: undefined }), { mesaj: `Kaldırıldı.${n ? ' Öğrencilere ve koçlarına haber gider.' : ''}`, geriAlinir: true }, 'Konu', `${unite().ad}: yayından kaldırıldı`);
    }
    case 'konuYeniden': {
      const u = unite();
      const kim = u.onay?.kim ?? red('Önce üniteyi onaylayan olmalı.');
      return bitir(uniteYaz(u.id, { gonder: { kim, gun: bugun, link: rastgele() }, konular: u.konular.map((k) => (k.ayri ? { ...k, yeniden: bugun } : k)) }), { mesaj: `${kim} için bağlantı hazır.`, geriAlinir: true }, 'Konu', `${u.ad}: ayrılan konu yeniden gönderildi`);
    }

    case 'kuralKesinlestir': {
      const k = v.kurallar.find((x) => x.id === is.id) ?? red('Bu kural artık yok.');
      const s = k.surumler.at(-1)!;
      const f = farklar(s, is.sayilar);
      if (f.some(([, , yeni]) => !yeni)) red('Boş ya da sıfır bırakma.');
      if (k.durum === 'kesin' && !f.length) red('Henüz bir sayı değişmedi.');
      if (!is.kaynak.trim()) red('Kılavuzun adını ya da bağlantısını yaz.');
      const yeni = { ...sayilariYaz(s, is.sayilar), no: s.no + (f.length || !s.no ? 1 : 0), deneme: f.length ? 0 : s.deneme };
      const surumler = f.length && s.deneme ? [...k.surumler, yeni] : [...k.surumler.slice(0, -1), yeni];
      return bitir(
        { kurallar: v.kurallar.map((x) => (x === k ? { ...k, durum: 'kesin', kaynak: is.kaynak.trim(), surumler } : x)) },
        { mesaj: f.length ? `Yeni sürüm açıldı.${s.deneme ? ` Eski ${s.deneme} deneme değişmedi.` : ''}` : 'Kural kesinleşti.', geriAlinir: true }, 'Şablon', `${k.ad}: ${f.length ? 'yeni sürüm açıldı' : 'kural kesinleşti'}`,
      );
    }
    case 'kuralDuzelt': {
      const k = v.kurallar.find((x) => x.id === is.id) ?? red('Bu kural artık yok.');
      const s = k.surumler.find((x) => x.no === is.surum) ?? red('Bu sürüm artık yok.');
      const f = farklar(s, is.sayilar);
      if (!f.length) red('Henüz bir sayı değişmedi.');
      if (f.some(([, , yeni]) => !yeni)) red('Boş ya da sıfır bırakma.');
      if (!is.neden) red('Önce nedeni seç.');
      // Net yalnız yanlış kuralına bağlıdır.
      const ne = s.oran !== is.sayilar.oran ? `${s.deneme} denemenin neti yeniden hesaplandı` : 'netler değişmedi';
      return bitir({ kurallar: v.kurallar.map((x) => (x === k ? { ...k, surumler: k.surumler.map((y) => (y === s ? sayilariYaz(s, is.sayilar) : y)) } : x)) }, { mesaj: `Düzeltildi, ${ne}.`, geriAlinir: true }, 'Şablon', `${k.ad}: giriş hatası düzeltildi (${kucuk(is.neden)}), ${ne}`);
    }
    case 'geriAl':
      return red('Geri alınacak bir iş yok.');
  }

  /** Veli hesabı öğrencinin hesabıyla açılıp kapanır. */
  function birlikte(id: string, f: Partial<YonetimHesabi>) {
    return v.hesaplar.map((x) => (x.id === id ? { ...x, ...f } : x.ogr === id ? { ...x, kapali: f.kapali } : x));
  }

  function hesapAc(f: YeniHesap) {
    const ad = f.ad.trim().replace(/\s+/g, ' ');
    const tel = temizTel(f.tel);
    const veliTel = temizTel(f.veliTel);
    const veliAd = f.veliAd?.trim();
    const veliBos = !veliAd && !f.veliTel?.trim();
    const i = v.istekler.find((x) => x.id === f.istek);
    if (ad.length < 3) red('Adını yaz.');
    if (f.tur === 'ogrenci') {
      if (!f.sinif) red('Sınıfını seç.');
      if (!koclar(v).some((k) => k.id === f.kocu)) red('Koçunu seç.');
      if (f.paket === undefined) red('Paketini seç ya da “Sonra seç” de.');
      if (!(yetiskinOlabilir(f.sinif) && veliBos) && ((veliAd ?? '').length < 2 || !veliTel)) red('Velisinin adını ve 11 haneli telefonunu yaz.');
    } else {
      if (f.tur === 'veli' && !v.hesaplar.some((x) => x.id === f.ogr && x.tur === 'ogrenci')) red('Öğrencisini seç.');
      if (f.tur !== 'veli' && !f.brans?.trim()) red('Branşını yaz.');
      if (!tel) red('Telefonunu 05 ile başlayan 11 rakamla yaz.');
    }
    const id = rastgele();
    const sinif = f.sinif === 'Mezun' ? 'Mezun' : `${f.sinif}. sınıf`;
    const yeni: YonetimHesabi[] =
      f.tur === 'ogrenci'
        ? [
            { id, tur: 'ogrenci', ad, davet: true, sinif, kocu: f.kocu, kul: kullaniciAdiUret(v, ad, sinif), girisKodu: veliBos ? 'bekliyor' as const : undefined, kayit: f.paket ? yeniKayit(v, f.paket, i?.teklif) : undefined },
            ...(veliBos ? [] : [{ id: rastgele(), tur: 'veli' as const, ad: veliAd!, tel: veliTel, ogr: id, davet: true }]),
          ]
        : f.tur === 'veli'
          ? [{ id, tur: 'veli', ad, tel, ogr: f.ogr, davet: true }]
          : [{ id, tur: f.tur, ad, tel, brans: f.brans!.trim(), koc: f.tur === 'koc', davet: true }];
    return bitir(
      { hesaplar: [...v.hesaplar, ...yeni], ...(i ? istekYaz(i.id, { durum: 'Kapandı' }) : {}) },
      { mesaj: 'Hesap açıldı.', id, kul: yeni[0].kul, ...(yeni.length > 1 ? { veliLink: giris() } : { link: giris() }), ...(yeni.some((x) => x.tur === 'veli') && { veliKod: kod() }) }, 'Hesap', `${TUR_ADI[f.tur].toLocaleLowerCase('tr')} hesabı açıldı`, id,
    );
  }
}

/** Ayrılan ya da erişimi kesilen koç. */
const AYRILDI = { koc: false, girisBekler: false };
export const TUR_ADI = { yonetici: 'Yönetici', koc: 'Koç', ogrenci: 'Öğrenci', veli: 'Veli' };
export const GOREN = { kapali: 'Kapalı', baglanti: 'Bağlantısı olan', herkes: 'Herkes' };
export const plandakiler = (v: YonetimVerisi, u: Unite) => u.plan.flatMap((id) => bul(v, id) ?? []).filter((h) => !h.kapali);

/** Geri almak kaydı silmez, yeni satır ekler. */
export function geriAl(simdiki: YonetimVerisi, once: YonetimVerisi, saat: string): YonetimVerisi {
  const son = simdiki.kayit[0];
  return { ...once, kayit: [{ ...son, saat, yazi: `${son.yazi}, geri alındı` }, ...simdiki.kayit] };
}

export type YonetimSatiri = { id: string; ad: string; not: string; dugme: string; ac: 'giris' | 'baglanti' | 'koc' | 'yenile' | 'unite' | 'istekler' | 'arama' | 'kod' | 'hesap' | 'talep' };

/** Bugün seni bekleyenler, önem sırasıyla. */
export function isler(v: YonetimVerisi): YonetimSatiri[] {
  const bugun = v.tarih;
  const acik = v.hesaplar.filter((h) => !h.kapali);
  const yeni = v.istekler.filter((i) => i.durum === 'Yeni');
  const dolan = yeni.filter((i) => donusGunu(v, i) <= bugun).length;
  const izinli = v.izinliler.filter((i) => i.bekleyen.length && (!v.sorumlu || v.sorumlu === v.ben));
  return [
    ...izinli.map((i) => ({ id: i.id, ad: `${bul(v, i.id)?.ad ?? 'Koç'} izinde, ${i.bekleyen.length} yoklamaya bakılmadı`, not: `${i.bekleyen.join(', ')}. Yanıtları sen göremezsin, öğrenciyi ya da velisini ara.`, dugme: 'Koçun hesabı', ac: 'hesap' as const })),
    ...acik.filter((h) => h.girisBekler).map((h) => ({ id: h.id, ad: `${h.ad} giriş yapamıyor`, not: 'Doğrulama telefonu yanında değil.', dugme: 'Girişini yenile', ac: 'giris' as const })),
    ...acik.flatMap((h) => {
      const x = h.arama && { dogrula: ['aranmayı bekliyor', 'Şifresini yeniledi, doğrulanacak.', 'Ara ve doğrula'], bildirim: ['şifremi ben değiştirmedim dedi', 'Yazışması kapalı. Bugün ara.', 'Ara'], istemedim: ['şifre isteği kendisinin değilmiş', 'İstek ve bağlantı kapandı.', 'Bak'] }[h.arama];
      return x ? [{ id: h.id, ad: `${h.ad}: ${x[0]}`, not: x[1], dugme: x[2], ac: 'arama' as const }] : [];
    }),
    ...acik.filter((h) => h.girisKodu === 'bekliyor').map((h) => ({ id: h.id, ad: `${h.ad}: giriş kodunu bekliyor`, not: h.tur === 'veli' ? 'Bağlantısı gitti. Numarasını arayıp kodu sen söylersin.' : 'Bağlantısı gitti. Kodu sen söylersin, koçu bilmez.', dugme: 'Kod ver', ac: 'kod' as const })),
    ...acik.filter((h) => h.girisIstegi).map((h) => ({ id: h.id, ad: `${h.ad}: giriş isteği bekliyor`, not: `${h.girisIstegi} saat oldu, koçu dönmedi.`, dugme: 'Yeni giriş bağlantısı', ac: 'baglanti' as const })),
    ...v.talepler.map((t) => ({ id: t.id, ad: `${bul(v, t.ogr)?.ad ?? 'Öğrenci'}: ${t.tur === 'silme' ? 'bilgilerinin silinmesi istendi' : 'bilgileri istendi'}`, not: `${t.isteyen} ${gunYaz(t.gun, bugun)} günü istedi. En geç ${gunYaz(t.son, bugun)} günü yanıtla.`, dugme: 'Bak', ac: 'talep' as const })),
    ...(yeni.length ? [{ id: 'istekler', ad: `${yeni.length} kişi bilgi bekliyor`, not: dolan ? `${dolan} tanesinin süresi doluyor.` : 'Süresi dolan yok.', dugme: 'Listeyi aç', ac: 'istekler' as const }] : []),
    ...acik.filter((h) => h.gecici).map((h) => ({ id: h.id, ad: `${h.ad}: koçu geçici olarak sensin`, not: 'Önceki koçu ayrıldı.', dugme: 'Koç seç', ac: 'koc' as const })),
    ...acik.filter((h) => yenilenmeli(h, bugun)).map((h) => ({ id: h.id, ad: `${h.ad}: kaydı ${gunYaz(h.kayit!.bit, bugun)} günü bitiyor`, not: 'Veliye gidecek yazı hazır.', dugme: 'Yazıyı gör', ac: 'yenile' as const })),
    ...v.uniteler.filter((u) => !u.onay && !u.gonder).map((u) => ({ id: u.id, ad: `${u.ad}: onaylayan yok`, not: `${u.ders}, ${u.konular.length} konu öğrenciye kapalı.`, dugme: 'Öğretmen seç', ac: 'unite' as const })),
    ...v.uniteler.filter((u) => u.gonder && gunFarki(u.gonder.gun, bugun) >= AYAR.onayGun).map((u) => ({ id: u.id, ad: `${u.ad}: öğretmen yanıtlamadı`, not: `${gunFarki(u.gonder!.gun, bugun)} gündür bekliyor.`, dugme: 'Bak', ac: 'unite' as const })),
    ...v.uniteler.filter((u) => u.onay && !u.gonder && u.konular.some((k) => k.ayri)).map((u) => {
      const l = u.konular.filter((k) => k.ayri);
      return { id: u.id, ad: `${u.ad}: ${l.length} konu ayrıldı`, not: `${l[0].ad}. Neden: ${l[0].ayri}.`, dugme: 'Konuya bak', ac: 'unite' as const };
    }),
  ];
}

function yenilenmeli(h: YonetimHesabi, bugun: string) {
  const k = h.kayit;
  if (!k || h.sonraki || h.kapanacak || (h.teklif && h.teklif.son >= bugun)) return false;
  return gunFarki(bugun, k.bit) <= (gunFarki(k.bas, k.bit) <= 31 ? AYAR.aylikYenilemeGun : AYAR.yenilemeGun);
}

/** Ziyaretçiye giden paketler. link: fiyat bağlantısıyla geldiyse. */
export function acikPaketler(paketler: Paket[], link?: string): AcikPaket[] {
  const kendi = link && paketler.find((k) => k.yayin && k.gor === 'baglanti' && k.link === link);
  return (kendi ? [kendi] : paketler.filter((k) => k.yayin)).map((k) => ({
    id: k.id,
    ad: k.ad,
    ay: k.ay,
    gorusme: k.gorusme,
    icerik: k.icerik.split('\n').filter((x) => x.trim()),
    iade: k.iade,
    fiyat: k.gor === 'herkes' || k === kendi ? { tutar: k.fiyat, beri: k.beri!, ileri: k.ileri } : undefined,
  }));
}

/** Boşsa form gönderilebilir. */
export function formEksigi(f: BilgiFormu) {
  if (f.ad.trim().length < 2) return 'Adınızı yazın.';
  if (!iletisim(f.iletisim)) return 'Telefonu 05 ile başlayan 11 rakamla ya da e-postayı tam yazın.';
  return f.sinif ? '' : 'Sınıfı seçin.';
}
export function iletisim(s: string): { tel?: string; eposta?: string } | null {
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.trim())) return { eposta: s.trim() };
  const tel = temizTel(s);
  return tel ? { tel } : null;
}

/** Öğretmenin göndermeden önce tamamlaması gereken ilk şey. */
export function ogretmenEksigi(u: Pick<Unite, 'esleme' | 'kalkan' | 'konular'>, y: OgretmenYaniti) {
  for (const [i, k] of u.konular.entries()) {
    const c = y.konular[i] ?? {};
    if (!c.ayri && u.esleme && !c.fark) return `${k.ad} için aynı, kısmen ya da yeni seç.`;
    if (!c.ayri && u.esleme && c.fark === 'Kısmen' && (c.not ?? '').trim().length < 3) return `${k.ad} için ne değişti, kısaca yaz.`;
  }
  return u.esleme && u.kalkan && !y.kalkan ? `${u.kalkan.ad} kalktı mı, seç.` : '';
}

/** Öğretmenin yanıtı ünitenin son hâlini belirler. Hepsi ayrıldıysa ünite kapalı kalır. */
export function ogretmenOnayi(v: YonetimVerisi, link: string, y: OgretmenYaniti, saat: string): YonetimVerisi {
  const u = v.uniteler.find((x) => x.gonder?.link === link) ?? red('Bu bağlantı artık geçerli değil.');
  const eksik = ogretmenEksigi(u, y);
  if (eksik) red(eksik);
  const { kim } = u.gonder!;
  const konular: UniteKonusu[] = u.konular.map((k, i) => ({ ad: k.ad, eski: k.eski, ...(y.konular[i]?.ayri ? { ayri: y.konular[i].ayri } : { fark: y.konular[i]?.fark, not: y.konular[i]?.not?.trim() || undefined }) }));
  const n = konular.filter((k) => !k.ayri).length;
  return {
    ...v,
    uniteler: v.uniteler.map((x) => (x === u ? { ...u, konular, gonder: undefined, onay: n ? { kim, gun: v.tarih } : undefined, kalkan: u.kalkan && { ...u.kalkan, sonuc: y.kalkan } } : x)),
    kayit: [{ gun: v.tarih, saat, kim: `${kim}, ${kucuk(u.ders)} öğretmeni`, tur: 'Konu', yazi: `${u.ad}: ${n ? `${n} konu onaylandı` : 'hepsi ayrıldı'}` }, ...v.kayit],
  };
}
