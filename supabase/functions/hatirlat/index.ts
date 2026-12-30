// Sırası gelen hatırlatmaları telefonlara gönderir. Yalnız zamanlanmış çağrı kullanır.
// Kime, ne zaman gideceğine veritabanı karar verir (sunucu.hatirlatmalar); burada yazılır, şifrelenir ve gönderilir.
import { ayarlar, ayarlariUnut, sunucu, zamanlayiciMi } from '../_shared/ayar.ts';
import { gonder, kodla, type Cihaz } from '../_shared/bildirim.ts';
import { hatirlatmaYazisi, type HatirlatmaTuru } from '../_shared/hatirlatmaYazisi.ts';

/** Yalnız yerel denemede dolu: Google ve Apple yerine buraya gider. */
const YER = Deno.env.get('BILDIRIM_ADRESI');
/** Aynı anda bu kadar telefon. */
const ORTAKLASA = 20;

interface Giden extends Cihaz { rol: 'ogrenci' | 'veli'; tur: HatirlatmaTuru; saat: string | null; omur: number }

/** İlk çalıştırmada anahtar çifti üretilir ve kasaya yazılır. Aynı anda iki kez üretilirse ilk yazılan geçerlidir. */
async function vapidAnahtari() {
  const a = await ayarlar();
  if (a.bildirim.acik && a.bildirim.gizli) return a.bildirim;
  const cift = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign'])) as CryptoKeyPair;
  const p_acik = kodla(new Uint8Array(await crypto.subtle.exportKey('raw', cift.publicKey)));
  const { d: p_gizli } = await crypto.subtle.exportKey('jwk', cift.privateKey);
  ayarlariUnut();
  return sunucu<{ acik: string; gizli: string }>('bildirim_anahtari_kur', { p_acik, p_gizli });
}

Deno.serve(async (istek) => {
  const yanit = (veri: unknown, status = 200) => new Response(JSON.stringify(veri), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
  const yetki = (istek.headers.get('authorization') ?? '').replace(/^Bearer /, '');
  try {
    if (istek.method !== 'POST' || !(await zamanlayiciMi(yetki))) return yanit({ hata: 'yetki' }, 403);
    // Site adresi yokken sorulmaz: sorulan hatırlatma gitmiş sayılır.
    const [sahibi] = (await ayarlar()).siteler;
    const anahtar = await vapidAnahtari();
    if (!sahibi) return yanit({ hata: 'kurulmadi' }, 503);
    const vapid = { ...anahtar, sahibi };
    const liste = await sunucu<Giden[]>('hatirlatmalar');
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
