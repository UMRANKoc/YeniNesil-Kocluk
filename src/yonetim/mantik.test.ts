import { expect, it } from 'vitest';
import { yonetimOrnegi } from '../servis/denemeYonetim';
import { acikPaketler, ayEkle, bul, donusGunu, formEksigi, geriAl, isler, kayitli, kodGerekir, ogretmenOnayi, paketAlani, programAdi, sayilar, silmeGunu, teklifKur, temizTel, tl, velisi, yenilemeTeklifi, yonet } from './mantik';
import type { YonetimIsi, YonetimVerisi } from './tipler';

const V = yonetimOrnegi('2026-12-24');
let n = 0;
const ortam = { saat: '09.30', rastgele: () => `r${++n}`, kod: () => '482913' };
const yap = (v: YonetimVerisi, ...isl: YonetimIsi[]) => isl.reduce((x, is) => yonet(x, is, ortam).veri, v);
const olmaz = (v: YonetimVerisi, is: YonetimIsi) => {
  try {
    yonet(v, is, ortam);
  } catch (e) {
    return (e as Error).message;
  }
  return 'oldu';
};
const paket = (v: YonetimVerisi, id: string) => v.paketler.find((k) => k.id === id)!;
const alan = (id: string, f = {}) => ({ ...paketAlani(paket(V, id)), ...f });

it('para, ay, iş günü ve program yılı', () => {
  expect(tl(13500)).toBe('13.500 TL');
  expect([ayEkle('2027-01-31', 1), ayEkle('2027-01-22', 5), ayEkle('2026-12-24', 1)]).toEqual(['2027-02-28', '2027-06-22', '2027-01-24']);
  expect(V.istekler.map((i) => donusGunu(V, i))).toEqual(['2026-12-24', '2026-12-28', '2026-12-23']);
  expect(donusGunu(V, { ...V.istekler[0], geldi: '2026-12-31' })).toBe('2027-01-05');
  expect(['8/A', '7. sınıf', '12. sınıf', 'Mezun', '9. sınıf'].map((s) => programAdi(s, '2026-12-24'))).toEqual(['2018 programı, 2027 LGS', 'Maarif Modeli, 2028 LGS', 'Önceki program, 2027 YKS', 'Önceki program, 2027 YKS', 'Maarif Modeli, 2030 YKS']);
  expect(silmeGunu(bul(V, 'elif')!, '2026-12-24')).toBe('2027-12-13');
  expect([temizTel('+90 500 000 00 11'), temizTel('5000000011'), temizTel('0500 000 00')]).toEqual(['05000000011', '05000000011', '']);
});

it('ana ekranda önem sırası', () => {
  expect(isler(V).map((x) => x.id)).toEqual(['mert', 'toprak', 'kerem', 'talep1', 'istekler', 'ada', 'toprak', 'fen7', 'fiil']);
  expect(isler(yap(V, { tur: 'girisYenile', id: 'mert' }))[0].id).toBe('toprak');
});

it('öğrencinin kodu ancak bağlantıdan sonra çıkar, yeni bağlantı eskisini düşürür', () => {
  const kod = (v: YonetimVerisi, id: string, nasil: 'yuz' | 'veli' = 'yuz') => yonet(v, { tur: 'ogrenciKodu', id, nasil }, ortam);
  expect(olmaz(V, { tur: 'ogrenciKodu', id: 'elif', nasil: 'yuz' })).toMatch(/^Önce öğrenciye/);
  expect(olmaz(V, { tur: 'ogrenciKodu', id: 'sevgi', nasil: 'veli' })).toMatch(/^Önce veliye/);
  const { veri, sonuc } = kod(yap(V, { tur: 'baglanti', id: 'elif' }), 'elif', 'veli');
  expect(sonuc.kod).toMatch(/^\d{6}$/);
  expect(veri.kayit[0].yazi).toBe('giriş kodu verildi, velisinin numarasından');
  expect(isler(veri).some((x) => x.id === 'elif')).toBe(false);
  expect(isler(yap(veri, { tur: 'baglanti', id: 'elif' })).find((x) => x.id === 'elif')?.ac).toBe('kod');
  const velisiz = { ...V, hesaplar: V.hesaplar.filter((h) => h.ogr !== 'toprak') };
  expect(olmaz(velisiz, { tur: 'ogrenciKodu', id: 'toprak', nasil: 'veli' })).toMatch(/^Velisinin/);
});

