import type { KampVideosu, VideoListesi } from '../servis/tipler';
import { sade } from '../kitap/mantik';

// YouTube başlığından konu bulma. Emin olunmayan video koça sorulur, tahmin edilmez.

export interface GelenVideo {
  id: string;
  baslik: string;
  sn: number;
  gomulebilir: boolean;
  /** Çocuklara yönelik videoda izleme ölçülmez. */
  cocuk: boolean;
  /** Koçun daha önce verdiği karar. */
  ders?: string | null;
  konu?: string | null;
}
export interface DersKonusu { ders: string; ad: string }

export const dakikasi = (sn: number) => Math.max(1, Math.round(sn / 60));
export const izlemesi = (v: Pick<GelenVideo, 'gomulebilir' | 'cocuk'>): KampVideosu['izleme'] => (!v.gomulebilir ? 'youtube' : v.cocuk ? 'cocuk' : undefined);

const sozcukler = (s: string) => sade(s).split(/[^a-z0-9]+/).filter((x) => x.length > 2);
/** "İfadeler" ile "İfadelerde" aynı sözcüktür. Kısa sözcük tam uymalı. */
const uyar = (konu: string, baslik: string) => (konu.length < 6 ? baslik === konu || (konu.length > 3 && baslik.startsWith(konu)) : baslik.startsWith(konu.slice(0, Math.max(5, konu.length - 3))));

/** Bütün sözcükleri başlıkta geçen konulardan en uzunu. İki konu birden geçiyorsa karar koçundur. */
function konuBul(baslik: string, konular: DersKonusu[]): DersKonusu | undefined {
  const b = sozcukler(baslik);
  const uyan = konular
    .map((k) => ({ k, s: sozcukler(k.ad) }))
    .filter(({ s }) => s.length && s.every((x) => b.some((y) => uyar(x, y))))
    .sort((x, y) => y.s.length - x.s.length);
  const [ilk] = uyan;
  // "Basınç" ile "Katı Basıncı" gibi birbirini kapsayan konularda uzun olan geçerlidir.
  return ilk && uyan.every(({ s }) => s.every((x) => ilk.s.some((y) => uyar(x, y) || uyar(y, x)))) ? ilk.k : undefined;
}

/** Listenin dersi, en çok videonun bağlandığı derstir. Başka dersin konusuna benzeyen video koça sorulur. */
export function videolariEsle(liste: { ad: string; kanal: string; videolar: GelenVideo[] }, konular: DersKonusu[]): VideoListesi {
  const say = new Map<string, number>();
  const dersler = [...new Set(konular.map((k) => k.ders))];
  for (const ders of dersler) {
    const l = konular.filter((k) => k.ders === ders);
    say.set(ders, liste.videolar.filter((v) => (v.konu ? v.ders === ders : konuBul(v.baslik, l))).length);
  }
  const adinda = (d: string) => (sozcukler(d).some((x) => sozcukler(liste.ad).some((y) => uyar(x, y))) ? 1 : 0);
  const enIyi = [...dersler].sort((a, b) => say.get(b)! - say.get(a)! || adinda(b) - adinda(a))[0];
  // Hiçbir video hiçbir konuya benzemiyorsa dersi listenin adı söyler; o da söylemiyorsa koç konusunu seçer.
  const ders = enIyi && (say.get(enIyi) || adinda(enIyi)) ? enIyi : '';
  const adaylar = konular.filter((k) => k.ders === ders);
  const sayac = new Map<string, number>();
  const sonuc: VideoListesi = { ad: liste.ad, kanal: liste.kanal, ders, videolar: [], konular: ders ? adaylar : konular, konusuz: [] };
  for (const v of liste.videolar) {
    const konu = v.konu && v.ders === ders ? v.konu : konuBul(v.baslik, adaylar)?.ad;
    const dk = dakikasi(v.sn);
    if (!konu) { sonuc.konusuz.push({ id: v.id, ad: v.baslik, dk }); continue; }
    const no = (sayac.get(konu) ?? 0) + 1;
    sayac.set(konu, no);
    const izleme = izlemesi(v);
    sonuc.videolar.push({ id: v.id, konu, no, dk, ...(izleme && { izleme }) });
  }
  return sonuc;
}
