// İşlevlerin ayarları: veritabanının kasasında durur (sunucu.islev_ayarlari), kurulumda kendiliğinden yazılır.
// Aynı adlı ortam değişkeni varsa o geçerlidir; yerel denemede öyle verilir.

const ADRES = Deno.env.get('SUPABASE_URL')!;
/** Supabase'in işleve kendisinin verdiği gizli anahtar. Kimse elle yazmaz. */
export const GIZLI: string = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}').default ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

export interface Ayarlar {
  /** Sitenin adresleri. Boşsa hiçbir site çağıramaz. */
  siteler: string[];
  youtube: string;
  bildirim: { acik: string; gizli: string };
  /** Zamanlanmış çağrının anahtarı. */
  zamanlayici: string;
}

export async function sunucu<T>(ad: string, govde: unknown = {}): Promise<T> {
  const y = await fetch(`${ADRES}/rest/v1/rpc/${ad}`, { method: 'POST', headers: { apikey: GIZLI, Authorization: `Bearer ${GIZLI}`, 'Content-Type': 'application/json', 'Content-Profile': 'sunucu' }, body: JSON.stringify(govde) });
  const metin = await y.text();
  if (!y.ok) throw new Error(`${ad}: ${y.status} ${metin.slice(0, 200)}`);
  return metin ? JSON.parse(metin) : null;
}

const SURE = 60_000;
let son: { an: number; ayar: Promise<Ayarlar> } | undefined;

/** Bir dakika saklanır: adres değişince işlevler yeniden yüklenmez. */
export function ayarlar(): Promise<Ayarlar> {
  if (son && Date.now() - son.an < SURE) return son.ayar;
  const ayar = oku();
  son = { an: Date.now(), ayar };
  ayar.catch(() => (son = undefined));
  return ayar;
}
export const ayarlariUnut = () => (son = undefined);

async function oku(): Promise<Ayarlar> {
  const k = await sunucu<Record<string, string>>('islev_ayarlari');
  const al = (ad: string) => Deno.env.get(ad.toUpperCase()) ?? k[ad] ?? '';
  return {
    siteler: al('site_adresi').split(',').map((s) => s.trim()).filter(Boolean),
    youtube: al('youtube_anahtari'),
    bildirim: { acik: al('bildirim_acik'), gizli: al('bildirim_gizli') },
    zamanlayici: k.islev_anahtari ?? '',
  };
}

export const zamanlayiciMi = async (yetki: string) => !!yetki && (yetki === GIZLI || yetki === (await ayarlar()).zamanlayici);

/** Yanıtı yalnız kendi sitemiz okuyabilir. */
export async function kaynakBasligi(istek: Request) {
  const kaynak = istek.headers.get('origin') ?? '';
  // Ayar okunamazsa işlev yine yanıt verir, tarayıcı yanıtı siteye göstermez.
  const siteler = await ayarlar().then((a) => a.siteler, () => []);
  return { 'Access-Control-Allow-Origin': siteler.includes(kaynak) ? kaynak : siteler[0] ?? 'null', Vary: 'Origin' };
}
