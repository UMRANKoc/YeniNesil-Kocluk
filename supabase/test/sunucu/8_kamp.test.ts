import { beforeAll, describe, expect, it } from 'vitest';
import { bosEkleme, durum, secilenler, tempoDegistir } from '../../../src/kamp/mantik';
import { bugunTarihi, gunEkle, haftaninGunu, programHaftasi } from '../../../src/ortak/tarih';
import { yeniTaslak } from '../../../src/program/mantik';
import { KuralHatasi, type Hesap, type Kamp, type KampVerisi, type VideoListesi } from '../../../src/servis/tipler';
import { kampAdaylari } from '../../../src/servis/sunucu/kamp';
import { sunucuServisi as servis } from '../../../src/servis/sunucu';
import { gir, kimlik, sifreVer, tablo } from './yardimci';

const tarih = bugunTarihi();
const hafta = programHaftasi(tarih);
const LISTE = 'https://www.youtube.com/playlist?list=PLornekliste01';
let elif = '';

beforeAll(async () => {
  for (const k of ['elif', 'deniz', 'mine', 'sevgi']) await sifreVer(k);
  elif = await kimlik('elif');
  const [ders] = await tablo('ders?ad=eq.Matematik&sinav=eq.LGS');
  for (const ad of ['Üslü İfadeler', 'Kareköklü İfadeler'])
    if (!(await tablo(`konu?ders_id=eq.${ders.id}&ad=eq.${encodeURIComponent(ad)}`)).length)
      await tablo('konu', 'POST', { ders_id: ders.id, program: '2018', sinif: '8', ad, onaylayan: 'Örnek', onay_at: new Date().toISOString() });
  await tablo(`gorev?ogrenci_id=eq.${elif}`, 'DELETE');
  for (const t of ['ogrenci_testi', 'test_plani', 'ogrenci_kitap']) await tablo(`${t}?ogrenci_id=eq.${elif}`, 'DELETE');
  await tablo(`ogrenci_kamp?ogrenci_id=eq.${elif}`, 'DELETE');
  await tablo(`program_taslagi?ogrenci_id=eq.${elif}`, 'DELETE');
  await tablo(`haftalik_program?ogrenci_id=eq.${elif}&hafta_basi=gte.${hafta}`, 'DELETE');
}, 60_000);

