import { beforeAll, describe, expect, it } from 'vitest';
import { bugunTarihi, gunEkle, haftaninGunu, programHaftasi } from '../../../src/ortak/tarih';
import { yeniTaslak } from '../../../src/program/mantik';
import { KuralHatasi, type Hesap, type ProgramBilgisi, type ProgramTaslagi } from '../../../src/servis/tipler';
import { sunucuServisi as servis } from '../../../src/servis/sunucu';
import { gir, kimlik, sifreVer, tablo } from './yardimci';

const hafta = programHaftasi(bugunTarihi());
const buHafta = gunEkle(bugunTarihi(), -haftaninGunu(bugunTarihi()));
let elif = '';
let kerem = '';

beforeAll(async () => {
  for (const k of ['elif', 'kerem', 'deniz', 'mine', 'sevgi']) await sifreVer(k);
  [elif, kerem] = [await kimlik('elif'), await kimlik('kerem')];
  // Konularına bağlı testleri olan bir kitap ve boş bir program haftası.
  const [ders] = await tablo('ders?ad=eq.Matematik&sinav=eq.LGS');
  const [konu] = await tablo(`konu?ders_id=eq.${ders.id}&onay_at=not.is.null`);
  const [kitap] = await tablo('kitap', 'POST', { ders_id: ders.id, ad: 'Örnek Matematik Kitabı', yayinevi: 'Örnek', basim_yili: 2026, sinif: '8', program: '2018' });
  const testler = await tablo('kitap_test', 'POST', [1, 2, 3, 4, 5, 6].map((sira) => ({ kitap_id: kitap.id, konu_id: konu.id, sira, ad: `Test ${sira}`, soru_sayisi: 12 })));
  await tablo('ogrenci_kitap', 'POST', { ogrenci_id: elif, kitap_id: kitap.id, tur: 'ana' });
  await tablo('test_plani', 'POST', testler.map((t: { id: string }) => ({ ogrenci_id: elif, kitap_test_id: t.id, plan: true })));
  await tablo(`haftalik_program?ogrenci_id=eq.${elif}&hafta_basi=gte.${hafta}`, 'DELETE');
  await tablo(`program_taslagi?ogrenci_id=in.(${elif},${kerem})`, 'DELETE');
  // Kerem ilk kez giriyor.
  await tablo(`haftalik_program?ogrenci_id=eq.${kerem}`, 'DELETE');
  await tablo(`baslangic_yaniti?ogrenci_id=eq.${kerem}`, 'DELETE');
});

describe('koçun haftalık programı', () => {
  let koc: Hesap;
  let b: ProgramBilgisi;
  let t: ProgramTaslagi;

  it('öneri öğrencinin kitabından ve geçmişinden kurulur', async () => {
    koc = await gir('deniz');
    const l = await servis.programListesi(koc);
    expect(l.hafta).toBe(hafta);
    expect(l.kisiler.map((k) => [k.ad, k.not])).toContainEqual(['Kerem', 'Günlerini bekliyor']);
    b = await servis.programOku(koc, elif);
    expect(b).toMatchObject({ durum: 'hazir', baslayan: [], ogrenci: { ad: 'Elif Naz', sinif: '8/A · Dershaneli' } });
    expect(b.ilkHafta).toBeUndefined();
    expect(b.konular.Matematik[0]).toMatchObject({ ad: 'Onaylı konu', kitap: 'Örnek Matematik Kitabı', sonTest: 6 });
    t = yeniTaslak(b);
    expect(t.gorevler.length).toBeGreaterThan(0);
  });

  it('taslak saklanır ama öğrenci görmez', async () => {
    t = { ...t, gerekce: 'Uydurma açıklama' };
    await servis.programKaydet(koc, elif, hafta, t);
    expect((await servis.programOku(koc, elif)).taslak).toEqual(t);
    const h = await servis.haftamOku(await gir('elif'));
    expect([h.bu, h.gelecek].find((x) => x.hafta === hafta)!.gorevler).toBeUndefined();
  });

  it('gönderilir, geri alınır, yeniden gönderilir', async () => {
    koc = await gir('deniz');
    b = await servis.programGonder(koc, elif, hafta, t);
    expect(b.gonderim?.geriAlinir).toBe(true);
    expect(b.taslak!.gorevler.map((x) => [x.id, x.gun]).sort()).toEqual(t.gorevler.map((x) => [x.id, x.gun]).sort());
    expect((await servis.programGeriCek(koc, elif, hafta)).gonderim).toBeUndefined();
    b = await servis.programGonder(koc, elif, hafta, t);
    expect(b.gonderim).toBeDefined();
    expect((await servis.programListesi(koc)).kisiler.some((k) => k.id === elif)).toBe(false);
    const [p] = await tablo(`haftalik_program?ogrenci_id=eq.${elif}&hafta_basi=eq.${hafta}`);
    expect(p.aciklama).toBe('Uydurma açıklama');
  });

  it('sınırı aşan program gitmez', async () => {
    const x = t.gorevler[0];
    const dolu = { ...t, gorevler: [1, 2, 3, 4, 5].map((n) => ({ ...x, id: 'f' + n })) };
    await expect(servis.programKaydet(koc, elif, hafta, dolu)).rejects.toThrow(KuralHatasi);
  });

  it('başka koç açamaz', async () => {
    await expect(servis.programOku(await gir('mine'), elif)).rejects.toThrow(KuralHatasi);
  });
});

