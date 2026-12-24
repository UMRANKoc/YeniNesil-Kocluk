// Mesaja eklenen fotoğraf ve PDF'i kapalı depoya koyar, açmak isteyene kısa süreli adres verir.
// Kimin yazabildiğine ve hangi dosyayı görebildiğine veritabanı bakar; bu işlev yalnız türü ölçer ve konum bilgisini siler.
// "temizle" işini zamanlanmış çağrı yapar: kaydı giden dosya depoda kalmaz.

const ADRES = Deno.env.get('SUPABASE_URL')!;
const GIZLI: string = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}').default ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
const SITELER = (Deno.env.get('SITE_ADRESI') ?? '').split(',').map((s) => s.trim()).filter(Boolean);
const EN_COK = 10_000_000;
/** Adres bu kadar saniye açılır. */
const SURE = 3600;
const TUR = { jpg: 'image/jpeg', pdf: 'application/pdf' } as const;

class Red extends Error {
  constructor(readonly neden: 'oturum' | 'yetki' | 'istek', readonly kod = 400) { super(neden); }
}

async function cagir(yol: string, ayar: RequestInit, yetki = GIZLI) {
  const y = await fetch(ADRES + yol, { ...ayar, headers: { apikey: GIZLI, Authorization: `Bearer ${yetki}`, 'Content-Type': 'application/json', ...ayar.headers } });
  const metin = await y.text();
  if (y.status === 401) throw new Red('oturum', 401);
  if (!y.ok) throw new Error(`${yol.split('?')[0]}: ${y.status} ${metin.slice(0, 200)}`);
  return metin ? JSON.parse(metin) : null;
}
const sunucu = (ad: string, govde: unknown) => cagir('/rest/v1/rpc/' + ad, { method: 'POST', headers: { 'Content-Profile': 'sunucu' }, body: JSON.stringify(govde) });

const baslar = (b: Uint8Array, imza: number[]) => imza.every((x, i) => b[i] === x);

/** Fotoğrafın yanında taşınan bilgiyi (konum, cihaz, tarih) atar, görüntüye dokunmaz. Yalnız renk ve biçim bilgisi kalır. */
export function fotoTemizle(b: Uint8Array): Uint8Array {
  const kalan: Uint8Array[] = [b.subarray(0, 2)];
  let i = 2;
  while (i + 4 <= b.length) {
    if (b[i] !== 0xff) throw new Red('istek');
    const tur = b[i + 1];
    // Buradan sonrası görüntünün kendisidir.
    if (tur === 0xda) return birlestir([...kalan, b.subarray(i, sonu(b))]);
    const son = i + 2 + b[i + 2] * 256 + b[i + 3];
    if (son > b.length || son < i + 4) throw new Red('istek');
    const ek = (tur >= 0xe1 && tur <= 0xef && tur !== 0xe2 && tur !== 0xee) || tur === 0xfe;
    // E2'de renk profili de durur, başka görüntüler de. Yalnız renk profili kalır.
    const renk = tur !== 0xe2 || new TextDecoder().decode(b.subarray(i + 4, i + 15)) === 'ICC_PROFILE';
    if (!ek && renk) kalan.push(b.subarray(i, son));
    i = son;
  }
  throw new Red('istek');
}
/** Görüntü bittikten sonra eklenmiş veri (hareketli fotoğraf, ikinci resim) alınmaz. */
function sonu(b: Uint8Array) {
  for (let i = b.length - 2; i > 0; i--) if (b[i] === 0xff && b[i + 1] === 0xd9) return i + 2;
  throw new Red('istek');
}
function birlestir(l: Uint8Array[]) {
  const s = new Uint8Array(l.reduce((t, x) => t + x.length, 0));
  let i = 0;
  for (const x of l) { s.set(x, i); i += x.length; }
  return s;
}

async function yukle(istek: Request, yetki: string) {
  if (!yetki) throw new Red('oturum', 401);
  if (Number(istek.headers.get('content-length') ?? 0) > EN_COK + 10_000) throw new Red('istek');
  const p_hesap = await cagir('/rest/v1/rpc/ek_sahibi', { method: 'POST', body: '{}' }, yetki);
  if (!p_hesap) throw new Red('yetki', 403);
  const form = await istek.formData().catch(() => null);
  const dosya = form?.get('dosya');
  if (!(dosya instanceof File) || !dosya.size || dosya.size > EN_COK) throw new Red('istek');
  let veri = new Uint8Array(await dosya.arrayBuffer());
  // Adına değil içine bakılır.
  const tur = baslar(veri, [0xff, 0xd8, 0xff]) ? 'jpg' : baslar(veri, [0x25, 0x50, 0x44, 0x46, 0x2d]) ? 'pdf' : null;
  if (!tur) throw new Red('istek');
  if (tur === 'jpg') veri = fotoTemizle(veri);
  // deno-lint-ignore no-control-regex
  const ad = dosya.name.replace(/[\u0000-\u001f/\\]/g, '').trim().slice(-120) || 'Dosya';
  const id = crypto.randomUUID();
  await cagir(`/storage/v1/object/ekler/${id}`, { method: 'POST', headers: { 'Content-Type': TUR[tur], 'Cache-Control': 'max-age=3600' }, body: veri });
  await sunucu('ek_yaz', { p_hesap, p_id: id, p_ad: ad, p_tur: tur, p_boyut: veri.length });
  return { id, ad, boyut: veri.length, ...(tur === 'jpg' && { foto: true }) };
}

async function ac(govde: Record<string, unknown>, yetki: string) {
  if (!yetki) throw new Red('oturum', 401);
  if (typeof govde.ek !== 'string' || !/^[\da-f-]{36}$/.test(govde.ek)) throw new Red('istek');
  // Önce bekleyene bakılır: arada gönderilen dosya ikisinde birden kaçmasın.
  const gorur = await cagir('/rest/v1/rpc/bekleyen_ekim', { method: 'POST', body: JSON.stringify({ p_ek: govde.ek }) }, yetki)
    || (await cagir(`/rest/v1/mesaj_eki?id=eq.${govde.ek}&select=id`, { method: 'GET' }, yetki)).length > 0;
  if (!gorur) return { adres: null };
  const { signedURL } = await cagir(`/storage/v1/object/sign/ekler/${govde.ek}`, { method: 'POST', body: JSON.stringify({ expiresIn: SURE }) });
  return { adres: '/storage/v1' + signedURL };
}

async function temizle(yetki: string) {
  if (yetki !== GIZLI) throw new Red('yetki', 403);
  const p_idler: string[] = await sunucu('silinecek_dosyalar', {});
  if (!p_idler.length) return { silinen: 0 };
  await cagir('/storage/v1/object/ekler', { method: 'DELETE', body: JSON.stringify({ prefixes: p_idler }) });
  await sunucu('dosyalar_silindi', { p_idler });
  return { silinen: p_idler.length };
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
    if (istek.method !== 'POST') throw new Red('istek');
    const yetki = (istek.headers.get('authorization') ?? '').replace(/^Bearer /, '');
    if (istek.headers.get('content-type')?.startsWith('multipart/form-data')) return yanit(await yukle(istek, yetki));
    const govde = await istek.json().catch(() => null);
    if (govde?.is === 'ac') return yanit(await ac(govde, yetki));
    if (govde?.is === 'temizle') return yanit(await temizle(yetki));
    throw new Red('istek');
  } catch (e) {
    if (e instanceof Red) return yanit({ hata: e.neden }, e.kod);
    console.error(e instanceof Error ? e.message : 'bilinmeyen hata');
    return yanit({ hata: 'sunucu' }, 500);
  }
});
