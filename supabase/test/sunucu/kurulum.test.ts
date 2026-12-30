import { describe, expect, it } from 'vitest';
import { sunucuServisi as servis } from '../../../src/servis/sunucu';
import type { Hesap } from '../../../src/servis/tipler';
import { cik, SIFRE, uygulamaKodu } from './yardimci';

const KAPI = 'http://localhost:55421';
const [KUL, JETON] = process.env.ILK_YONETICI!.split('|');
let ben: Hesap;
let anahtar = '';

/** Örnek veri yüklenmemiş, supabase/kur.mjs ile kurulmuş sunucu. */
describe('ilk kurulum', () => {
  it('ilk yönetici bağlantıyla şifresini seçer, ikinci adımı kurar', async () => {
    expect(KUL).toBe('ornek.yonetici');
    expect(await servis.davetOku(JETON)).toEqual({ durum: 'gecerli', tur: 'koc' });
    expect(await servis.davetDogrula(JETON, 'baska.yonetici')).toMatchObject({ tur: 'uymadi' });
    expect(await servis.davetDogrula(JETON, KUL)).toMatchObject({ tur: 'tamam' });
    expect(await servis.sifreBelirle(JETON, SIFRE)).toBeNull();
    expect(await servis.davetOku(JETON)).toMatchObject({ durum: 'kullanilmis' });
    const g = await servis.girisYap(KUL, SIFRE);
    if (g.tur !== 'kod' || !g.kur) throw new Error('ikinci adım kurulmadı');
    anahtar = g.kur.anahtar;
    const k = await servis.kodDogrula(g.islem, uygulamaKodu(anahtar));
    if (k.tur !== 'tamam') throw new Error(k.tur);
    ben = k.hesap;
  });

  it('uygulama boş açılır', async () => {
    const v = await servis.yonetimVerisi(ben);
    expect(v.hesaplar.map((k) => k.ad)).toEqual(['Örnek Kişi']);
    expect([v.paketler, v.istekler, v.tatilListesi]).toEqual([[], [], []]);
  });

  it('yönetici ilk koçu ve öğrenciyi ekler', async () => {
    const yap = async (hesap: object) => {
      const y = await servis.yonetimIsi(ben, { tur: 'hesapAc', hesap } as Parameters<typeof servis.yonetimIsi>[1]);
      if (y.hal !== 'tamam') throw new Error(JSON.stringify(y));
      return y;
    };
    const koc = await yap({ tur: 'koc', ad: 'Ece Hoca', brans: 'Fen', tel: '05000000012' });
    // Koç girmeden ona öğrenci verilemez.
    cik();
    await servis.davetDogrula(koc.sonuc.link!.replace('davet/', ''), koc.sonuc.kul!);
    await servis.sifreBelirle(koc.sonuc.link!.replace('davet/', ''), SIFRE);
    const g = await servis.girisYap(KUL, SIFRE);
    // Aynı uygulama kodu iki kez geçmez: sıradaki kod yazılır.
    const k = await servis.kodDogrula((g as { islem: string }).islem, uygulamaKodu(anahtar, Date.now() + 30_000));
    if (k.tur !== 'tamam') throw new Error(k.tur);
    ben = k.hesap;
    const o = await yap({ tur: 'ogrenci', ad: 'Can Örnek', sinif: '8', kocu: koc.sonuc.id, paket: '', veliAd: 'Hakan Örnek', veliTel: '05000000011' });
    expect(o.sonuc).toMatchObject({ kul: expect.stringMatching(/^can\.o\d\d$/), veliLink: expect.stringContaining('davet/') });
    expect(o.veri.hesaplar).toHaveLength(4);
  });

  it('zamanlanmış işlev kasadaki anahtarla çalışır, bildirim anahtarını kendisi üretir', async () => {
    const cagir = (a: string) => fetch(KAPI + '/functions/v1/hatirlat', { method: 'POST', headers: { Authorization: `Bearer ${a}` }, body: '{}' });
    expect((await cagir('yanlis')).status).toBe(403);
    expect(await servis.bildirimAnahtari(ben).catch(() => 'yetki')).toBe('yetki');
    expect(await (await cagir(process.env.ZAMANLAYICI!)).json()).toEqual({ gitti: 0, bitti: 0, olmadi: 0 });
    cik();
  });
});
