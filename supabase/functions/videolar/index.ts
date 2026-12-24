// Koçun yapıştırdığı YouTube bağlantısındaki videoları getirir ve ortak listeye yazar.
// YouTube anahtarı yalnız burada durur (YOUTUBE_ANAHTARI gizli ayarı), siteye hiç gitmez. YouTube'a öğrenciyle ilgili hiçbir bilgi gönderilmez.
// "yenile" işini zamanlanmış çağrı yapar: YouTube bilgisi 30 günden eski tutulmaz, silinen video bulunur.

const ADRES = Deno.env.get('SUPABASE_URL')!;
const GIZLI: string = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}').default ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
const ANAHTAR = Deno.env.get('YOUTUBE_ANAHTARI') ?? '';
/** Yalnız denemede değişir. */
const YOUTUBE = Deno.env.get('YOUTUBE_ADRESI') ?? 'https://www.googleapis.com/youtube/v3';
const SITELER = (Deno.env.get('SITE_ADRESI') ?? '').split(',').map((s) => s.trim()).filter(Boolean);
const EN_COK_VIDEO = 400;

class Red extends Error {
  constructor(readonly neden: 'oturum' | 'yetki' | 'istek' | 'kurulmadi', readonly kod = 400) { super(neden); }
}

type Video = { id: string; baslik: string; sn: number; gomulebilir: boolean; cocuk: boolean };

async function vt<T>(ad: string, govde: unknown, yetki = GIZLI, sema = 'sunucu'): Promise<T> {
  const y = await fetch(`${ADRES}/rest/v1/rpc/${ad}`, {
    method: 'POST',
    headers: { apikey: GIZLI, Authorization: `Bearer ${yetki}`, 'Content-Type': 'application/json', 'Content-Profile': sema },
    body: JSON.stringify(govde),
  });
  const metin = await y.text();
  if (y.status === 401) throw new Red('oturum', 401);
  if (!y.ok) throw new Error(`${ad}: ${y.status} ${metin.slice(0, 200)}`);
  return (metin ? JSON.parse(metin) : null) as T;
}

/** null: gizli ya da silinmiş. */
async function sor(yol: string, p: Record<string, string>) {
  // Anahtar adrese değil başlığa yazılır ki günlüğe düşmesin.
  const y = await fetch(`${YOUTUBE}/${yol}?${new URLSearchParams(p)}`, { headers: { 'x-goog-api-key': ANAHTAR }, signal: AbortSignal.timeout(10_000) });
  if (y.status === 404) return null;
  const v = await y.json().catch(() => null);
  if (y.ok) return v;
  if (y.status === 403 && ['playlistItemsNotAccessible', 'playlistForbidden'].includes(v?.error?.errors?.[0]?.reason)) return null;
  throw new Error(`YouTube ${yol}: ${y.status} ${v?.error?.errors?.[0]?.reason ?? ''}`);
}

/** "PT1H2M3S" */
function saniye(s: string) {
  const m = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(s ?? '');
  return m ? Number(m[1] ?? 0) * 86400 + Number(m[2] ?? 0) * 3600 + Number(m[3] ?? 0) * 60 + Number(m[4] ?? 0) : 0;
}

type Bilgi = Video & { kanal: string };
/** Açılamayan video yanıtta yer almaz. */
async function videolar(idler: string[]): Promise<Bilgi[]> {
  const sonuc: Bilgi[] = [];
  for (let i = 0; i < idler.length; i += 50) {
    const v = await sor('videos', { part: 'snippet,contentDetails,status', id: idler.slice(i, i + 50).join(','), maxResults: '50' });
    for (const x of v?.items ?? []) {
      const sn = saniye(x.contentDetails?.duration);
      // Canlı yayının süresi yoktur, plana konamaz.
      if (x.status?.privacyStatus === 'private' || !sn) continue;
      sonuc.push({ id: x.id, baslik: x.snippet?.title || 'Adsız video', kanal: x.snippet?.channelTitle ?? '', sn, gomulebilir: x.status?.embeddable !== false, cocuk: x.status?.madeForKids === true });
    }
  }
  return idler.flatMap((id) => sonuc.find((x) => x.id === id) ?? []);
}