it('veliye kodu numarası aranarak verilir, değişen numara uyarılır', () => {
  const v = { ...V, hesaplar: V.hesaplar.map((h) => (h.id === 'derya' ? { ...h, girisKodu: 'bekliyor' as const } : h)) };
  expect(isler(v).find((x) => x.id === 'derya')).toMatchObject({ ac: 'kod', not: expect.stringContaining('Numarasını arayıp') });
  expect(yonet(v, { tur: 'ogrenciKodu', id: 'derya', nasil: 'veli' }, ortam).sonuc.kod).toMatch(/^\d{6}$/);
  const [eski, aylin] = ['derya', 'aylin'].map((id) => V.hesaplar.find((h) => h.id === id)!);
  expect(yap(V, { tur: 'telYaz', id: 'derya', tel: aylin.tel! }).hesaplar.find((h) => h.id === 'derya')).toMatchObject({ tel: aylin.tel, eskiTel: eski.tel, ayniTel: 'Aylin' });
  expect(olmaz(V, { tur: 'telYaz', id: 'derya', tel: '0500' })).toMatch(/^Telefonunu/);
  expect(olmaz(V, { tur: 'telYaz', id: 'derya', tel: eski.tel! })).toMatch(/zaten/);
});

it('taslak yayındaki fiyatı değiştirmez, tarihli fiyat kayıtlıyı etkilemez', () => {
  let v = yap(V, { tur: 'paketTaslak', id: 'donem', alan: alan('donem', { fiyat: 16000 }) });
  expect([paket(v, 'donem').fiyat, paket(v, 'donem').taslak?.fiyat]).toEqual([13500, 16000]);
  expect(olmaz(v, { tur: 'paketYayinla', id: 'donem', alan: alan('donem', { fiyat: 16000 }), gun: '2026-12-24' })).toBe('En erken yarını seç.');
  v = yap(v, { tur: 'paketYayinla', id: 'donem', alan: alan('donem', { fiyat: 16000 }), gun: '2027-03-01' });
  expect([paket(v, 'donem').fiyat, paket(v, 'donem').ileri, paket(v, 'donem').taslak]).toEqual([13500, { fiyat: 16000, tarih: '2027-03-01' }, undefined]);
  expect(bul(v, 'elif')!.kayit!.ucret).toBe(12000);
  v = yap(v, { tur: 'paketYayinla', id: 'donem', alan: alan('donem', { fiyat: 20000 }) });
  expect([paket(v, 'donem').fiyat, paket(v, 'donem').ileri]).toEqual([20000, undefined]);
});

it('iade koşulsuz ve garantili paket yayınlanmaz', () => {
  expect(olmaz(V, { tur: 'paketYayinla', id: 'sinav', alan: alan('sinav') })).toBe('Yayınlamak için eksik: iptal ve iade koşulu.');
  expect(olmaz(V, { tur: 'paketYayinla', id: 'sinav', alan: alan('sinav', { iade: 'x garantili' }) })).toMatch(/^Garanti/);
});

it('fiyat kapalıysa ziyaretçiye hiç gitmez, kapatınca eski bağlantı ölür', () => {
  expect(acikPaketler(V.paketler).map((k) => [k.id, k.fiyat])).toEqual([['aylik', undefined], ['donem', undefined]]);
  expect(acikPaketler(V.paketler, 'ornekfiyat').map((k) => k.fiyat?.tutar)).toEqual([13500]);
  let v = yap(V, { tur: 'fiyatlariKapat' });
  expect(acikPaketler(v.paketler, 'ornekfiyat').every((k) => !k.fiyat)).toBe(true);
  v = yap(v, { tur: 'paketYayinla', id: 'donem', alan: alan('donem') });
  expect(paket(v, 'donem').link).toBeTruthy();
  expect(paket(v, 'donem').link).not.toBe('ornekfiyat');
});

