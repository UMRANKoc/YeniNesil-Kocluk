// YouTube'un yanıt biçiminin taklidi. Listeler, kanallar ve videolar uydurmadır.
const video = (id, title, duration, ek = {}) => ({ id, snippet: { title, channelTitle: 'Örnek Kanal' }, contentDetails: { duration }, status: { privacyStatus: 'public', embeddable: true, madeForKids: false, ...ek } });
const VIDEOLAR = [
  video('uslu0000001', 'Üslü İfadeler 1 | 8. Sınıf Matematik', 'PT15M10S'),
  video('uslu0000002', 'Üslü İfadelerde Çarpma - 8. Sınıf', 'PT18M', { embeddable: false }),
  video('kok00000001', 'KAREKÖKLÜ İFADELER 1', 'PT17M', { madeForKids: true }),
  video('tanitim0001', 'Kampa hoş geldiniz', 'PT4M'),
  video('gizli000001', 'Gizli video', 'PT5M', { privacyStatus: 'private' }),
  video('canli000001', 'Canlı yayın', 'P0D'),
  video('kok00000002', 'Kareköklü İfadeler soru çözümü', 'PT1H2M3S'),
  video('tekvideo001', 'Çözüm videosu', 'PT12M'),
];
const LISTELER = { PLornekliste01: { ad: '8. Sınıf Matematik Kampı', idler: VIDEOLAR.slice(0, 7).map((v) => v.id) } };

export function youtube(gelen, giden) {
  const u = new URL(gelen.url, 'http://x');
  const p = u.searchParams;
  const yaz = (kod, v) => giden.writeHead(kod, { 'content-type': 'application/json' }).end(JSON.stringify(v));
  if (gelen.headers['x-goog-api-key'] !== 'uydurma') return yaz(400, { error: { errors: [{ reason: 'badRequest' }] } });
  const yol = u.pathname.split('/').at(-1);
  if (yol === 'videos') return yaz(200, { items: VIDEOLAR.filter((v) => p.get('id').split(',').includes(v.id)) });
  const l = LISTELER[p.get('id') ?? p.get('playlistId')];
  if (yol === 'playlists') return yaz(200, { items: l ? [{ snippet: { title: l.ad, channelTitle: 'Örnek Kanal' } }] : [] });
  if (yol !== 'playlistItems' || !l) return yaz(404, { error: { errors: [{ reason: 'playlistNotFound' }] } });
  // İki sayfa, sayfalama da denensin.
  const bas = Number(p.get('pageToken') ?? 0);
  return yaz(200, { items: l.idler.slice(bas, bas + 4).map((videoId) => ({ contentDetails: { videoId } })), ...(bas + 4 < l.idler.length && { nextPageToken: String(bas + 4) }) });
}
