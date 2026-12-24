// Şifre kuralı. Hem tarayıcı hem sunucu bunu kullanır; geçerli olan sunucununkidir.

export const kucuk = (s: string) => s.normalize('NFC').trim().toLocaleLowerCase('tr');

export const ORNEK_SIFRE = 'mavi defter kedi yağmur';
export const EN_AZ_SIFRE = 15;
/** Şifre özeti ilk 72 baytı okur. Türkçe harfler 2 bayttır. */
export const EN_COK_BAYT = 72;

/** Kullanıcının gördüğü karakter sayısı. */
export const uzunluk = (s: string) => [...s].length;

/** Telefonlar aynı harfi farklı kodlayabilir ("ğ" tek ya da iki parça). */
export const sifreDuzelt = (s: string) => s.normalize('NFC');
export const sifreUzun = (s: string) => new TextEncoder().encode(sifreDuzelt(s)).length > EN_COK_BAYT;

/** Yalnız en belli olanları yakalar. Sızmış şifre denetimini Supabase yapar. */
export function kolayTahmin(sifre: string) {
  const s = kucuk(sifre).replace(/\s+/g, ' ');
  const bitisik = s.replace(/ /g, '');
  return (
    s === ORNEK_SIFRE ||
    new Set(bitisik).size < 5 ||
    '12345678901234567890123456789012345678901234567890'.includes(bitisik) ||
    /^(.{1,8})\1+$/.test(bitisik) ||
    /^qwertyu[ıi]op/.test(bitisik)
  );
}

export const sifreUygun = (s: string) => uzunluk(sifreDuzelt(s)) >= EN_AZ_SIFRE && !sifreUzun(s) && !kolayTahmin(s);
