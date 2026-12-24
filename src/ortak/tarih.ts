const DILIM = 'Europe/Istanbul';

/** YYYY-AA-GG. Telefonun saat dilimi farklı olsa da gün İstanbul'a göre değişir. */
export const bugunTarihi = (an = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: DILIM }).format(an);

/** "24 Aralık Perşembe" */
export function uzunTarih(tarih: string) {
  const parca = new Intl.DateTimeFormat('tr-TR', { timeZone: 'UTC', day: 'numeric', month: 'long', weekday: 'long' }).formatToParts(new Date(tarih + 'T00:00:00Z'));
  const al = (tur: string) => parca.find((p) => p.type === tur)?.value ?? '';
  return `${al('day')} ${al('month')} ${al('weekday')}`;
}

/** Verilen günden sonraki n. iş günü. Cumadan sonra pazartesi gelir. */
export function isGunuSonra(tarih: string, n = 1) {
  const d = new Date(tarih + 'T00:00:00Z');
  while (n > 0) {
    d.setUTCDate(d.getUTCDate() + 1);
    if (d.getUTCDay() % 6) n--;
  }
  return d.toISOString().slice(0, 10);
}

/** Sıradaki iş günü yarınsa "Yarın", değilse "Pazartesi". */
export const sonrakiGunAdi = (tarih: string) => (Date.parse(isGunuSonra(tarih)) - Date.parse(tarih) > 86_400_000 ? 'Pazartesi' : 'Yarın');

/** "11.05" */
export const saatYaz = (an = new Date()) => new Intl.DateTimeFormat('tr-TR', { timeZone: DILIM, hour: '2-digit', minute: '2-digit' }).format(an).replace(':', '.');

const GUN_MS = 86_400_000;
export const gunFarki = (once: string, sonra: string) => (Date.parse(sonra) - Date.parse(once)) / GUN_MS;
export const gunEkle = (tarih: string, n: number) => new Date(Date.parse(tarih) + n * GUN_MS).toISOString().slice(0, 10);

/** Pazartesi 0, pazar 6. */
export const haftaninGunu = (tarih: string) => (new Date(tarih).getUTCDay() + 6) % 7;

/** Programı yazılacak haftanın pazartesisi. Perşembeden itibaren gelecek haftadır. */
export function programHaftasi(tarih: string) {
  const g = haftaninGunu(tarih);
  return gunEkle(tarih, (g >= 3 ? 7 : 0) - g);
}

/** Pazartesisi verilen hafta: "21-27 Aralık" ya da "28 Aralık - 3 Ocak" */
export const haftaYazisi = (hafta: string) => gunAraligi(hafta, gunEkle(hafta, 6));

export function gunAraligi(ilk: string, sonuncu: string) {
  const [bas, son] = [kisaTarih(ilk), kisaTarih(sonuncu)];
  return bas.split(' ')[1] === son.split(' ')[1] ? `${bas.split(' ')[0]}-${son}` : `${bas} - ${son}`;
}

/** "28 Aralık" */
export const kisaTarih = (tarih: string) => new Intl.DateTimeFormat('tr-TR', { timeZone: 'UTC', day: 'numeric', month: 'long' }).format(new Date(tarih));
