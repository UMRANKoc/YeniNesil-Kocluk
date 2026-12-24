import type { Servis } from '../tipler';
import { bugun } from './bugun';
import { giris } from './giris';
import { hafta } from './hafta';
import { program } from './program';
import { sinav } from './sinav';
import { veli } from './veli';

const bagli = { ...giris, ...bugun, ...hafta, ...program, ...sinav, ...veli } satisfies Partial<Servis>;

/** Daha veritabanına bağlanmayan işler. Biri bağlanınca buradan silinir, unutulursa derleme durur. */
const BAGLANMAYAN: Record<Exclude<keyof Servis, keyof typeof bagli>, true> = {
  kocVerisi: true, kocIsaretGonder: true,
  karneYukle: true, karneSil: true, kocKarneleri: true, karneleriYukle: true, kocKarneYaz: true,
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
