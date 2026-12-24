// Sırası gelen hatırlatmaları telefonlara gönderir. Yalnız zamanlanmış çağrı kullanır.
// Kime, ne zaman gideceğine veritabanı karar verir (sunucu.hatirlatmalar); burada yazılır, şifrelenir ve gönderilir.
import { gonder, type Cihaz } from '../_shared/bildirim.ts';
import { hatirlatmaYazisi, type HatirlatmaTuru } from '../_shared/hatirlatmaYazisi.ts';

const ADRES = Deno.env.get('SUPABASE_URL')!;
const GIZLI: string = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}').default ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
/** Yalnız yerel denemede dolu: Google ve Apple yerine buraya gider. */
const YER = Deno.env.get('BILDIRIM_ADRESI');
/** Aynı anda bu kadar telefon. */
const ORTAKLASA = 20;

interface Giden extends Cihaz { rol: 'ogrenci' | 'veli'; tur: HatirlatmaTuru; saat: string | null; omur: number }

async function sunucu(ad: string, govde: unknown) {
  const y = await fetch(`${ADRES}/rest/v1/rpc/${ad}`, { method: 'POST', headers: { apikey: GIZLI, Authorization: `Bearer ${GIZLI}`, 'Content-Type': 'application/json', 'Content-Profile': 'sunucu' }, body: JSON.stringify(govde) });
  const metin = await y.text();
  if (!y.ok) throw new Error(`${ad}: ${y.status} ${metin.slice(0, 200)}`);
  return metin ? JSON.parse(metin) : null;
}

Deno.serve(async (istek) => {
  const yanit = (veri: unknown, status = 200) => new Response(JSON.stringify(veri), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
  if (istek.method !== 'POST' || istek.headers.get('authorization') !== `Bearer ${GIZLI}`) return yanit({ hata: 'yetki' }, 403);
  const vapid = { acik: Deno.env.get('BILDIRIM_ACIK') ?? '', gizli: Deno.env.get('BILDIRIM_GIZLI') ?? '', sahibi: Deno.env.get('BILDIRIM_SAHIBI') ?? '' };
  // Anahtar yokken sorulmaz: sorulan hatırlatma gitmiş sayılır.
  if (!vapid.acik || !vapid.gizli || !vapid.sahibi) return yanit({ hata: 'kurulmadi' }, 503);
  try {
    const liste: Giden[] = await sunucu('hatirlatmalar', {});
    const say = { gitti: 0, bitti: 0, olmadi: 0 };
    const biten: string[] = [];
    for (let i = 0; i < liste.length; i += ORTAKLASA)
      await Promise.all(liste.slice(i, i + ORTAKLASA).map(async (g) => {
        const s = await gonder(g, { ...hatirlatmaYazisi(g.tur, g.rol, g.saat ?? undefined), tur: g.tur }, g.omur, g.tur, vapid, YER);
        say[s]++;
        if (s === 'bitti') biten.push(g.adres);
      }));
    if (biten.length) await sunucu('bildirim_cihazlari_sil', { p_adresler: biten });
    return yanit(say);
  } catch (e) {
    console.error(e instanceof Error ? e.message : 'bilinmeyen hata');
    return yanit({ hata: 'sunucu' }, 500);
  }
});
