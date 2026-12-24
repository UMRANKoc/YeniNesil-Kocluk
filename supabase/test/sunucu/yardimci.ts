import { createHmac } from 'node:crypto';
import { jetonOku, jetonSil, silineniAl } from '../../../src/ortak/jeton';
import type { Hesap } from '../../../src/servis/tipler';
import { sunucuServisi as servis } from '../../../src/servis/sunucu';

const ADRES = 'http://localhost:55421';
const ANAHTAR = process.env.SUNUCU_ANAHTARI!;

/** Sunucu anahtarıyla, yalnız hazırlık için. */
async function yonet(yol: string, method: string, govde?: unknown, sema = 'public') {
  const y = await fetch(ADRES + yol, {
    method, body: govde ? JSON.stringify(govde) : undefined,
    headers: { apikey: ANAHTAR, Authorization: `Bearer ${ANAHTAR}`, 'Content-Type': 'application/json', 'Accept-Profile': sema, 'Content-Profile': sema, Prefer: 'return=representation' },
  });
  const m = await y.text();
  if (!y.ok) throw new Error(yol + ' ' + m);
  return m ? JSON.parse(m) : null;
}
export const tablo = (yol: string, method = 'GET', govde?: unknown) => yonet('/rest/v1/' + yol, method, govde);

export const SIFRE = 'kırmızı şemsiye uçan balık';
const ADLAR: Record<string, string> = { elif: 'elif.n27', kerem: 'kerem.a27', toprak: 'toprak.i27', irmak: 'irmak.d27', sevgi: 'sevgi.v26', nur: 'nur.v26', hakan: 'hakan.v26', deniz: 'deniz.koc', mine: 'mine.koc', yonetici: 'yonetici.yonetici' };
export const adi = (k: string) => ADLAR[k];
export async function kimlik(k: string): Promise<string> {
  return (await tablo(`giris_bilgisi?kullanici_adi=eq.${adi(k)}`))[0].hesap_id;
}
export const sifreVer = async (k: string, password = SIFRE) => void (await yonet('/auth/v1/admin/users/' + (await kimlik(k)), 'PUT', { password }));

/** Doğrulama uygulamasının ürettiği kod. */
export function uygulamaKodu(anahtar: string, an = Date.now()) {
  const harf = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const bit = [...anahtar].map((h) => harf.indexOf(h).toString(2).padStart(5, '0')).join('');
  const gizli = Buffer.from(bit.match(/.{8}/g)!.map((b) => parseInt(b, 2)));
  const sayac = Buffer.alloc(8);
  sayac.writeBigUInt64BE(BigInt(Math.floor(an / 30_000)));
  const o = createHmac('sha1', gizli).update(sayac).digest();
  const y = o[19] & 15;
  return String((o.readUInt32BE(y) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}

export const anahtarlar: Record<string, string> = {};
/** Kişi olarak girer. Koç ve yönetici ikinci adımı da geçer. */
export async function gir(k: string, sifre = SIFRE): Promise<Hesap> {
  cik();
  const s = await servis.girisYap(adi(k), sifre);
  if (s.tur === 'tamam') return s.hesap;
  if (s.tur !== 'kod') throw new Error(`${k} giremedi: ${s.tur}`);
  if (s.kur) anahtarlar[k] = s.kur.anahtar;
  if (!anahtarlar[k]) {
    // Uygulamayı başka deneme dosyası kurmuş: silinir, baştan kurulur.
    const yol = `/auth/v1/admin/users/${await kimlik(k)}`;
    for (const f of (await yonet(yol, 'GET')).factors ?? []) await yonet(`${yol}/factors/${f.id}`, 'DELETE');
    return gir(k, sifre);
  }
  const v = await servis.kodDogrula(s.islem, uygulamaKodu(anahtarlar[k]));
  if (v.tur !== 'tamam') throw new Error(`${k} ikinci adım: ${v.tur}`);
  return v.hesap;
}
/** Bu cihazdan çıkar; sunucudaki oturum açık kalır. */
export function cik() {
  jetonSil();
  silineniAl();
}
export const jeton = () => jetonOku();
