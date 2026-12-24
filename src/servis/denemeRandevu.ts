import { bugunTarihi, gunEkle, haftaninGunu } from '../ortak/tarih';
import { baslangic, cakisir, dakika, davetGecti, hakVar, isGunleri, onunde, saatten, sirala, surer, yaklasanTatil, yerAcilir, yerId } from '../randevu/mantik';
import { MESAJ_AYARI } from './denemeMesaj';
import type { Hesap, Randevu, RandevuAdayi, RandevuAyari, RandevuIsi, RandevuVerisi, RandevuYeri, SabitGorusme } from './tipler';

// Bütün adlar ve saatler uydurmadır.

export const RANDEVU_AYARI: RandevuAyari = { sure: 15, ara: 5, onceAc: 15, sonraKapat: 10, enGec: '21.00', davetSaat: 24, kapaliDakika: 120 };

export interface RandevuKaydi {
  gun: string;
  randevular: Randevu[];
  yerler: RandevuYeri[];
  dolu: NonNullable<RandevuVerisi['dolu']>;
  bekleyen: string[];
  oda?: RandevuVerisi['oda'];
  /** Koçun değiştirdiği sabit görüşmeler. null: kaldırdı. */
  sabitler?: Record<string, { gun: number; saat: string; siklik: 1 | 2 } | null>;
}
export type RandevuHali = 'normal' | 'vakti' | 'davet' | 'veli' | 'bos' | 'dolu' | 'iptal' | 'olmadi' | 'veligun' | 'degisti' | 'veliiptal' | 'ara' | 'rahat';

type Kisi = Pick<Randevu, 'ogrenciId' | 'ogrenci' | 'sinif' | 'goruntulu'>;
const kisi = (ogrenciId: string, ogrenci: string, sinif: string): Kisi => ({ ogrenciId, ogrenci, sinif, goruntulu: !sinif.includes('/') });
const KEREM = kisi('kerem.a27', 'Kerem', '8. sınıf');
const ELIF = kisi('elif.n27', 'Elif Naz', '8/A');

const ADAYLAR: RandevuAdayi[] = [
  { id: 'cinar', ad: 'Çınar', sinif: '12/A', neden: 'Son 3 deneme birlikte incelenmeli', konu: 'Denemelerin' },
  { id: 'umut', ad: 'Umut', sinif: '12/C', neden: 'Son 3 deneme birlikte incelenmeli', konu: 'Denemelerin' },
  { id: 'ruzgar', ad: 'Rüzgâr', sinif: '8/D', neden: '16 gündür konuşmadınız' },
  ...[['yagmur', 'Yağmur', '8. sınıf'], ['derya', 'Derya', '8. sınıf'], ['toprak', 'Toprak', '12. sınıf'], ['ege', 'Ege', '8/C'], ['nehir', 'Nehir', '8/B'], ['selin', 'Selin', '8/A'], ['doruk', 'Doruk', '12. sınıf'], ['ozgur', 'Özgür', '12. sınıf'], ['elif.n27', 'Elif Naz', '8/A'], ['kerem.a27', 'Kerem', '8. sınıf']].map(([id, ad, sinif]) => ({ id, ad, sinif })),
];
/** Dershane dersi olan saatler öğrenciye önerilmez. gun: 0 pazartesi. */
const DERSLER: Record<string, { gun: number; bas: string; bit: string }[]> = { 'elif.n27': [{ gun: 1, bas: '17.00', bit: '20.00' }] };

