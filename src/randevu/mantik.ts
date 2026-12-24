import type { BugunVerisi, KocVerisi, Randevu, RandevuAyari, RandevuVerisi, RandevuYeri } from '../servis';
import { bugunTarihi, gunEkle, haftaninGunu, uzunTarih } from '../ortak/tarih';

const DK = 60_000;

/** Yapıştırılan Meet ya da Zoom adresi. Başındaki https yoksa eklenir. null: başka bir şey yazılmış. */
export function odaAdresi(yazi: string): string | null {
  const t = yazi.trim();
  try {
    const u = new URL(/^https?:/i.test(t) ? t.replace(/^http:/i, 'https:') : `https://${t}`);
    return u.pathname.length > 1 && /^(meet\.google\.com|([\w-]+\.)*zoom\.us)$/.test(u.hostname) ? u.href : null;
  } catch {
    return null;
  }
}

export const dakika = (saat: string) => {
  const [a, b] = saat.split('.').map(Number);
  return a * 60 + b;
};
export const saatten = (dk: number) => `${String(Math.floor(dk / 60)).padStart(2, '0')}.${String(dk % 60).padStart(2, '0')}`;
export const yerId = (tarih: string, saat: string) => `${tarih} ${saat}`;

/** İstanbul yıl boyu UTC+3'tür. */
export const baslangic = (r: { tarih: string; saat: string }) => Date.parse(`${r.tarih}T${r.saat.replace('.', ':')}:00+03:00`);

/** Katılma düğmesi: daha açılmadı, açık ya da kapandı. */
export function katilim(a: RandevuAyari, r: Randevu, simdi: number): 'erken' | 'acik' | 'bitti' {
  const b = baslangic(r);
  if (simdi < b - a.onceAc * DK) return 'erken';
  return simdi <= b + (a.sure + a.sonraKapat) * DK ? 'acik' : 'bitti';
}
export const acilisSaati = (a: RandevuAyari, r: Randevu) => saatten(dakika(r.saat) - a.onceAc);

export const surer = (r: Randevu) => r.durum === 'var' || r.durum === 'davet';
/** Daha bitmemiş, geçerli randevu. */
export const onunde = (a: RandevuAyari, r: Randevu, simdi: number) => surer(r) && katilim(a, r, simdi) !== 'bitti';
export const sirala = <T extends { tarih: string; saat: string }>(l: T[]) => [...l].sort((x, y) => baslangic(x) - baslangic(y));

/** Sabit saat dışında kişi başına bir açık randevu. Veli ile öğrencinin hakkı ayrıdır. */
export function hakVar(a: RandevuAyari, l: Randevu[], simdi: number, veli: boolean) {
  return !l.some((r) => r.tur !== 'sabit' && (r.tur === 'veli') === veli && onunde(a, r, simdi));
}

/** Görüşme ile arası, yani iki başlangıç arasındaki en az süre. */
const adim = (a: RandevuAyari) => a.sure + a.ara;
export const cakisir = (a: RandevuAyari, x: string, y: string) => Math.abs(dakika(x) - dakika(y)) < adim(a);

/** Aralığı görüşme yerlerine böler. Dolu saatlerin üstüne yer açmaz. */
export function yerleriBol(a: RandevuAyari, bas: string, bit: string, dolu: string[]) {
  const yeni: string[] = [];
  const son = Math.min(dakika(bit), dakika(a.enGec));
  for (let n = dakika(bas); n + a.sure <= son; ) {
    const carpan = dolu.filter((d) => cakisir(a, d, saatten(n)));
    if (carpan.length) n = Math.max(...carpan.map(dakika)) + adim(a);
    else {
      yeni.push(saatten(n));
      n += adim(a);
    }
  }
  return { yeni, atlanan: dolu.filter((d) => dakika(d) >= dakika(bas) && dakika(d) < son).sort() };
}

