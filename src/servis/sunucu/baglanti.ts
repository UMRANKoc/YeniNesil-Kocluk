// Gerçek sunucuyla konuşan tek yer: giriş işlevi (kapi) ve veritabanı (vt).
// Veritabanında "kim neyi görür" satır kurallarıyla denetlenir; buradaki kod yetkiye karar vermez.

import { PostgrestClient } from '@supabase/postgrest-js';
import { jetonDegistir, jetonOku, oturumBitti, type BitisNedeni, type Jeton } from '../../ortak/jeton';
import { KuralHatasi, UlasilamadiHatasi } from '../tipler';

const ADRES: string = (import.meta.env.VITE_SUPABASE_URL ?? '').replace(/\/$/, '');
/** Herkese açık anahtar. Gizli anahtar siteye hiç yazılmaz. */
const ANAHTAR: string = import.meta.env.VITE_SUPABASE_ANAHTARI ?? '';

async function gonder(yol: string, ayar: RequestInit) {
  try {
    return await fetch(yol.startsWith('http') ? yol : ADRES + yol, { signal: AbortSignal.timeout(20_000), ...ayar });
  } catch {
    throw new UlasilamadiHatasi('internet');
  }
}

export class KapiHatasi extends Error {
  constructor(readonly neden: 'oturum' | 'gecersiz' | 'sifre' | 'yetki' | 'istek' | 'kurulmadi') { super(neden); }
}

/** Sunucu işlevi. oturumlu: açık oturumla çağrılır. */
export async function kapi<T>(is: string, govde: Record<string, unknown> = {}, oturumlu = false, islev: 'giris' | 'videolar' | 'dosya' = 'giris'): Promise<T> {
  return islevYaniti(await gonder('/functions/v1/' + islev, {
    method: 'POST',
    headers: { apikey: ANAHTAR, 'Content-Type': 'application/json', ...(oturumlu && { Authorization: `Bearer ${await erisim()}` }) },
    body: JSON.stringify({ is, ...govde }),
  }));
}

/** Dosya yükler. Yavaş internette 2 dakika beklenir. */
export async function dosyaGonder<T>(dosya: File): Promise<T> {
  const body = new FormData();
  body.set('dosya', dosya);
  return islevYaniti(await gonder('/functions/v1/dosya', { method: 'POST', headers: { apikey: ANAHTAR, Authorization: `Bearer ${await erisim()}` }, body, signal: AbortSignal.timeout(120_000) }));
}
/** Sunucunun verdiği göreli dosya adresi. */
export const dosyaAdresi = (yol: string) => ADRES + yol;

async function islevYaniti<T>(y: Response): Promise<T> {
  const v = await y.json().catch(() => null);
  if (y.ok) return v as T;
  if (!v || v.hata === 'sunucu' || y.status >= 500) throw new UlasilamadiHatasi('sunucu');
  throw new KapiHatasi(v.hata);
}

/** Oturum sunucuda kapandı. Nedeni biliniyorsa giriş ekranında söylenir. */
export async function oturumuBitir(): Promise<never> {
  const iz = jetonOku()?.iz;
  const neden = iz ? await kapi<BitisNedeni>('oturumBitti', { iz }).catch(() => undefined) : undefined;
  oturumBitti(neden);
  throw new UlasilamadiHatasi('sunucu');
}

/** Süresi dolmak üzereyse yeniler. İki sekme aynı anda yenilemesin diye kilitlenir. */
async function erisim(): Promise<string> {
  const j = jetonOku();
  if (!j) return oturumuBitir();
  if (j.bitis - Date.now() > 60_000) return j.erisim;
  const yenile = async () => {
    const simdi = jetonOku();
    if (!simdi) return null;
    if (simdi.bitis - Date.now() > 60_000) return simdi.erisim;
    const y = await gonder('/auth/v1/token?grant_type=refresh_token', {
      method: 'POST',
      headers: { apikey: ANAHTAR, 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: simdi.yenileme }),
    });
    if (y.status === 429 || y.status >= 500) throw new UlasilamadiHatasi('sunucu');
    if (!y.ok) return null;
    const v = await y.json();
    const yeni: Jeton = { ...simdi, erisim: v.access_token, yenileme: v.refresh_token, bitis: Date.now() + v.expires_in * 1000 };
    jetonDegistir(yeni);
    return yeni.erisim;
  };
  const e = await (navigator.locks ? navigator.locks.request('yn.jeton', yenile) : yenile());
  return e ?? oturumuBitir();
}

/** Çıkışta sunucudaki oturumu da kapatır. */
export async function sunucudanCik(j: Jeton) {
  await gonder('/auth/v1/logout?scope=local', { method: 'POST', headers: { apikey: ANAHTAR, Authorization: `Bearer ${j.erisim}` } });
}

export const vt = new PostgrestClient(ADRES + '/rest/v1', {
  headers: { apikey: ANAHTAR },
  fetch: async (adres, ayar) => {
    const h = new Headers(ayar?.headers);
    h.set('Authorization', `Bearer ${await erisim()}`);
    return gonder(String(adres), { ...ayar, headers: h });
  },
});

interface Yanit { data: unknown; error: { message: string; code?: string } | null; status: number }

/** Veritabanı yanıtını açar, hatayı ekranların bildiği hataya çevirir. */
export async function al<T>(soru: PromiseLike<Yanit>): Promise<T> {
  const { data, error, status } = await soru;
  if (!error) return data as T;
  if (status === 401) return oturumuBitir();
  // P0001: kuralın kendi sözü. Metin veritabanından gelir ve Türkçedir.
  if (error.code === 'P0001' || error.code === '42501') throw new KuralHatasi(error.message);
  if (status === 0) throw new UlasilamadiHatasi('internet');
  console.error(error.code, error.message);
  throw new UlasilamadiHatasi('sunucu');
}