const TATILLER = MESAJ_AYARI.tatiller;
export function ornekRandevular(simdi: number, hal: RandevuHali = 'normal'): RandevuKaydi {
  const gun = bugunTarihi(new Date(simdi));
  const g = isGunleri(gun, 9, TATILLER);
  const yer = (tarih: string, kime: RandevuYeri['kime'], ...saatler: string[]) => saatler.map((saat): RandevuYeri => ({ id: yerId(tarih, saat), tarih, saat, kime }));
  const yerler = [
    ...yer(g[0], 'koc', '12.30'),
    ...yer(g[1], 'koc', '16.30', '16.50'), ...yer(g[1], 'veli', '18.10'),
    ...yer(g[2], 'koc', '15.10', '15.30'), ...yer(g[2], 'ogrenci', '17.10'),
    ...yer(g[3], 'koc', '15.10', '15.30'), ...yer(g[3], 'ogrenci', '16.50'), ...yer(g[3], 'veli', '18.30'),
    ...yer(g[4], 'koc', '15.10', '15.30', '15.50'),
  ].filter((y) => hal !== 'dolu' || y.kime === 'koc');
  // Akşam yeri kalmayınca veliye ilk boş akşam gösterilir.
  if (hal === 'dolu') yerler.push(...yer(g[7], 'veli', '18.30'));

  const SABIT: [number, string][] = [[0, '15.10 15.30 16.10 17.00 17.30 19.00'], [1, '14.30 14.50 15.10 15.30 17.10 17.30'], [2, '14.50 15.50 16.10 17.30 17.50 19.30'], [3, '14.30 14.50 15.50 16.10 17.10 19.00'], [4, '14.30 14.50 16.30 16.50 17.10']];
  const ALINAN: [number, string, Randevu['tur']][] = [[1, '15.50', 'koc'], [1, '18.30', 'veli'], [1, '19.00', 'ogrenci'], [2, '16.50', 'ogrenci'], [2, '18.30', 'veli'], [3, '16.30', 'ogrenci'], [3, '17.30', 'ogrenci'], [3, '18.10', 'veli'], [4, '17.30', 'ogrenci'], [4, '19.10', 'koc']];
  const dolu = [...SABIT.flatMap(([i, s]) => s.split(' ').map((saat) => ({ tarih: g[i], saat, tur: 'sabit' as const }))), ...ALINAN.map(([i, saat, tur]) => ({ tarih: g[i], saat, tur }))];

  // Görüşme vaktini her saatte deneyebilmek için saat, şimdiden 10 dakika sonrasıdır.
  const yakin = saatten(Math.min(dakika('23.40'), dakika(new Date(simdi + 3 * 3_600_000).toISOString().slice(11, 16).replace(':', '.')) + 10));
  // Akşam geç bakılınca da bugünkü görüşme görünsün.
  const vakit = ['vakti', 'ara', 'rahat'].includes(hal) || yakin > '19.45' ? yakin : '19.30';
  const haftaya = gunEkle(gun, 7);
  const randevular: Randevu[] = [
    { id: 'gorusme-irmak', ...kisi('irmak.y27', 'Irmak', 'Mezun'), goruntulu: false, tarih: gun, saat: '09.30', tur: 'sabit', durum: 'var' },
    { id: 'gorusme-kerem', ...KEREM, tarih: gun, saat: vakit, tur: 'sabit', durum: hal === 'iptal' ? 'kocIptal' : hal === 'olmadi' ? 'olmadi' : 'var', yardim: hal === 'ara' || hal === 'rahat' ? hal : undefined },
    { id: 'kerem-eski', ...KEREM, tarih: gunEkle(gun, -7), saat: '19.30', tur: 'sabit', durum: 'var', not: { karar: 'Kareköklü İfadeler’e bir hafta daha ayırdık.', odev: 'Kareköklü İfadeler, 20 soru', sonraki: 'Haftaya aynı saat' } },
    { id: 'elif-eski', ...ELIF, tarih: gunEkle(gun, -12), saat: '16.30', tur: 'koc', durum: 'var', not: { karar: 'Türkçe testleri iki güne bölündü.', odev: 'Fiilimsiler, 12 soru', sonraki: 'İki hafta sonra' } },
  ];
  if (!TATILLER.includes(haftaya) && haftaninGunu(haftaya) < 5) randevular.push({ id: 'kerem-haftaya', ...KEREM, tarih: haftaya, saat: '19.30', tur: 'sabit', durum: 'var' });
  if (hal === 'davet') {
    yerler.splice(yerler.findIndex((y) => y.id === yerId(g[1], '16.30')), 1);
    randevular.push({ id: 'elif-davet', ...ELIF, tarih: g[1], saat: '16.30', tur: 'koc', durum: 'davet', konu: 'Denemelerin', davetAn: simdi - 3_600_000 });
  } else if (hal !== 'bos') randevular.push({ id: 'elif-randevu', ...ELIF, tarih: g[2], saat: '16.30', tur: 'koc', durum: 'var' });

  const veli = (tarih: string, saat: string, ek: Partial<Randevu>): Randevu => {
    const i = yerler.findIndex((y) => y.id === yerId(tarih, saat));
    if (i >= 0) yerler.splice(i, 1);
    return { id: 'veli-kerem', ...KEREM, goruntulu: true, tarih, saat, tur: 'veli', durum: 'var', veliId: 'derya.v27', katilan: 'birlikte', ...ek };
  };
  if (hal === 'veli') randevular.push(veli(g[3], '18.30', {}));
  if (hal === 'veligun') randevular.push(veli(gun, yakin, { katilan: 'veli' }));
  if (hal === 'degisti') randevular.push(veli(g[1], '18.10', { onceki: { tarih: g[3], saat: '18.30', durum: 'var' }, yeni: true, veliYanit: 'degisti' }));
  if (hal === 'veliiptal') randevular.push(veli(g[1], '18.10', { durum: 'kocIptal', katilan: 'veli' }));

  const tatil = yaklasanTatil(gun, TATILLER);
  if (tatil)
    [['yagmur', 'Yağmur', '8. sınıf'], ['derya', 'Derya', '8. sınıf'], ['toprak', 'Toprak', '12. sınıf'], ['ozgur', 'Özgür', '12. sınıf'], ['nehir', 'Nehir', '8/B'], ['doruk', 'Doruk', '12. sınıf']].forEach(([id, ad, sinif], i) =>
      randevular.push({ id: 'tatil-' + id, ...kisi(id, ad, sinif), tarih: tatil, saat: saatten(dakika('15.10') + i * 20), tur: 'sabit', durum: 'var' }));
  return { gun, randevular, yerler, dolu, bekleyen: [] };
}

