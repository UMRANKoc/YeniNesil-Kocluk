import { describe, expect, it } from 'vitest';
import { coz, kodla, sifrele, vapidBasligi } from '../../supabase/functions/_shared/bildirim';
import { hatirlatmaYazisi } from '../../supabase/functions/_shared/hatirlatmaYazisi';

const jwk = (acik: string) => ({ kty: 'EC', crv: 'P-256', x: kodla(coz(acik).subarray(1, 33)), y: kodla(coz(acik).subarray(33)) });

describe('hatırlatma bildirimi', () => {
  it('standardın örneğiyle birebir aynı şifreler (RFC 8291, bölüm 5)', async () => {
    const acik = 'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8';
    const p256 = { name: 'ECDH', namedCurve: 'P-256' };
    const cift = {
      publicKey: await crypto.subtle.importKey('raw', coz(acik), p256, true, []),
      privateKey: await crypto.subtle.importKey('jwk', { ...jwk(acik), d: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw' }, p256, false, ['deriveBits']),
    };
    const s = await sifrele('When I grow up, I want to be a watermelon', { p256dh: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4', auth: 'BTBZMqHH6r4Tts7J_aSIgg' }, cift, coz('DGv6ra1nlYgDCS1FRnbzlw'));
    expect(kodla(s)).toBe('DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN');
  });

  it('bildirim sunucusu imzayı doğrular', async () => {
    const c = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
    const acik = kodla(new Uint8Array(await crypto.subtle.exportKey('raw', c.publicKey)));
    const gizli = (await crypto.subtle.exportKey('jwk', c.privateKey)).d!;
    const b = await vapidBasligi('https://fcm.googleapis.com/fcm/send/abc', { acik, gizli, sahibi: 'mailto:ornek@ornek.invalid' }, 0);
    const [, bas, govde, imza, k] = /^vapid t=([\w-]+)\.([\w-]+)\.([\w-]+), k=([\w-]+)$/.exec(b)!;
    expect(k).toBe(acik);
    expect(JSON.parse(new TextDecoder().decode(coz(govde)))).toEqual({ aud: 'https://fcm.googleapis.com', exp: 43200, sub: 'mailto:ornek@ornek.invalid' });
    expect(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, c.publicKey, coz(imza), new TextEncoder().encode(`${bas}.${govde}`))).toBe(true);
  });

  it('öğrenciye sen, veliye siz der; görüşmede yalnız saat yazar', () => {
    expect(hatirlatmaYazisi('gorusme', 'ogrenci', '13.20')).toEqual({ metin: 'Bugün 13.20 için görüşmen var.', yol: 'gorusme' });
    expect(hatirlatmaYazisi('gorusme', 'veli', '13.20')).toEqual({ metin: 'Bugün 13.20 için görüşmeniz var.', yol: 'randevu' });
    expect(hatirlatmaYazisi('mesaj', 'veli').metin).toBe('Yeni mesajınız var.');
  });
});
