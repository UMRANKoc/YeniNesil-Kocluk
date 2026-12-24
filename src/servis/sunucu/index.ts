import type { Servis } from '../tipler';
import { giris } from './giris';

const bagli = { ...giris } satisfies Partial<Servis>;

/** Daha veritabanına bağlanmayan işler. Biri bağlanınca buradan silinir, unutulursa derleme durur. */
const BAGLANMAYAN: Record<Exclude<keyof Servis, keyof typeof bagli>, true> = {
  bugunuGetir: true, isaretGonder: true, kocVerisi: true, kocIsaretGonder: true, veliOku: true, denemePaylas: true,
  denemeleriOku: true, denemeYaz: true, karneYukle: true, karneSil: true, kocKarneleri: true, karneleriYukle: true, kocKarneYaz: true,
  haftamOku: true, haftamYaz: true, ilkHaftaKarari: true, programListesi: true, programOku: true, programKaydet: true, programGonder: true, programGeriCek: true,
  kampVerisi: true, videolariGetir: true, kampKur: true, kampSil: true, kampYaz: true,
  kitaplarOku: true, kitapYaz: true, kocKitaplari: true, kocKitapYaz: true, kitapGeriAl: true, excelOku: true,
  randevulariOku: true, randevuYap: true, mesajlariOku: true, mesajYaz: true, mesajEkiYukle: true,
  yenidenDogrula: true, yoklamaOku: true, yoklamaYanitim: true, yoklamaGonder: true, izinYaz: true,
  yonetimVerisi: true, yonetimIsi: true, paketleriGor: true, bilgiIste: true, bilgiSil: true, onaySayfasi: true, onayGonder: true,
};

const eksik = Object.fromEntries(
  Object.keys(BAGLANMAYAN).map((ad) => [ad, async () => { throw new Error(`${ad} henüz sunucuya bağlı değil`); }]),
) as unknown as Omit<Servis, keyof typeof bagli>;

export const sunucuServisi: Servis = { ...eksik, ...bagli };