/** Süresi geçen davet düşer, yeri açılır. */
export function guncelle(k: RandevuKaydi, simdi: number): RandevuKaydi {
  if (!k.randevular.some((r) => davetGecti(RANDEVU_AYARI, r, simdi))) return k;
  const yeni = structuredClone(k);
  for (const r of yeni.randevular)
    if (davetGecti(RANDEVU_AYARI, r, simdi)) {
      yeriBirak(yeni, r, simdi);
      // Yanıtsız kalan tatil önerisi, taşınmayı bekleyen görüşmeye döner.
      Object.assign(r, r.onceki ? { ...r.onceki, onceki: undefined, davetAn: undefined } : { durum: 'dustu' });
    }
  return yeni;
}

function yeriBirak(k: RandevuKaydi, r: Pick<Randevu, 'tarih' | 'saat' | 'tur' | 'kime'>, simdi: number) {
  if (!yerAcilir(RANDEVU_AYARI, r, simdi) || TATILLER.includes(r.tarih)) return;
  const id = yerId(r.tarih, r.saat);
  if (!k.yerler.some((y) => y.id === id)) k.yerler.push({ id, tarih: r.tarih, saat: r.saat, kime: r.kime ?? (r.tur === 'sabit' ? 'koc' : r.tur) });
}

/** Örnekte sabit görüşme, bugünün ve sonrasının randevularından çıkar. */
function sabitleri(k: RandevuKaydi): SabitGorusme[] {
  const kisiler = [...ADAYLAR, { id: 'irmak.y27', ad: 'Irmak', sinif: 'Mezun' }];
  return kisiler.map(({ id, ad, sinif }): SabitGorusme => {
    const r = k.randevular.find((x) => x.ogrenciId === id && x.tur === 'sabit' && x.tarih >= k.gun);
    const s = k.sabitler?.[id] ?? (k.sabitler?.[id] === undefined && r ? { gun: haftaninGunu((r.onceki ?? r).tarih), saat: (r.onceki ?? r).saat, siklik: 1 as const } : null);
    return { id, ad, sinif, ...s };
  });
}

