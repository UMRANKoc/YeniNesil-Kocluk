// Tarayıcı bildirimi (Web Push). İçerik telefonun anahtarıyla şifrelenir (RFC 8291), gönderen VAPID ile tanıtılır (RFC 8292).
// Aradaki bildirim sunucusu (Google, Apple, Mozilla) yazıyı okuyamaz.

export interface Cihaz { adres: string; p256dh: string; auth: string }
export interface Vapid { acik: string; gizli: string; sahibi: string }
type Bayt = Uint8Array<ArrayBuffer>;

const yazi = (s: string) => new TextEncoder().encode(s) as Bayt;
export const coz = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
export const kodla = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
function ekle(...l: Uint8Array[]): Bayt {
  const s = new Uint8Array(l.reduce((t, x) => t + x.length, 0));
  let i = 0;
  for (const x of l) { s.set(x, i); i += x.length; }
  return s;
}

async function hkdf(tuz: Bayt, gizli: Bayt, bilgi: Bayt, boy: number): Promise<Bayt> {
  const k = await crypto.subtle.importKey('raw', gizli, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: tuz, info: bilgi }, k, boy * 8));
}

const P256 = { name: 'ECDH', namedCurve: 'P-256' };
/** anahtar ve tuz yalnız denemede verilir; gerçekte her bildirimde yenidir. */
export async function sifrele(metin: string, c: Pick<Cihaz, 'p256dh' | 'auth'>, anahtar?: CryptoKeyPair, tuz: Bayt = crypto.getRandomValues(new Uint8Array(16))): Promise<Bayt> {
  const cift = anahtar ?? ((await crypto.subtle.generateKey(P256, false, ['deriveBits'])) as CryptoKeyPair);
  const benim = new Uint8Array(await crypto.subtle.exportKey('raw', cift.publicKey));
  const onun = coz(c.p256dh);
  const ortak = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: await crypto.subtle.importKey('raw', onun, P256, false, []) }, cift.privateKey, 256));
  const ana = await hkdf(coz(c.auth), ortak, ekle(yazi('WebPush: info\0'), onun, benim), 32);
  const sifre = await crypto.subtle.importKey('raw', await hkdf(tuz, ana, yazi('Content-Encoding: aes128gcm\0'), 16), 'AES-GCM', false, ['encrypt']);
  const iv = await hkdf(tuz, ana, yazi('Content-Encoding: nonce\0'), 12);
  // Tek parça, sonunda 2 işareti.
  const govde = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, sifre, ekle(yazi(metin), new Uint8Array([2]))));
  return ekle(tuz, new Uint8Array([0, 0, 16, 0, benim.length]), benim, govde);
}

/** Bildirim sunucusuna kim olduğumuzu söyler. 12 saat geçer. */
export async function vapidBasligi(adres: string, v: Vapid, simdi = Date.now()) {
  const acik = coz(v.acik);
  const anahtar = await crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x: kodla(acik.subarray(1, 33)), y: kodla(acik.subarray(33)), d: v.gizli }, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const parca = (x: unknown) => kodla(yazi(JSON.stringify(x)));
  const ham = `${parca({ typ: 'JWT', alg: 'ES256' })}.${parca({ aud: new URL(adres).origin, exp: Math.floor(simdi / 1000) + 12 * 3600, sub: v.sahibi })}`;
  const imza = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, anahtar, yazi(ham)));
  return `vapid t=${ham}.${kodla(imza)}, k=${v.acik}`;
}

/** Bitmiş abonelikte "bitti" döner, o telefon silinir. yer: yalnız denemede, bildirim sunucusunun taklidi. */
export async function gonder(c: Cihaz, icerik: unknown, omur: number, konu: string, v: Vapid, yer?: string): Promise<'gitti' | 'bitti' | 'olmadi'> {
  try {
    const y = await fetch(yer ? yer + new URL(c.adres).pathname : c.adres, {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(10_000),
      headers: { Authorization: await vapidBasligi(c.adres, v), 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: String(omur), Topic: konu, Urgency: 'normal' },
      body: await sifrele(JSON.stringify(icerik), c),
    });
    await y.body?.cancel();
    return y.ok ? 'gitti' : y.status === 404 || y.status === 410 ? 'bitti' : 'olmadi';
  } catch {
    return 'olmadi';
  }
}