async function listeOku(liste: string) {
  const l = (await sor('playlists', { part: 'snippet', id: liste }))?.items?.[0]?.snippet;
  if (!l) return null;
  const idler: string[] = [];
  let sayfa = '';
  do {
    const v = await sor('playlistItems', { part: 'contentDetails', playlistId: liste, maxResults: '50', ...(sayfa && { pageToken: sayfa }) });
    if (!v) return null;
    for (const x of v.items ?? []) if (x.contentDetails?.videoId) idler.push(x.contentDetails.videoId);
    sayfa = v.nextPageToken ?? '';
  } while (sayfa && idler.length < EN_COK_VIDEO);
  return { ad: String(l.title ?? ''), kanal: String(l.channelTitle ?? ''), videolar: await videolar([...new Set(idler)].slice(0, EN_COK_VIDEO)) };
}

/** Adres bizim çektiğimiz bir yer değildir; içinden yalnız numaralar alınır. */
function numaralar(ham: unknown): { liste?: string; video?: string } {
  if (typeof ham !== 'string' || ham.length > 500) throw new Red('istek');
  let u: URL;
  try { u = new URL(/^https?:\/\//i.test(ham.trim()) ? ham.trim() : 'https://' + ham.trim()); } catch { throw new Red('istek'); }
  const yer = u.hostname.toLowerCase().replace(/^(www|m)\./, '');
  if (yer !== 'youtube.com' && yer !== 'youtu.be') throw new Red('istek');
  const liste = u.searchParams.get('list') ?? '';
  const video = yer === 'youtu.be' ? u.pathname.slice(1) : u.searchParams.get('v') ?? /^\/(?:shorts|live)\/([\w-]+)/.exec(u.pathname)?.[1] ?? '';
  if (/^[\w-]{10,64}$/.test(liste)) return { liste };
  if (/^[\w-]{11}$/.test(video)) return { video };
  throw new Red('istek');
}

async function getir(govde: Record<string, unknown>, yetki: string) {
  if (!yetki) throw new Red('oturum', 401);
  // Kimin sorduğuna veritabanı bakar: yalnız ikinci adımı geçmiş koç.
  const p_koc = await vt<string | null>('koc_kimligi', {}, yetki, 'public');
  if (!p_koc) throw new Red('yetki', 403);
  const { liste, video } = numaralar(govde.baglanti);
  if (!ANAHTAR) throw new Red('kurulmadi', 409);
  let l: { ad: string; kanal: string; videolar: Bilgi[] } | null;
  if (liste) l = await listeOku(liste);
  else {
    const [v] = await videolar([video!]);
    l = v ? { ad: v.baslik, kanal: v.kanal, videolar: [v] } : null;
  }
  if (!l?.videolar.length) return { kamp: null };
  return { kamp: await vt<string>('kamp_listesi_yaz', { p_koc, p_liste: liste ?? 'v:' + video, p_ad: l.ad, p_kanal: l.kanal, p_videolar: l.videolar.map(({ kanal: _, ...v }) => v) }) };
}

async function yenile(yetki: string) {
  if (yetki !== GIZLI) throw new Red('yetki', 403);
  if (!ANAHTAR) throw new Red('kurulmadi', 409);
  const p_sorulan = await vt<string[]>('eskiyen_videolar', {});
  if (!p_sorulan.length) return { sorulan: 0, kalkan: 0 };
  return { sorulan: p_sorulan.length, kalkan: await vt<number>('videolari_yenile', { p_sorulan, p_videolar: (await videolar(p_sorulan)).map(({ kanal: _, ...v }) => v) }) };
}

Deno.serve(async (istek) => {
  const kaynak = istek.headers.get('origin') ?? '';
  const baslik = {
    'Access-Control-Allow-Origin': SITELER.includes(kaynak) ? kaynak : SITELER[0] ?? 'null',
    'Access-Control-Allow-Headers': 'authorization, apikey, content-type',
    'Cache-Control': 'no-store',
    'Content-Type': 'application/json',
    Vary: 'Origin',
  };
  if (istek.method === 'OPTIONS') return new Response(null, { status: 204, headers: baslik });
  const yanit = (veri: unknown, status = 200) => new Response(JSON.stringify(veri), { status, headers: baslik });
  try {
    const govde = istek.method === 'POST' ? await istek.json().catch(() => null) : null;
    const yetki = (istek.headers.get('authorization') ?? '').replace(/^Bearer /, '');
    if (govde?.is === 'getir') return yanit(await getir(govde, yetki));
    if (govde?.is === 'yenile') return yanit(await yenile(yetki));
    throw new Red('istek');
  } catch (e) {
    if (e instanceof Red) return yanit({ hata: e.neden }, e.kod);
    console.error(e instanceof Error ? e.message : 'bilinmeyen hata');
    return yanit({ hata: 'sunucu' }, 500);
  }
});