it('yazılı söz korunur, zamdan önce yenileyen bugünkü fiyatı öder', () => {
  const zam = { ...V, paketler: V.paketler.map((k) => (k.id === 'donem' ? { ...k, fiyat: 15000 } : k)) };
  expect(teklifKur(zam, V.istekler[2], 'donem')).toMatchObject({ fiyat: 13500, son: '2027-01-05', korunan: true });
  expect(yenilemeTeklifi(V, bul(V, 'toprak')!, 'donem')).toMatchObject({ fiyat: 13500, son: '2027-01-22' });
  expect(yenilemeTeklifi(V, bul(V, 'elif')!, 'donem')).toMatchObject({ fiyat: 13500, son: '2027-01-31' });
  const yazildi = yap(V, { tur: 'yenilemeYazildi', id: 'toprak', paket: 'donem' });
  expect(isler(yazildi).some((x) => x.id === 'toprak' && x.ac === 'yenile')).toBe(false);
  const v = yap({ ...yazildi, paketler: zam.paketler }, { tur: 'kayitYenile', id: 'toprak', paket: 'donem' });
  expect([bul(v, 'toprak')!.kayit!.ucret, bul(v, 'toprak')!.sonraki]).toMatchObject([12000, { ucret: 13500, bas: '2027-01-22', bit: '2027-06-22' }]);
});

it('hesap açılınca veli de açılır, söz taşınır, istek kapanır', () => {
  const zam = { ...V, paketler: V.paketler.map((k) => (k.id === 'donem' ? { ...k, fiyat: 15000 } : k)) };
  const h = { tur: 'ogrenci' as const, ad: 'Ece Çınar Su', sinif: '12', kocu: 'deniz', paket: 'donem', veliAd: 'Gülşen', veliTel: '0500 000 00 12', istek: 'gulsen' };
  const { veri, sonuc } = yonet(zam, { tur: 'hesapAc', hesap: h }, ortam);
  const [o, a] = veri.hesaplar.slice(-2);
  expect(o).toMatchObject({ kul: 'ececinar.s27', kayit: { ucret: 13500, bit: '2027-05-24' } });
  expect([a.tur, a.ogr, veri.istekler[2].durum, kayitli(veri, 'donem'), !!sonuc.veliLink, sonuc.link]).toEqual(['veli', o.id, 'Kapandı', 5, true, undefined]);
  const ac = (f: object) => olmaz(V, { tur: 'hesapAc', hesap: { ...h, istek: undefined, ...f } });
  expect(ac({ kocu: 'burcu' })).toBe('Koçunu seç.');
  expect(ac({ paket: undefined })).toMatch(/^Paketini/);
  expect(ac({ sinif: '8', veliAd: '', veliTel: '' })).toMatch(/^Velisinin/);
  expect(ac({ veliAd: '', veliTel: '' })).toBe('oldu');
});

it('kapatma günü nedene bağlı, veli birlikte kapanır', () => {
  expect(bul(yap(V, { tur: 'kapat', id: 'kerem', neden: 'Kayıt bitti' }), 'kerem')!.kapanacak).toBe('2027-03-05');
  expect(bul(yap(V, { tur: 'kapat', id: 'kerem', neden: 'Veli istedi' }), 'kerem')!.kapanacak).toBe('2026-12-25');
  const v = yap(V, { tur: 'kapat', id: 'elif', neden: 'Güvenlik' });
  expect([bul(v, 'elif')!.kapali, velisi(v, 'elif')!.kapali]).toEqual(['2026-12-24', '2026-12-24']);
  const geri = yap(v, { tur: 'ayir', id: 'deniz', yeni: { toprak: 'mert' }, not: '' }, { tur: 'yenidenAc', id: 'elif' });
  expect([bul(geri, 'elif')!.kocu, bul(geri, 'elif')!.gecici, velisi(geri, 'elif')!.kapali]).toEqual(['selin', true, undefined]);
  expect(olmaz(V, { tur: 'kapat', id: 'selin', neden: 'Güvenlik' })).toMatch(/^Önce başka/);
});