/** Boşalan yer, görüşmeye az kaldıysa yeniden açılmaz. */
export const yerAcilir = (a: RandevuAyari, r: { tarih: string; saat: string }, simdi: number) => baslangic(r) - simdi > a.kapaliDakika * DK;
export const davetGecti = (a: RandevuAyari, r: Randevu, simdi: number) => r.durum === 'davet' && !!r.davetAn && simdi - r.davetAn > a.davetSaat * 60 * DK;

/** Tatile denk gelen sabit görüşmeler, koçun boş yerlerine sırayla. Fazlası varsa ilk boş yer davet için kalır. */
export function tasimaOnerisi(yerler: RandevuYeri[], tasinan: Randevu[]) {
  const bos = sirala(yerler.filter((y) => y.kime === 'koc'));
  const l = bos.length > tasinan.length ? bos.slice(1) : bos;
  return { oneriler: tasinan.slice(0, l.length).map((r, i) => ({ r, yer: l[i] })), acikta: tasinan.slice(l.length) };
}

const GUN_ADI = ['pazartesi', 'salı', 'çarşamba', 'perşembe', 'cuma', 'cumartesi', 'pazar'];
/** "Bugün 19.30" ya da "29 Aralık Salı 16.30" */
export const anYazisi = (r: { tarih: string; saat: string }, simdi: number) => `${r.tarih === bugunTarihi(new Date(simdi)) ? 'Bugün' : uzunTarih(r.tarih)} ${r.saat}`;
export const herHafta = (r: Randevu) => `Her ${GUN_ADI[haftaninGunu(r.tarih)]} ${r.saat}`;
export const nerede = (r: Randevu, a: RandevuAyari) => (r.goruntulu ? `Görüntülü, ${a.sure} dakika` : `Kurumda, rehberlik odası, ${a.sure} dakika`);

/** Önündeki kesin görüşmeler. Sabit görüşmenin yalnız en yakını yazar. */
export function yaklasanlar(a: RandevuAyari, l: Randevu[], simdi: number) {
  const s = sirala(l.filter((r) => r.durum === 'var' && r.tur !== 'veli' && onunde(a, r, simdi)));
  const ilk = s.find((r) => r.tur === 'sabit');
  return s.filter((r) => r.tur !== 'sabit' || r === ilk);
}

/** Öğrencinin kartları: davet, sıradaki görüşme, iptal olan ya da yapılamayan. */
export function ogrenciKartlari(a: RandevuAyari, l: Randevu[], simdi: number) {
  const bugun = bugunTarihi(new Date(simdi));
  const birHafta = simdi - 7 * 24 * 60 * DK;
  const gorunur = (r: Randevu) => {
    if (r.tur === 'veli') return false;
    if (surer(r)) return onunde(a, r, simdi);
    if (r.durum === 'kocIptal' || r.durum === 'olmadi') return baslangic(r) > birHafta;
    return (r.durum === 'iptal' || r.durum === 'reddedildi') && r.tur !== 'ogrenci' && r.tarih >= bugun;
  };
  const s = sirala(l.filter(gorunur));
  const ilk = s.find((r) => r.tur === 'sabit');
  return s.filter((r) => r.tur !== 'sabit' || r === ilk || r.durum !== 'var');
}