describe('öğrencinin haftası', () => {
  it('gününü değiştirince görevleri taşınır, geri alınca döner', async () => {
    const h = await gir('elif');
    const yer = (v: Awaited<ReturnType<typeof servis.haftamOku>>) => [v.bu, v.gelecek].find((x) => x.hafta === hafta)!;
    const once = yer(await servis.haftamOku(h));
    expect(once.gorevler!.length).toBeGreaterThan(0);
    const gun = once.gorevler!.map((x) => x.gun).find((g) => g >= once.ilkGun && !once.tatiller.includes(g));
    if (gun === undefined) return;
    const sonra = yer(await servis.haftamYaz(h, { tur: 'gun', hafta, gun, hal: 'calisamaz' }));
    expect(sonra.gunler[gun]).toBe('calisamaz');
    expect(sonra.gorevler!.some((x) => x.gun === gun)).toBe(false);
    expect(sonra.gorevler!.length + sonra.sigmayan.length).toBe(once.gorevler!.length);
    const geri = yer(await servis.haftamYaz(h, { tur: 'geriAl', hafta }));
    expect(geri.gunler).toEqual(once.gunler);
    expect(geri.gorevler!.map((x) => [x.id, x.gun]).sort()).toEqual(once.gorevler!.map((x) => [x.id, x.gun]).sort());
    expect(geri.sigmayan).toEqual([]);
  });

  it('ilk girişte günlerini yazar, koç bakar ve ilk programı gönderir', async () => {
    const h = await gir('kerem');
    expect((await servis.bugunuGetir(h)).durum).toBe('ilkHafta');
    let v = await servis.haftamOku(h);
    expect(v).toMatchObject({ ilkKez: true, sinif: '8. sınıf, 2027 LGS', kitapYok: [] });
    const gunler = v.bu.gunler.map((x, g) => (g === 5 ? 'az' as const : x));
    v = await servis.haftamYaz(h, { tur: 'yanit', hafta: v.bu.hafta, yanit: 'boyle', gunler });
    expect(v.bu).toMatchObject({ yanit: 'boyle', gunler });
    v = await servis.haftamYaz(h, { tur: 'sinifYanlis' });
    v = await servis.haftamYaz(h, { tur: 'kitapYok', ders: 'Türkçe' });
    expect(v).toMatchObject({ sinifYanlis: true, kitapYok: ['Türkçe'] });

    const koc = await gir('deniz');
    let b = await servis.programOku(koc, kerem);
    expect(b.ilkHafta).toEqual({ sinif: '8. sınıf, 2027 LGS', sinifYanlis: true, bekliyor: true });
    expect((await servis.ilkHaftaKarari(koc, kerem, 'okundu')).ilkHafta!.bekliyor).toBe(true);
    await expect(servis.programGonder(koc, kerem, hafta, yeniTaslak(b))).rejects.toThrow(KuralHatasi);
    await servis.ilkHaftaKarari(koc, kerem, 'sinifKalsin');
    b = await servis.ilkHaftaKarari(koc, kerem, 'okundu');
    expect(b.ilkHafta).toMatchObject({ sinifYanlis: false, bekliyor: false });
    b = await servis.programGonder(koc, kerem, hafta, yeniTaslak(b));
    expect(b.gonderim).toBeDefined();
    expect(b.ilkHafta).toBeUndefined();
    expect((await servis.haftamOku(await gir('kerem'))).ilkKez).toBe(false);
  });
});