it('koç ayrılınca kimse koçsuz kalmaz', () => {
  expect(olmaz(V, { tur: 'ayir', id: 'mert', yeni: { kerem: 'deniz' }, not: '' })).toBe('1 öğrencinin koçu seçilmedi.');
  const v = yap(V, { tur: 'kes', id: 'mert' });
  expect(v.hesaplar.filter((h) => h.gecici).map((h) => h.id)).toEqual(['kerem', 'ada', 'yagiz']);
  expect([bul(v, 'mert')!.kapali, isler(v).some((x) => x.id === 'mert')]).toEqual(['2026-12-24', false]);
  expect(olmaz(V, { tur: 'kes', id: 'selin' })).toMatch(/^Kendi/);
  const davet = yap(V, { tur: 'yenidenAc', id: 'burcu' }, { tur: 'davetIptal', id: 'burcu' });
  expect(bul(davet, 'burcu')!.kapali).toBe('2026-12-18');
});

it('silme doğrulama ister ve geride ad bırakmaz', () => {
  const s = { tur: 'veriSil' as const, id: 'elif', kim: 'veli' as const, dogrulandi: true, haber: true, ad: 'elif naz' };
  expect(olmaz(V, { ...s, dogrulandi: false })).toBe('Önce isteği doğrula.');
  expect(olmaz(V, { ...s, haber: false })).toBe('Önce öğrenciye haber ver.');
  expect(olmaz(V, { ...s, kim: 'kendi' })).toMatch(/^Bu sınıfta/);
  expect(olmaz(V, { ...s, ad: 'Elif' })).toBe('Ad aynı değil: Elif Naz');
  const v = yap(V, { tur: 'dosyaAc', id: 'elif' }, s);
  expect(JSON.stringify(v)).not.toMatch(/Elif Naz|Sevgi/);
  expect(v.uniteler.some((u) => u.plan.includes('elif'))).toBe(false);
});

it('hangi iş kod ister', () => {
  const k = (is: YonetimIsi) => kodGerekir(V, is);
  expect([k({ tur: 'kes', id: 'mert' }), k({ tur: 'yenidenAc', id: 'burcu' }), k({ tur: 'yenidenAc', id: 'elif' }), k({ tur: 'girisYenile', id: 'mert' }), k({ tur: 'copSil', id: 'hafta', ad: '' }), k({ tur: 'fiyatlariKapat' })]).toEqual([null, 'her', null, 'on', 'her', null]);
});

it('kural değişince eski denemeler sürümünde kalır', () => {
  const s = sayilar(V.kurallar[0].surumler[0]);
  expect(olmaz(V, { tur: 'kuralKesinlestir', id: 'lgs27', sayilar: s, kaynak: '' })).toMatch(/^Kılavuzun/);
  const ayni = yap(V, { tur: 'kuralKesinlestir', id: 'lgs27', sayilar: s, kaynak: '2027 kılavuzu' });
  expect([ayni.kurallar[0].durum, ayni.kurallar[0].surumler.length, ayni.kurallar[0].surumler[0].deneme]).toEqual(['kesin', 1, 12]);
  let v = yap(V, { tur: 'kuralKesinlestir', id: 'lgs27', sayilar: { ...s, soru: [18, ...s.soru.slice(1)] }, kaynak: '2027 kılavuzu' });
  expect(v.kurallar[0].surumler.map((x) => [x.no, x.deneme, x.dersler[0].soru])).toEqual([[1, 12, 20], [2, 0, 18]]);
  const d = { tur: 'kuralDuzelt' as const, id: 'lgs27', surum: 1, sayilar: { ...s, oran: 4 }, neden: '' };
  expect(olmaz(v, d)).toBe('Önce nedeni seç.');
  v = yap(v, { ...d, neden: 'Yanlış yazılmış' });
  expect(v.kurallar[0].surumler.map((x) => x.oran)).toEqual([4, 3]);
  expect(v.kayit[0].yazi).toContain('12 denemenin neti yeniden hesaplandı');
});

