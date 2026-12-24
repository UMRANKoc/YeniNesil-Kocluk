const HARF: Record<string, string> = { ı: 'i', ş: 's', ğ: 'g', ü: 'u', ö: 'o', ç: 'c', â: 'a', î: 'i', û: 'u' };
const kucuk = (s: string) => s.normalize('NFC').trim().toLocaleLowerCase('tr');

/** "ELİF.N27", "Elif.n27 " ve "elıf.n27" aynı kullanıcı adıdır. */
export const kullaniciAdiDuzelt = (s: string) => kucuk(s).replace(/[ışğüöçâîû]/g, (h) => HARF[h]);

/** İlk ad ve soyad tutuyorsa uyar. "Elif Nalbant", "Elif Naz Nalbant" yerine geçer. */
export function adUyar(yazilan: string, kayitli: string) {
  const parca = (s: string) => kullaniciAdiDuzelt(s).split(/\s+/);
  const y = parca(yazilan);
  const k = parca(kayitli);
  return y.length > 1 && y[0] === k[0] && y.at(-1) === k.at(-1);
}

export const ORNEK_SIFRE = 'mavi defter kedi yağmur';
export const EN_AZ_SIFRE = 15;

/** Kullanıcının gördüğü karakter sayısı. */
export const uzunluk = (s: string) => [...s].length;

/** Yalnız en belli olanları yakalar. Asıl liste denetimi sunucuda yapılmalıdır. */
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

/** "Elif Naz" → "Elif Naz'ın", "Kerem" → "Kerem'in", "Ayşe" → "Ayşe'nin" */
export function iyelik(ad: string) {
  const s = kucuk(ad);
  const unlu = [...s].filter((h) => 'aıeiouöüâîû'.includes(h)).at(-1) ?? 'e';
  const ek = 'aıâ'.includes(unlu) ? 'ın' : 'oûu'.includes(unlu) ? 'un' : 'öü'.includes(unlu) ? 'ün' : 'in';
  return `${ad.trim()}'${s.endsWith(unlu) ? 'n' : ''}${ek}`;
}

/** "Elif Naz" → "Elif Naz'a", "Kerem" → "Kerem'e", "Ayşe" → "Ayşe'ye" */
export function yonelme(ad: string) {
  const s = kucuk(ad);
  const unlu = [...s].filter((h) => 'aıeiouöüâîû'.includes(h)).at(-1) ?? 'e';
  return `${ad.trim()}'${s.endsWith(unlu) ? 'y' : ''}${'aıouâû'.includes(unlu) ? 'a' : 'e'}`;
}

const SAYI_EKI = { on: ['', 'u', 'si', 'u', 'ı', 'si', 'ı', 'i', 'i', 'ı'], bir: ['', 'i', 'si', 'ü', 'ü', 'i', 'sı', 'si', 'i', 'u'] };
/** 17 → "17'si", 13 → "13'ü", 20 → "20'si". 0-99 arası. */
export const sayiIyelik = (n: number) => `${n}'${n === 0 ? 'ı' : n % 10 ? SAYI_EKI.bir[n % 10] : SAYI_EKI.on[n / 10]}`;