describe('Bugün', () => {
  /** Bugüne görev koyar; testin sonucu haftanın gününe bağlı kalmasın. */
  async function bugunuKur() {
    await tablo(`haftalik_program?ogrenci_id=eq.${elif}&hafta_basi=eq.${buHafta}`, 'DELETE');
    const [ders] = await tablo('ders?ad=eq.Matematik&sinav=eq.LGS');
    const [p] = await tablo('haftalik_program', 'POST', { ogrenci_id: elif, hafta_basi: buHafta, gonderildi_at: new Date().toISOString() });
    const ortak = { program_id: p.id, ogrenci_id: elif, gun: bugunTarihi(), ders_id: ders.id, sure_dk: 25, neden: 'Örnek' };
    return tablo('gorev', 'POST', [
      { ...ortak, sira: 1, tur: 'test', baslik: 'Üslü, 12 soru', soru_sayisi: 12, anahtar: 't1', ek: { konu: 'Üslü', is: 'test', no: 1 } },
      { ...ortak, sira: 2, tur: 'not', baslik: 'Not', soru_sayisi: null, anahtar: 'n1', ek: { konu: 'Üslü', is: 'not' } },
    ]);
  }

  it('günün görevleri gelir, işaret gider, düzelir ve geri alınır', async () => {
    await bugunuKur();
    const h = await gir('elif');
    let v = await servis.bugunuGetir(h);
    expect(v.durum).toBe('hazir');
    expect(v.program!.gorevler.map((g) => [g.gorev, g.soru])).toEqual([['Üslü, 12 soru', 12], ['Üslü: ders notunu gözden geçir', undefined]]);
    const [test, not] = v.program!.gorevler;
    await servis.isaretGonder(h, v.tarih, test.id, { durum: 'yarim', kac: 7, neden: 'Zaman yetmedi' });
    v = await servis.bugunuGetir(h);
    expect(v.isaretler[test.id]).toEqual({ durum: 'yarim', kac: 7, neden: 'Zaman yetmedi' });
    await servis.isaretGonder(h, v.tarih, test.id, { durum: 'yapildi', yanlis: 2, bos: 1 });
    await servis.isaretGonder(h, v.tarih, not.id, { durum: 'yapildi' });
    await servis.isaretGonder(h, v.tarih, not.id, null);
    v = await servis.bugunuGetir(h);
    expect(v.isaretler).toEqual({ [test.id]: { durum: 'yapildi', yanlis: 2, bos: 1 } });
    await expect(servis.isaretGonder(h, v.tarih, test.id, { durum: 'yapildi', yanlis: 12, bos: 5 })).rejects.toThrow(KuralHatasi);
  });

  it('koçun kapattığı görev değişmez', async () => {
    const h = await gir('elif');
    const v = await servis.bugunuGetir(h);
    const id = v.program!.gorevler[0].id;
    await tablo(`gorev_isareti?gorev_id=eq.${id}`, 'PATCH', { kontrol_at: new Date().toISOString() });
    await expect(servis.isaretGonder(h, v.tarih, id, { durum: 'yapilmadi' })).rejects.toThrow(KuralHatasi);
  });

  it('programı olmayan haftada söyler', async () => {
    await tablo(`haftalik_program?ogrenci_id=eq.${elif}&hafta_basi=eq.${buHafta}`, 'DELETE');
    expect((await servis.bugunuGetir(await gir('elif'))).durum).toBe('programYok');
  });
});
