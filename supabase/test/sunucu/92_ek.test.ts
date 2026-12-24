import { beforeAll, describe, expect, it, vi } from 'vitest';
import { KuralHatasi, type Hesap, type MesajEki, type MesajVerisi } from '../../../src/servis/tipler';
import { sunucuServisi as servis } from '../../../src/servis/sunucu';
import { gir, kimlik, sifreVer, tablo } from './yardimci';

// Küçültme tarayıcı ister; burada fotoğraf olduğu gibi gider ki sunucunun temizliği görülsün.
vi.mock('../../../src/mesaj/foto', () => ({ fotoKucult: async (f: File) => f }));

const ADRES = 'http://localhost:55421';
const bayt = (s: string) => [...Buffer.from(s, 'latin1')];
const parca = (tur: number, icerik: string) => [0xff, tur, 0, icerik.length + 2, ...bayt(icerik)];
const jpg = [0xff, 0xd8, ...parca(0xe0, 'JFIF\0\x01\x01'), ...parca(0xe1, 'Exif\0\0GPS 41.01 28.97'), ...parca(0xe2, 'ICC_PROFILE\0renk'), ...parca(0xfe, 'Elif evde çekti'), ...parca(0xda, 'x'), 1, 2, 3, 0xff, 0xd9, ...bayt('arkadaki video')];
const dosya = (ad: string, icerik: number[]) => new File([new Uint8Array(icerik)], ad);
const kutu = (v: MesajVerisi, ogr: string) => v.yazismalar.find((y) => y.ogrenciId === ogr && !y.veli)!;

let h: Hesap;
let elif = '';
let ekler: MesajEki[] = [];
const id = crypto.randomUUID();
beforeAll(async () => {
  for (const k of ['elif', 'deniz', 'mine']) await sifreVer(k);
  elif = await kimlik('elif');
}, 60_000);

describe('mesaj ekleri', () => {
  it('öğrenci fotoğraf ve PDF ekler, yazısız gönderir', async () => {
    h = await gir('elif');
    ekler = [await servis.mesajEkiYukle(h, dosya('soru.jpg', jpg)), await servis.mesajEkiYukle(h, dosya('../çözüm.pdf', bayt('%PDF-1.7 örnek')))];
    expect(ekler).toMatchObject([{ ad: 'soru.jpg', foto: true }, { ad: '..çözüm.pdf' }]);
    expect(await servis.mesajEkiAc(h, ekler[0].id)).toContain('/storage/v1/object/sign/');
    const v = await servis.mesajYaz(h, { tur: 'gonder', yazisma: kutu(await servis.mesajlariOku(h), elif).id, id, an: Date.now(), yazi: '', ekler });
    expect(kutu(v, elif).mesajlar.at(-1)).toMatchObject({ id, yazi: '', ekler });
  });
  it('adı değiştirilmiş başka dosya alınmaz', async () => {
    await expect(servis.mesajEkiYukle(h, dosya('resim.jpg', bayt('<script>')))).rejects.toThrow(KuralHatasi);
  });
  it('koç açar; konum, açıklama ve arkaya eklenen veri yoktur', async () => {
    h = await gir('deniz');
    const adres = (await servis.mesajEkiAc(h, ekler[0].id))!;
    const y = await fetch(adres);
    expect([y.status, y.headers.get('content-type')]).toEqual([200, 'image/jpeg']);
    const b = Buffer.from(await y.arrayBuffer());
    expect(b.toString('latin1')).not.toMatch(/GPS|Exif|evde|video/);
    expect(b.toString('latin1')).toContain('ICC_PROFILE');
    expect([b[0], b[1], b.at(-2), b.at(-1)]).toEqual([0xff, 0xd8, 0xff, 0xd9]);
    // Adresteki imza olmadan açılmaz.
    expect((await fetch(adres.split('?')[0])).ok).toBe(false);
  });
  it('öbür koç açamaz', async () => {
    h = await gir('mine');
    expect(await servis.mesajEkiAc(h, ekler[1].id)).toBeNull();
  });
  it('mesajı silinen dosya depodan da silinir', async () => {
    await tablo(`mesaj?id=eq.${id}`, 'DELETE');
    const anahtar = process.env.SUNUCU_ANAHTARI!;
    const temizle = (k: string) => fetch(ADRES + '/functions/v1/dosya', { method: 'POST', headers: { apikey: k, Authorization: `Bearer ${k}`, 'Content-Type': 'application/json' }, body: '{"is":"temizle"}' });
    expect((await temizle(process.env.VITE_SUPABASE_ANAHTARI!)).status).toBe(403);
    expect((await (await temizle(anahtar)).json()).silinen).toBeGreaterThanOrEqual(2);
    expect((await fetch(`${ADRES}/storage/v1/object/ekler/${ekler[0].id}`, { headers: { Authorization: `Bearer ${anahtar}` } })).ok).toBe(false);
  });
});