it('ünite öğretmen onayıyla açılır', () => {
  const v = yap(V, { tur: 'uniteGonder', id: 'fen7', kim: 'Ayla Öğretmen' });
  const u = v.uniteler[0];
  const y = { konular: [{ fark: 'Aynı' as const }, { fark: 'Aynı' as const }, { fark: 'Kısmen' as const }, { ayri: 'Kaynak eksik' as const }, { fark: 'Yeni' as const }] };
  const gonder = (x: object) => ogretmenOnayi(v, u.gonder!.link, { ...y, ...x }, '10.00');
  expect(() => gonder({})).toThrow('Örnek konu 3 için ne değişti');
  y.konular[2] = { fark: 'Kısmen', not: 'günlük yaşam' } as (typeof y.konular)[2];
  expect(() => gonder({})).toThrow('Örnek eski konu 5 kalktı mı');
  const s = gonder({ kalkan: 'Kalktı' });
  expect(s.uniteler[0]).toMatchObject({ onay: { kim: 'Ayla Öğretmen' }, gonder: undefined });
  expect(isler(s).some((x) => x.ad === 'Elektriklenme: 1 konu ayrıldı')).toBe(true);
  expect(() => ogretmenOnayi(s, u.gonder!.link, y, '10.00')).toThrow('artık geçerli değil');
});

it('geri alma kayda yeni satır ekler', () => {
  const v = yap(V, { tur: 'fiyatlariKapat' });
  const g = geriAl(v, V, '09.31');
  expect([paket(g, 'donem').link, g.kayit.length, g.kayit[0].yazi]).toEqual(['ornekfiyat', V.kayit.length + 2, 'Bütün fiyatlar ziyaretçiye kapatıldı, geri alındı']);
});

it('ziyaretçi formu', () => {
  const f = { ad: 'Hakan', iletisim: '0500 111 22', kim: 'Veli' as const, sinif: '8', tanitim: false };
  expect(formEksigi(f)).toMatch(/^Telefonu/);
  expect([formEksigi({ ...f, iletisim: 'a@ornek.com' }), formEksigi({ ...f, iletisim: '0500 111 22 33', sinif: '' })]).toEqual(['', 'Sınıfı seçin.']);
});

it('kurum ayarları', () => {
  const t = yap(V, { tur: 'tatilEkle', gun: '2027-01-04', ad: 'Örnek tatil' });
  expect(t.tatilListesi.map((x) => x.gun)).toEqual(['2027-01-04', '2027-03-09']);
  expect(t.tatiller).toContain('2027-01-04');
  expect(yap(t, { tur: 'tatilSil', gun: '2027-01-04' }).tatiller).toEqual(V.tatiller);
  expect(olmaz(V, { tur: 'tatilEkle', gun: '2026-12-01', ad: 'x' })).toMatch(/^Bugünden/);
  expect(olmaz(V, { tur: 'sorumluSec', id: 'deniz' })).toMatch(/^Yalnız/);
  // Koç izindeyken bekleyen, yalnız sorumluya düşer. Sorumlu yoksa her yönetici görür.
  const z = { ...V, izinliler: [{ id: 'deniz', bitis: V.tarih, bekleyen: ['Kerem'] }] };
  expect(isler(z)[0].ad).toBe('Deniz Hoca izinde, 1 yoklamaya bakılmadı');
  expect(isler({ ...z, sorumlu: 'baska' })[0].ad).not.toContain('izinde');
  expect(isler({ ...z, sorumlu: undefined })[0].ad).toContain('izinde');
});