describe('kamplar', () => {
  let koc: Hesap;
  let l: VideoListesi;
  let v: KampVerisi;
  let id = '';
  const kampi = (x = v): Kamp => x.kamplar.find((k) => k.id === id)!;
  const yaz = async (k: Kamp, mesaj?: string) => (v = await servis.kampYaz((koc = await gir('deniz')), k, mesaj));

  it('bağlantıdaki videolar konularına bağlanır', async () => {
    koc = await gir('deniz');
    l = (await servis.videolariGetir(koc, { baglanti: LISTE }))!;
    expect(l).toMatchObject({ ad: '8. Sınıf Matematik Kampı', kanal: 'Örnek Kanal', ders: 'Matematik' });
    // Gizli video ve canlı yayın gelmez.
    expect(l.videolar.map(({ konu, no, dk, izleme }) => [konu, no, dk, izleme])).toEqual([
      ['Üslü İfadeler', 1, 15, undefined], ['Üslü İfadeler', 2, 18, 'youtube'], ['Kareköklü İfadeler', 1, 17, 'cocuk'], ['Kareköklü İfadeler', 2, 62, undefined],
    ]);
    expect(l.konusuz.map((x) => x.ad)).toEqual(['Kampa hoş geldiniz']);
    expect(await servis.videolariGetir(koc, { baglanti: 'https://youtube.com/playlist?list=PLboyleliste0' })).toBeNull();
    await expect(servis.videolariGetir(koc, { baglanti: 'https://example.com/?list=PLornekliste01' })).rejects.toThrow(KuralHatasi);
    await expect(servis.videolariGetir(await gir('sevgi'), { baglanti: LISTE })).rejects.toThrow(KuralHatasi);
  });

  it('koç kampı kurar, öğrenci ve veli görmez', async () => {
    koc = await gir('deniz');
    const e = { ...bosEkleme(), ogrenciId: elif, liste: l, secili: [...l.videolar, ...l.konusuz].map((x) => x.id), kararlar: { [l.konusuz[0].id]: 'Üslü İfadeler' } };
    ({ id, veri: v } = await servis.kampKur(koc, { ogrenciId: elif, ad: l.ad, ders: 'Matematik', videolar: secilenler(e), tempo: 2, hiz: 1 }));
    const k = kampi();
    expect(k).toMatchObject({ yeni: true, tempo: 2, neden: 'Program yenilendi', basla: hafta });
    expect(k.videolar.map((x) => x.no)).toEqual([1, 2, 3, 1, 2]);
    expect(durum(v, k)).toMatchObject({ kayma: 0, bitti: 0, asti: false });
    expect(v.ogrenciler.find((o) => o.id === elif)).toMatchObject({ dershaneli: true, sinav: { ad: 'LGS' } });
    expect(v.kayitli).toContainEqual({ id: expect.any(String), ad: l.ad, kanal: 'Örnek Kanal', sayi: 5 });
    // Koçun kararı kayıtlı kampta durur.
    const kayitli = v.kayitli.find((x) => x.ad === l.ad)!;
    expect((await servis.videolariGetir(koc, { kayitli: kayitli.id }))!.konusuz).toEqual([]);
    expect((await servis.veliOku(await gir('sevgi'))).kamplar).toEqual([]);
  });

  it('kampın videoları programın önerisinde en öndedir ve programla gider', async () => {
    koc = await gir('deniz');
    const b = await servis.programOku(koc, elif);
    const kamptan = b.adaylar.filter((a) => /^k[vt]-/.test(a.id));
    expect(kamptan.map((a) => [a.is, a.konu, a.no])).toEqual([['video', 'Üslü İfadeler', 1], ['not', 'Üslü İfadeler', undefined], ['video', 'Üslü İfadeler', 2], ['not', 'Üslü İfadeler', undefined]]);
    expect(b.adaylar.slice(0, 4)).toEqual(kamptan);
    expect(kamptan[0].dk).toBe(25);
    expect(kamptan[1].once).toBe(kamptan[0].id);
    // Kitabı olsaydı not yerine sıradaki testler gelirdi.
    const kitapli = kampAdaylari(v, elif, hafta, { Matematik: [{ ad: 'Üslü İfadeler', kitap: 'Örnek', siradakiTest: 3, soru: 12, sonTest: 3 }] });
    expect(kitapli.map((a) => [a.is, a.no])).toEqual([['video', 1], ['test', 3], ['video', 2], ['not', undefined]]);
    const t = yeniTaslak(b);
    expect(t.gorevler.filter((x) => x.is === 'video')).toHaveLength(2);
    await servis.programGonder(koc, elif, hafta, t);
    v = await servis.kampVerisi(koc);
    expect(kampi().yeni).toBeUndefined();
    expect(kampi().videolar.map((x) => !!x.programda)).toEqual([true, true, false, false, false]);
    expect((await servis.veliOku(await gir('sevgi'))).kamplar).toEqual([expect.objectContaining({ ad: l.ad })]);
  });

  it('takılan video koça gelir, koç testi açar ve geri alır', async () => {
    // Görev geçen güne alınır ki işaretlenebilsin.
    const dun = gunEkle(tarih, -1);
    const [p] = await tablo(`haftalik_program?ogrenci_id=eq.${elif}&hafta_basi=eq.${gunEkle(dun, -haftaninGunu(dun))}`);
    const [g] = await tablo(`gorev?ogrenci_id=eq.${elif}&video_id=eq.${kampi().videolar[0].id}&tur=eq.video`);
    await tablo(`gorev?id=eq.${g.id}`, 'PATCH', { gun: dun, program_id: p.id });
    await tablo('gorev_isareti', 'POST', { gorev_id: g.id, ogrenci_id: elif, durum: 'yapildi', takildi: true });
    koc = await gir('deniz');
    v = await servis.kampVerisi(koc);
    expect(kampi().videolar[0]).toMatchObject({ bitti: 'isaret', takildi: 0 });
    const eski = kampi();
    await yaz({ ...eski, soruldu: tarih }, 'Hangi dakikada takıldın?');
    expect(kampi().soruldu).toBe(tarih);
    expect((await tablo(`mesaj?govde=eq.${encodeURIComponent('Hangi dakikada takıldın?')}`)).length).toBeGreaterThan(0);
    const once = kampi();
    await yaz({ ...once, soruldu: undefined, videolar: once.videolar.map((x) => ({ ...x, takildi: undefined })) });
    expect(kampi().videolar[0].takildi).toBeUndefined();
    expect(kampi().soruldu).toBeUndefined();
    await yaz(once);
    expect(kampi()).toMatchObject({ soruldu: tarih, videolar: [{ takildi: 0 }, {}, {}, {}, {}] });
  });

  it('tempo, yerine koyma, çıkarma ve durdurma', async () => {
    await yaz(tempoDegistir(v, kampi(), 1));
    expect(kampi().tempo).toBe(1);
    const once = kampi();
    const son = once.videolar.at(-1)!;
    const tek = (await servis.videolariGetir(koc, { baglanti: 'youtu.be/tekvideo001' }))!;
    expect(tek.konusuz).toEqual([{ id: expect.any(String), ad: 'Çözüm videosu', dk: 12 }]);
    await yaz({ ...once, videolar: once.videolar.map((x) => (x === son ? { ...x, id: tek.konusuz[0].id, dk: 12 } : x)) });
    expect(kampi().videolar.at(-1)).toMatchObject({ id: tek.konusuz[0].id, konu: son.konu, no: son.no, dk: 12 });
    await yaz(once);
    expect(kampi().videolar.at(-1)!.id).toBe(son.id);
    await yaz({ ...once, videolar: once.videolar.slice(0, -1) });
    expect(kampi().videolar).toHaveLength(4);
    await yaz(once);
    expect(kampi().videolar).toEqual(once.videolar);
    await yaz({ ...once, durdu: true });
    expect(kampi().durdu).toBe(true);
    expect((await servis.veliOku(await gir('sevgi'))).kamplar).toEqual([]);
    await expect(servis.kampSil((koc = await gir('deniz')), id)).rejects.toThrow(KuralHatasi);
  });

  it('başka koç göremez ve yazamaz', async () => {
    const mine = await gir('mine');
    expect((await servis.kampVerisi(mine)).kamplar.some((k) => k.id === id)).toBe(false);
    await expect(servis.kampSil(mine, id)).rejects.toThrow(KuralHatasi);
    await expect(servis.kampKur(mine, { ogrenciId: elif, ad: 'x', ders: 'Matematik', videolar: [], tempo: 1, hiz: 1 })).rejects.toThrow(KuralHatasi);
  });

  it('eskiyen bilgiyi yalnız sunucu yeniler', async () => {
    const cagir = (jeton: string) => fetch('http://localhost:55421/functions/v1/videolar', { method: 'POST', headers: { Authorization: `Bearer ${jeton}`, 'Content-Type': 'application/json' }, body: '{"is":"yenile"}' });
    expect((await cagir(process.env.VITE_SUPABASE_ANAHTARI ?? 'x')).status).toBe(403);
    await tablo('kamp_video?youtube_id=eq.kok00000001', 'PATCH', { youtube_yenilendi_at: '2026-01-01T00:00:00Z', baslik: 'Eski' });
    await tablo('kamp_video?youtube_id=eq.abcdefghijk', 'PATCH', { youtube_yenilendi_at: '2026-01-01T00:00:00Z' });
    const y = await cagir(process.env.SUNUCU_ANAHTARI!);
    expect([y.status, (await y.json()).sorulan]).toEqual([200, 2]);
    expect((await tablo('kamp_video?youtube_id=eq.kok00000001'))[0].baslik).toBe('KAREKÖKLÜ İFADELER 1');
    expect((await tablo('kamp_video?youtube_id=eq.abcdefghijk'))[0].kalkti_at).toBeTruthy();
  });
});
