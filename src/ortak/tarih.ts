const DILIM = 'Europe/Istanbul';

/** YYYY-AA-GG. Telefonun saat dilimi farklı olsa da gün İstanbul'a göre değişir. */
export const bugunTarihi = (an = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: DILIM }).format(an);

/** "24 Aralık Perşembe" */
export function uzunTarih(tarih: string) {
  const parca = new Intl.DateTimeFormat('tr-TR', { timeZone: 'UTC', day: 'numeric', month: 'long', weekday: 'long' }).formatToParts(new Date(tarih + 'T00:00:00Z'));
  const al = (tur: string) => parca.find((p) => p.type === tur)?.value ?? '';
  return `${al('day')} ${al('month')} ${al('weekday')}`;
}