/** Sunucunun kuralı. null: yer dolu ya da kişinin buna hakkı yok, hiçbir şey değişmedi. */
export function randevuUygula(eski: RandevuKaydi, is: RandevuIsi, hesap: Hesap, simdi: number, cocuklar: string[] = []): RandevuKaydi | null {
  const k = structuredClone(eski);
  const { rol, kullaniciAdi } = hesap;
  const koc = rol === 'koc';
  const benim = (r: Randevu) => koc || (rol === 'veli' ? r.veliId === kullaniciAdi : r.ogrenciId === kullaniciAdi && (r.tur !== 'veli' || r.katilan === 'birlikte'));
  const yerAl = (id: string, ...kime: RandevuYeri['kime'][]) => {
    const i = k.yerler.findIndex((y) => y.id === id && kime.includes(y.kime) && baslangic(y) > simdi);
    return i < 0 ? null : k.yerler.splice(i, 1)[0];
  };
  const sakla = (r: Randevu) => ({ tarih: r.tarih, saat: r.saat, durum: r.durum, kime: r.kime });

  if (is.tur === 'bekle') {
    if (!k.bekleyen.includes(kullaniciAdi)) k.bekleyen.push(kullaniciAdi);
    return k;
  }
  if (is.tur === 'al') {
    if (koc || k.randevular.some((r) => r.id === is.id)) return k;
    const veli = rol === 'veli';
    const cocuk = veli ? is.cocuk! : kullaniciAdi;
    if (veli && !cocuklar.includes(cocuk)) return null;
    if (!hakVar(RANDEVU_AYARI, k.randevular.filter((r) => (veli ? r.veliId === kullaniciAdi : r.ogrenciId === cocuk)), simdi, veli)) return null;
    const y = yerAl(is.yer, veli ? 'veli' : 'ogrenci');
    const o = ADAYLAR.find((a) => a.id === cocuk);
    if (!y) return null;
    k.randevular.push({ id: is.id, ...kisi(cocuk, o?.ad ?? 'Öğrenci', o?.sinif ?? ''), ...(veli && { goruntulu: true, veliId: kullaniciAdi, katilan: is.katilan }), tarih: y.tarih, saat: y.saat, tur: veli ? 'veli' : 'ogrenci', durum: 'var', konu: veli ? undefined : is.konu });
    k.bekleyen = k.bekleyen.filter((x) => x !== kullaniciAdi);
    return k;
  }
  if (is.tur === 'davet') {
    if (k.randevular.some((r) => r.id === is.id)) return k;
    const o = ADAYLAR.find((a) => a.id === is.ogrenciId);
    const y = koc && o ? yerAl(is.yer, 'koc') : null;
    if (!y || !o) return null;
    k.randevular.push({ id: is.id, ...kisi(o.id, o.ad, o.sinif), tarih: y.tarih, saat: y.saat, tur: 'koc', durum: 'davet', konu: is.konu, davetAn: simdi });
    return k;
  }
  if (is.tur === 'oda') return koc ? { ...k, oda: { baglanti: is.baglanti, yedek: is.yedek } } : null;
  if (is.tur === 'sabit' || is.tur === 'sabitKaldir') {
    const o = sabitleri(k).find((x) => x.id === is.ogrenciId);
    if (!koc || !o) return null;
    if (is.tur === 'sabit' && sabitleri(k).some((x) => x.id !== o.id && x.gun === is.gun && cakisir(RANDEVU_AYARI, x.saat!, is.saat))) return null;
    k.randevular = k.randevular.filter((r) => !(r.ogrenciId === o.id && r.tur === 'sabit' && surer(r) && !r.not && baslangic(r) > simdi));
    k.sabitler = { ...k.sabitler, [o.id]: is.tur === 'sabit' ? { gun: is.gun, saat: is.saat, siklik: is.siklik } : null };
    if (is.tur === 'sabitKaldir') return k;
    let ilk = gunEkle(k.gun, (is.gun - haftaninGunu(k.gun) + 7) % 7);
    if (baslangic({ tarih: ilk, saat: is.saat }) <= simdi) ilk = gunEkle(ilk, 7);
    for (let t = ilk; t <= gunEkle(k.gun, 14); t = gunEkle(t, 7 * is.siklik)) {
      if (k.randevular.some((r) => r.tarih === t && surer(r) && cakisir(RANDEVU_AYARI, r.saat, is.saat))) continue;
      k.yerler = k.yerler.filter((y) => y.tarih !== t || !cakisir(RANDEVU_AYARI, y.saat, is.saat));
      k.randevular.push({ id: `sabit-${o.id}-${t}`, ...kisi(o.id, o.ad, o.sinif), tarih: t, saat: is.saat, tur: 'sabit', durum: 'var' });
    }
    return k;
  }
  if (is.tur === 'yerAc') {
    if (!koc) return null;
    const dolu = gununDolulari(k, is.tarih);
    for (const saat of is.saatler)
      if (!dolu.some((d) => cakisir(RANDEVU_AYARI, d, saat)) && dakika(saat) + RANDEVU_AYARI.sure <= dakika(RANDEVU_AYARI.enGec)) k.yerler.push({ id: yerId(is.tarih, saat), tarih: is.tarih, saat, kime: is.kime });
    return k;
  }
  if (is.tur === 'tasi') {
    if (!koc) return null;
    for (const { id, yer } of is.oneriler) {
      const r = k.randevular.find((x) => x.id === id);
      const y = r && yerAl(yer, 'koc');
      if (!r || !y) return null;
      Object.assign(r, { onceki: sakla(r), tarih: y.tarih, saat: y.saat, kime: y.kime, durum: 'davet', davetAn: simdi, bildirim: undefined });
    }
    return k;
  }

  const r = k.randevular.find((x) => x.id === is.id);
  if (!r || !benim(r)) return null;
  const bildir = koc ? { bildirim: simdi + 60_000 } : { bildirim: undefined };
  switch (is.tur) {
    case 'degistir': {
      if (!koc && surer(r) && !onunde(RANDEVU_AYARI, r, simdi)) return null;
      const y = yerAl(is.yer, koc ? 'koc' : r.tur === 'veli' ? 'veli' : 'ogrenci');
      if (!y) return null;
      if (surer(r)) yeriBirak(k, r, simdi);
      Object.assign(r, { onceki: sakla(r), tarih: y.tarih, saat: y.saat, kime: y.kime, durum: 'var', davetAn: undefined, yardim: undefined, ...bildir, ...(r.tur === 'veli' && { yeni: rol !== 'veli', veliYanit: rol === 'ogrenci' ? 'degisti' : undefined }) });
      return k;
    }
    case 'iptal':
      if (koc && r.durum === 'davet' && !r.onceki) k.randevular = k.randevular.filter((x) => x !== r);
      if (surer(r)) yeriBirak(k, r, simdi);
      Object.assign(r, { onceki: sakla(r), durum: koc ? 'kocIptal' : 'iptal', yardim: undefined, ...bildir });
      return k;
    case 'gorusemedik':
      if (!koc) return null;
      Object.assign(r, { onceki: sakla(r), durum: 'olmadi', yardim: undefined, ...bildir });
      return k;
    case 'geriAl': {
      if (!r.onceki) return k;
      // Herkes yalnız kendi değişikliğini geri alır.
      if (koc !== !!r.bildirim) return null;
      const { tarih, saat, durum, kime } = r.onceki;
      const id = yerId(tarih, saat);
      const ayni = r.tarih === tarih && r.saat === saat;
      if (surer(r) && !ayni) yeriBirak(k, r, simdi);
      const i = k.yerler.findIndex((y) => y.id === id);
      if (i >= 0) k.yerler.splice(i, 1);
      else if (k.randevular.some((x) => x !== r && surer(x) && yerId(x.tarih, x.saat) === id)) return null;
      Object.assign(r, { tarih, saat, durum, kime, onceki: undefined, bildirim: undefined, yeni: false });
      return k;
    }
    case 'yanit':
      if (is.yanit === 'uygun') Object.assign(r, { durum: 'var', davetAn: undefined, onceki: undefined });
      else if (is.yanit === 'istemiyorum') {
        yeriBirak(k, r, simdi);
        Object.assign(r, { onceki: sakla(r), durum: 'reddedildi', yeni: true, bildirim: undefined });
      } else Object.assign(r, { veliYanit: is.yanit, yeni: is.yanit === 'uymuyor' });
      return k;
    case 'yardim':
      r.yardim = is.ne;
      return k;
    case 'gordum':
      r.yeni = false;
      return k;
    case 'gorustum':
      if (!koc) return null;
      Object.assign(r, { gorusuldu: true, yardim: undefined, ...(r.durum === 'olmadi' && { durum: 'var', bildirim: undefined, onceki: undefined }) });
      return k;
    case 'not':
      if (!koc) return null;
      Object.assign(r, { not: is.not, yardim: undefined });
      return k;
  }
}