export const TUR_ADI: Record<RandevuYeri['kime'], string> = { koc: 'Senin koyacağın', ogrenci: 'Öğrenciye açık', veli: 'Veliye açık, akşam' };
/** Önündeki günlerden en çoğu hangi haftadaysa o haftanın doluluğu. */
export function doluluk({ gunler = [], dolu = [], randevular, yerler }: RandevuVerisi) {
  const hafta = (t: string) => gunEkle(t, -haftaninGunu(t));
  const say = (h: string) => gunler.filter((t) => hafta(t) === h).length;
  const secilen = gunler.map(hafta).reduce((x, y) => (say(y) > say(x) ? y : x), hafta(gunler[0]));
  const gun = gunler.filter((t) => hafta(t) === secilen);
  const kendi = randevular.filter((r) => surer(r) && gun.includes(r.tarih)).map((r) => r.kime ?? (r.onceki && r.tur === 'sabit' ? 'koc' : r.tur));
  const turler = [...kendi, ...dolu.filter((d) => gun.includes(d.tarih)).map((d) => d.tur)];
  const satirlar = (['sabit', 'koc', 'ogrenci', 'veli'] as const).map((t) => {
    const n = turler.filter((x) => x === t).length;
    return { ad: t === 'sabit' ? 'Sabit görüşmeler' : TUR_ADI[t], dolu: n, hepsi: n + yerler.filter((y) => y.kime === t && gun.includes(y.tarih)).length };
  });
  return { bas: gun[0], son: gun.at(-1)!, satirlar, dolu: turler.length, hepsi: satirlar.reduce((n, s) => n + s.hepsi, 0) };
}

/** Bugünden sonraki ilk n iş günü. */
export function isGunleri(tarih: string, n: number, tatiller: string[]) {
  const l: string[] = [];
  for (let t = gunEkle(tarih, 1); l.length < n; t = gunEkle(t, 1)) if (haftaninGunu(t) < 5 && !tatiller.includes(t)) l.push(t);
  return l;
}
/** İki hafta içinde hafta içine denk gelen ilk tatil. */
export const yaklasanTatil = (tarih: string, tatiller: string[]) => tatiller.find((t) => t > tarih && t <= gunEkle(tarih, 14) && haftaninGunu(t) < 5);

/** Bugün ekranlarının baktığı: kişinin bugünkü, daha bitmemiş görüşmesi. */
export function bugunkuGorusme(a: RandevuAyari, l: Randevu[], ogrenciId: string, simdi: number) {
  const gun = bugunTarihi(new Date(simdi));
  const r = sirala(l).find((x) => x.ogrenciId === ogrenciId && x.tarih === gun && x.katilan !== 'veli' && x.durum === 'var' && onunde(a, x, simdi));
  return r && { saat: r.saat, goruntulu: r.goruntulu };
}
/** Öğrencinin görüşme ekranında bakması gereken şey. */
export function randevuHaberi(hepsi: Randevu[], ogrenciId: string, simdi: number): BugunVerisi['randevuHaberi'] {
  const gun = bugunTarihi(new Date(simdi));
  const l = hepsi.filter((r) => r.ogrenciId === ogrenciId && r.tarih >= gun && (!r.bildirim || r.bildirim <= simdi));
  if (l.some((r) => r.durum === 'davet')) return 'davet';
  if (l.some((r) => r.durum === 'kocIptal' && r.tur !== 'veli')) return 'iptal';
  if (l.some((r) => r.durum === 'olmadi' && r.tur !== 'veli')) return 'olmadi';
  return l.some((r) => r.tur === 'veli' && r.katilan === 'birlikte' && r.durum === 'var' && !r.veliYanit) ? 'veli' : undefined;
}

/** Koçun bugünkü görüşmeleri, geçen sefer verilen ödevle. */
export function kocunGorusmeleri(a: RandevuAyari, l: Randevu[], tarih: string, simdi: number): KocVerisi['gorusmeler'] {
  return l.filter((r) => r.tarih === tarih && r.durum === 'var').sort((x, y) => x.saat.localeCompare(y.saat)).map((r) => {
    const veli = r.katilan === 'veli';
    const odev = l.filter((x) => x.ogrenciId === r.ogrenciId && x.tarih < tarih && x.not).at(-1)?.not?.odev;
    const alt = r.goruntulu ? (odev && !veli ? 'Geçen sefer: ' + odev : 'Görüntülü') : 'Yüz yüze';
    return { id: r.id, saat: r.saat, ad: veli ? `${r.ogrenci}, velisiyle` : r.ogrenci, sinif: r.sinif, alt, dugme: !r.goruntulu || r.gorusuldu || r.not || katilim(a, r, simdi) === 'bitti' ? 'not' : 'katil' };
  });
}
