// "Sen olduğunu doğrula": parmak izi, yüz ya da telefon şifresi. Açık bırakılmış telefonu eline alana karşıdır.
// Denetimi cihaz yapar, sunucuya anahtar gitmez; kimin neye baktığını veritabanı ayrıca kaydeder.

const SURE = 60_000;
/** WebAuthn: doğrulayıcı kişiyi tanıdı. */
const TANIDI = 0x04;

const rastgele = () => crypto.getRandomValues(new Uint8Array(32));
const yaz = (b: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(b)));
const oku = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

/** İlk seferde cihazda anahtar kurar, sonra onunla sorar. Vazgeçilirse ya da cihazda ekran kilidi yoksa false. */
export async function ekranBasinda(kullaniciAdi: string): Promise<boolean> {
  if (!globalThis.PublicKeyCredential || !(await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable())) return false;
  const yeri = 'yn.ekran.' + kullaniciAdi;
  const kayitli = localStorage.getItem(yeri);
  try {
    if (kayitli) {
      const k = (await navigator.credentials.get({
        publicKey: { challenge: rastgele(), timeout: SURE, userVerification: 'required', allowCredentials: [{ type: 'public-key', id: oku(kayitli), transports: ['internal'] }] },
      })) as PublicKeyCredential | null;
      return !!k && !!(new Uint8Array((k.response as AuthenticatorAssertionResponse).authenticatorData)[32] & TANIDI);
    }
    const k = (await navigator.credentials.create({
      publicKey: {
        challenge: rastgele(),
        timeout: SURE,
        rp: { name: 'Yeni Nesil Koçluk' },
        user: { id: rastgele(), name: kullaniciAdi, displayName: kullaniciAdi },
        pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
        authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' },
      },
    })) as PublicKeyCredential | null;
    if (!k) return false;
    localStorage.setItem(yeri, yaz(k.rawId));
    return true;
  } catch {
    // Vazgeçti ya da süre doldu.
    return false;
  }
}
