import { useSyncExternalStore } from 'react';
import { servis, type Cihaz, type Hesap, type YenilemeYolu } from '../servis';
import { hatirlatmaKapat } from './bildirim';
import { gecici, kalici, type Depo } from './depo';
import { jetonSil, jetonYerlestir, oturumBitince } from './jeton';

export interface Oturum extends Hesap {
  cihaz: Cihaz;
  /** Bu andan sonra şifre yeniden istenir (ms). */
  bitis: number;
}

const ANAHTAR = 'oturum';
const OTUZ_GUN = 30 * 24 * 60 * 60 * 1000;
const OTUZ_DAKIKA = 30 * 60 * 1000;

const dinleyen = new Set<() => void>();
let simdiki: Oturum | null = kalici.oku<Oturum>(ANAHTAR) ?? gecici.oku<Oturum>(ANAHTAR);

/** Ortak cihazda her şey, sekme kapanınca silinen depoda durur. */
export const oturumDeposu = (o: Oturum): Depo => (o.cihaz === 'ben' ? kalici : gecici);

function kur(o: Oturum | null) {
  simdiki = o;
  dinleyen.forEach((f) => f());
}

/** Koçta cihaz sorulmaz, hep ortak cihaz gibi davranılır. */
export function oturumAc(hesap: Hesap, cihaz: Cihaz) {
  yereliSil();
  const o: Oturum = { ...hesap, cihaz, bitis: Date.now() + (cihaz === 'ben' ? OTUZ_GUN : OTUZ_DAKIKA) };
  oturumDeposu(o).yaz(ANAHTAR, o);
  jetonYerlestir(oturumDeposu(o));
  kur(o);
}

function yereliSil() {
  // Başkasının hesabı açılınca da önceki kişinin hatırlatması gelmez.
  void hatirlatmaKapat().catch(() => {});
  jetonSil();
  kalici.sil(ANAHTAR);
  kalici.sil('bugun');
  kalici.sil('hafta');
  kalici.sil('hafta-secimi');
  kalici.sil('veli');
  kalici.sil('veli-hesap');
  kalici.sil('gorulen-istek');
  kalici.sil('kitaplar');
  kalici.sil('denemeler');
  kalici.sil('denemeler-ayt');
  kalici.sil('sinav-turu');
  kalici.sil('deneme-secimi');
  kalici.sil('randevular');
  kalici.sil('yoklama-kapali');
  kalici.sil('mesajlar');
  kalici.sil('mesaj-taslagi');
  gecici.hepsiniSil();
}

/** Öğrencinin gönderilmemiş işaretleri kalır, aynı hesap yeniden girince gönderilir. */
export const oturumKapat = () => kapat();
function kapat(haber?: CikisHaberi) {
  yereliSil();
  if (haber) gecici.yaz('cikis', haber);
  kur(null);
  servis.cikisYap().catch(() => {});
}

export interface CikisHaberi { an: string; yol: YenilemeYolu; islem: string; ogrenci?: boolean }
/** Şifre başka yerden değişti: oturum kapanır, giriş ekranı nedenini söyler. */
export const cikisHaberi = (h: CikisHaberi) => kapat(h);
/** Sunucu oturumu kapattı. Şifre değiştiyse giriş ekranı söyler. */
oturumBitince((n) => simdiki && kapat(n && { ...n, ogrenci: simdiki.rol === 'ogrenci' }));
export const cikisOku = () => gecici.oku<CikisHaberi>('cikis');
export const cikisSil = () => gecici.sil('cikis');

export function useOturum() {
  return useSyncExternalStore(
    (f) => {
      dinleyen.add(f);
      return () => dinleyen.delete(f);
    },
    () => simdiki,
  );
}

function suresiDolduMu() {
  if (simdiki && simdiki.bitis <= Date.now()) oturumKapat();
}

let sonUzatma = 0;
function kullaniliyor() {
  suresiDolduMu();
  if (simdiki?.cihaz !== 'ortak' || Date.now() - sonUzatma < 10_000) return;
  sonUzatma = Date.now();
  simdiki.bitis = Date.now() + OTUZ_DAKIKA;
  gecici.yaz(ANAHTAR, simdiki);
}

export function oturumuIzle() {
  suresiDolduMu();
  for (const olay of ['pointerdown', 'keydown']) window.addEventListener(olay, kullaniliyor, true);
  document.addEventListener('visibilitychange', suresiDolduMu);
  window.addEventListener('pageshow', suresiDolduMu);
  setInterval(suresiDolduMu, 15_000);
  // Başka sekmede çıkış yapılınca bu sekme de kapanır.
  window.addEventListener('storage', (e) => {
    if ((e.key === null || e.key === 'yn.' + ANAHTAR) && simdiki?.cihaz !== 'ortak') kur(kalici.oku<Oturum>(ANAHTAR));
  });
}
