import { createDecipheriv, createECDH, hkdfSync, randomBytes } from 'node:crypto';
import { beforeAll, describe, expect, it } from 'vitest';
import type { Hesap } from '../../../src/servis/tipler';
import { sunucuServisi as servis } from '../../../src/servis/sunucu';
import { gir, kimlik, sifreVer } from './yardimci';

const KAPI = 'http://localhost:55421';
/** Telefonun taklidi: tarayıcının ürettiği anahtarlar. */
function telefon(ad: string) {
  const e = createECDH('prime256v1');
  const p256dh = e.generateKeys();
  const auth = randomBytes(16);
  return {
    cihaz: { adres: 'https://fcm.googleapis.com/fcm/send/' + ad, p256dh: p256dh.toString('base64url'), auth: auth.toString('base64url') },
    ac(govde: string) {
      const b = Buffer.from(govde, 'base64url');
      const [tuz, onun, sifreli] = [b.subarray(0, 16), b.subarray(21, 86), b.subarray(86)];
      const h = (t: Buffer, g: Buffer, i: Buffer | string, n: number) => Buffer.from(hkdfSync('sha256', g, t, i, n));
      const ana = h(auth, e.computeSecret(onun), Buffer.concat([Buffer.from('WebPush: info\0'), p256dh, onun]), 32);
      const c = createDecipheriv('aes-128-gcm', h(tuz, ana, 'Content-Encoding: aes128gcm\0', 16), h(tuz, ana, 'Content-Encoding: nonce\0', 12));
      c.setAuthTag(sifreli.subarray(-16));
      const acik = Buffer.concat([c.update(sifreli.subarray(0, -16)), c.final()]);
      return JSON.parse(acik.subarray(0, -1).toString());
    },
  };
}
const gelenler = async (): Promise<{ yol: string; baslik: Record<string, string>; govde: string }[]> => (await fetch(KAPI + '/bildirim')).json();
const cagir = (anahtar = process.env.SUNUCU_ANAHTARI!) => fetch(KAPI + '/functions/v1/hatirlat', { method: 'POST', headers: { Authorization: `Bearer ${anahtar}`, 'Content-Type': 'application/json' }, body: '{"is":"gonder"}' });

let h: Hesap;
let yazisma = '';
const t = telefon('telefon');
const olu = telefon('bitti');
beforeAll(async () => {
  for (const k of ['elif', 'deniz']) await sifreVer(k);
}, 60_000);

describe('hatırlatmalar', () => {
  it('öğrenci açar, saatini seçer', async () => {
    h = await gir('elif');
    expect(await servis.hatirlatmaOku(h)).toEqual({ gorev: true, saat: 17, gorusme: true, mesaj: true, ozet: true });
    // Yalnız mesaj denenir; öbürleri saate bağlıdır ve veritabanı testinde denenir.
    expect(await servis.hatirlatmaYaz(h, { gorev: false, saat: 19, gorusme: false, mesaj: true, ozet: true })).toMatchObject({ gorev: false, saat: 19 });
    await servis.hatirlatmaCihazi(h, t.cihaz);
    await servis.hatirlatmaCihazi(h, olu.cihaz);
    await expect(servis.hatirlatmaCihazi(h, { ...t.cihaz, adres: 'http://localhost/x' })).rejects.toThrow('gönderilemiyor');
  });
  it('koçun mesajı telefona şifreli ve yazısı olmadan gider', async () => {
    await servis.mesajYaz(h, { tur: 'oku', yazisma: (await servis.mesajlariOku(h)).yazismalar[0].id, an: Date.now() });
    await cagir();
    await gelenler();
    const elif = await kimlik('elif');
    const k = await gir('deniz');
    const kutu = (await servis.mesajlariOku(k)).yazismalar.find((y) => y.ogrenciId === elif && !y.veli)!;
    yazisma = kutu.id;
    await servis.mesajYaz(k, { tur: 'gonder', yazisma, id: crypto.randomUUID(), an: Date.now(), yazi: 'Gizli kalacak yazı' });
    expect(await (await cagir()).json()).toEqual({ gitti: 1, bitti: 1, olmadi: 0 });
    const g = (await gelenler()).find((x) => x.yol === '/bildirim/fcm/send/telefon')!;
    expect(g.baslik).toMatchObject({ 'content-encoding': 'aes128gcm', topic: 'mesaj', authorization: expect.stringMatching(/^vapid t=/) });
    expect(Number(g.baslik.ttl)).toBeGreaterThan(0);
    expect(t.ac(g.govde)).toEqual({ metin: 'Yeni mesajın var.', yol: 'mesajlar', tur: 'mesaj' });
  });
  it('ikinci çağrıda bir daha gitmez; okuyunca yenisi gider, biten telefon silinmiştir', async () => {
    expect(await (await cagir()).json()).toEqual({ gitti: 0, bitti: 0, olmadi: 0 });
    expect(await gelenler()).toEqual([]);
    h = await gir('elif');
    await servis.mesajYaz(h, { tur: 'oku', yazisma, an: Date.now() });
    const k = await gir('deniz');
    await servis.mesajYaz(k, { tur: 'gonder', yazisma, id: crypto.randomUUID(), an: Date.now(), yazi: 'İkinci' });
    expect(await (await cagir()).json()).toEqual({ gitti: 1, bitti: 0, olmadi: 0 });
  });
  it('gizli anahtarı bilmeyen çağıramaz', async () => {
    expect((await cagir(process.env.ACIK_ANAHTAR)).status).toBe(403);
  });
});