/** O gün kullanılan bütün saatler: görüşmeler ve boş yerler. */
export const gununDolulari = (k: Pick<RandevuKaydi, 'randevular' | 'yerler' | 'dolu'>, tarih: string) =>
  [...k.randevular.filter(surer), ...k.yerler, ...k.dolu].filter((x) => x.tarih === tarih).map((x) => x.saat);

/** Kişiye yalnız kendininki gider. Koçun son bir dakikadaki değişikliği henüz görünmez, geri alabilsin. */
export function randevuVer(k: RandevuKaydi, { rol, kullaniciAdi }: Hesap, simdi: number, cocuklar: NonNullable<RandevuVerisi['cocuklar']>, telefon: string): RandevuVerisi {
  const ortak = { tarih: k.gun, koc: 'Deniz Hoca', ayar: RANDEVU_AYARI };
  const ilerde = sirala(k.yerler.filter((y) => baslangic(y) > simdi));
  if (rol === 'koc') {
    const davetli = new Set(k.randevular.filter((r) => r.tur === 'koc' && onunde(RANDEVU_AYARI, r, simdi)).map((r) => r.ogrenciId));
    return { ...ortak, oda: k.oda, sabitler: sabitleri(k), randevular: k.randevular.map((r) => ({ ...r, telefon })), yerler: ilerde, gunler: isGunleri(k.gun, 5, TATILLER), dolu: k.dolu, tatil: yaklasanTatil(k.gun, TATILLER), adaylar: ADAYLAR.filter((a) => !davetli.has(a.id)) };
  }
  const eskisi = (r: Randevu): Randevu => (r.bildirim && r.bildirim > simdi && r.onceki ? { ...r, ...r.onceki, onceki: undefined, yeni: false } : r);
  const bekliyor = k.bekleyen.includes(kullaniciAdi);
  if (rol === 'veli') {
    const benim = cocuklar.map((c) => c.id);
    const l = k.randevular.filter((r) => (r.tur === 'veli' ? r.veliId === kullaniciAdi : benim.includes(r.ogrenciId) && !['davet', 'dustu', 'reddedildi', 'olmadi'].includes(r.durum)));
    // Çocuğun görüşmesinden yalnız günü ve saati gider.
    const cocugun = ({ id, ogrenciId, ogrenci, sinif, goruntulu, tarih, saat, tur, durum }: Randevu): Randevu => ({ id, ogrenciId, ogrenci, sinif, goruntulu, tarih, saat, tur, durum });
    return { ...ortak, randevular: l.map((r) => (r.tur === 'veli' ? { ...eskisi(r), konu: undefined, not: undefined } : cocugun(eskisi(r)))), yerler: ilerde.filter((y) => y.kime === 'veli'), cocuklar, bekliyor };
  }
  const derste = (y: RandevuYeri) => DERSLER[kullaniciAdi]?.some((d) => d.gun === haftaninGunu(y.tarih) && dakika(y.saat) + RANDEVU_AYARI.sure > dakika(d.bas) && dakika(y.saat) < dakika(d.bit));
  const l = k.randevular.filter((r) => r.ogrenciId === kullaniciAdi);
  const birlikte = l.some((r) => r.tur === 'veli' && r.katilan === 'birlikte');
  return { ...ortak, randevular: l.map(eskisi), yerler: ilerde.filter((y) => (y.kime === 'ogrenci' || (birlikte && y.kime === 'veli')) && !derste(y)), bekliyor };
}
