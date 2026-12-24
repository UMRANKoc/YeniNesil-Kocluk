import { expect, it } from 'vitest';
import type { KocSatiri, Yazisma } from '../servis';
import { ornekKamplar, KAMP_AYARI, KAMP_OGRENCILERI } from '../servis/denemeKamp';
import { isGunuFarki, kampSatirlari, kocSatirlari, type BekleyenIs, type Kayit, type KocKaynagi, type KocOgrencisi } from './satirlar';

// 24 Aralık 2026 perşembe, 11.00
const BUGUN = '2026-12-24';
const SIMDI = Date.parse('2026-12-24T11:00:00+03:00');
const elif: KocOgrencisi = {
  id: 'elif', ad: 'Elif Naz', soyad: 'Nalbant', sinif: '8/A', onayli: true, acik: true, acildi_at: null, telefon: '+90', programli: true, ilk_yanit_at: null, ders_gunleri: [], haftalar: null, gelecek_yanitli: false, takvimden: false,
  son_isaret: BUGUN, isaretsiz: null, bos_yerler: [{ gun: '2026-12-25', yer: 1 }, { gun: '2026-12-26', yer: 3 }], randevu_var: false, son_temas: '2026-12-20T10:00:00+03:00', deneme: 0, son_deneme: null,
};
const is = (id: string, x: Partial<BekleyenIs> = {}): BekleyenIs => ({ id, ogrenci_id: 'elif', gun: '2026-12-23', tur: 'test', ders: 'Türkçe', konu: 'Fiilimsiler', soru: 12, yapilan: 7, durum: 'yarim', neden: 'Zaman yetmedi', devir: 0, ...x });
const kaynak = (x: Partial<KocKaynagi> = {}, o: Partial<KocOgrencisi> = {}): KocKaynagi => ({
  ayar: { sessiz_gun: 3, uzun_gun: 14, uzun_gunde: 2, soru_is_gunu: 2, deneme: 3 }, ogrenciler: [{ ...elif, ...o }], isler: [], yapilanlar: [], takilanlar: [], itirazlar: [], istekler: [], kayitlar: [], yerler: [], tatiller: [], ...x,
});
const kur = (k: KocKaynagi, y: Yazisma[] = [], gelen: KocSatiri[] = []) => kocSatirlari(k, gelen, y, BUGUN, SIMDI);
const secenekler = (s: KocSatiri) => (s.is.tur === 'plan' ? s.is.secenekler.map((x) => [x.ad, x.kod]) : []);
const kayit = (satir: string, gun: string, isaret: Kayit['isaret'], veri = {} as KocSatiri): Kayit => ({ satir, gun, isaret, veri, an: gun + 'T10:00:00+03:00' });

it('iş günlerini sayar', () => {
  expect(isGunuFarki('2026-12-25', '2026-12-28')).toBe(1);
  expect(isGunuFarki('2026-12-31', '2027-01-04', ['2027-01-01'])).toBe(1);
});

it('yarım işe boş günleri önerir', () => {
  const [s] = kur(kaynak({ isler: [is('a')] })).satirlar;
  expect(s).toMatchObject({ id: 'is-a', neden: 'Fiilimsiler testi yarım: 12 sorunun 7\'si yapıldı. Neden: Zaman yetmedi', sure: 'Dünden beri', is: { baslik: 'Kalan 5 soru ne olsun?' } });
  expect(secenekler(s)).toEqual([['Yarına koy', 'koy 2026-12-25'], ['Böl', 'bol 2026-12-25 2026-12-26'], ['Sil', 'sil']]);
  // Yer yoksa gelecek programa kalır, iki kez devredilen yeniden devredilmez.
  expect(secenekler(kur(kaynak({ isler: [is('a')] }, { bos_yerler: [] })).satirlar[0]).map(([ad]) => ad)).toEqual(['Gelecek programa bırak', 'Sil']);
  expect(secenekler(kur(kaynak({ isler: [is('a', { devir: 2, durum: null })] })).satirlar[0]).map(([ad]) => ad)).toEqual(['Böl', 'Sil']);
});

it('üst üste 3 yapılmayan ödev tek iştir', () => {
  const l = ['a', 'b', 'c'].map((id, n) => is(id, { gun: '2026-12-2' + (1 + n), durum: 'yapilmadi', yapilan: null }));
  const [s, ...kalan] = kur(kaynak({ isler: l })).satirlar;
  expect(kalan).toEqual([]);
  expect(s.id).toBe('uc-c');
  expect(secenekler(s)).toEqual([['Önce konuyu konuşalım', undefined], ['Yarına koy', 'koy 2026-12-25 2026-12-26 2026-12-26'], ['Sil', 'sil']]);
  expect(kur(kaynak({ isler: l, yapilanlar: [{ ogrenci_id: 'elif', ders: 'Türkçe', gun: '2026-12-22' }] })).satirlar).toEqual([]);
});

it('sessizlik üç gün dolunca, yanıt beklerken bekleyenlerde', () => {
  const sessiz = { son_isaret: '2026-12-19', isaretsiz: '2026-12-20' };
  const [s] = kur(kaynak({}, sessiz)).satirlar;
  expect(s).toMatchObject({ id: 'sessiz-elif-2026-12-19', grup: 'sira', neden: '4 gündür işaret yok, nedeni bilinmiyor' });
  expect(kur(kaynak({}, { ...sessiz, son_isaret: '2026-12-21', isaretsiz: '2026-12-22' })).satirlar).toEqual([]);
  const soruldu = (gun: string) => kaynak({ kayitlar: [kayit(s.id, gun, { is: 'mesaj', mesaj: '' })] }, sessiz);
  expect(kur(soruldu('2026-12-23')).satirlar[0]).toMatchObject({ grup: 'bekleyen', neden: 'Dün 10.00 soruldu' });
  expect(kur(soruldu('2026-12-22')).satirlar[0]).toMatchObject({ grup: 'sira', neden: expect.stringContaining('Sorduğuna yanıt gelmedi') });
  const yanit = { ogrenciId: 'elif', mesajlar: [{ id: 'm', kim: 'karsi', an: SIMDI, yazi: 'İyiyim' }] } as unknown as Yazisma;
  expect(kur(soruldu('2026-12-23'), [yanit]).satirlar).toEqual([]);
});

it('eski kararlar: görüşülen kapanır, ertelenen bir kez ertelenir', () => {
  const k = (isaret: Kayit['isaret']) => kur(kaynak({ isler: [is('a')], kayitlar: [kayit('is-a', '2026-12-23', isaret)] })).satirlar;
  expect(k({ is: 'secim', secim: '', sonuc: '' })).toEqual([]);
  expect(k({ is: 'yarin' })[0]).toMatchObject({ sure: 'Dünden kaldı', ertelendi: true });
});

it('bugün kapanan iş, sebebi kalksa da geri alınabilir', () => {
  const veri = { id: 'konus-y', ogrenciId: 'elif', grup: 'once', is: { tur: 'ara' } } as KocSatiri;
  const l = kur(kaynak({ kayitlar: [kayit('konus-y', BUGUN, { is: 'gorustu' }, veri)] }));
  expect(l.satirlar).toMatchObject([{ id: 'konus-y', is: { telefon: '+90' } }]);
  expect(l.isaretler).toEqual({ 'konus-y': { is: 'gorustu' } });
});

it('sırası: iki iş günüdür bekleyen, öğrenciyi durduran, plan, sessizlik', () => {
  const l = kur(kaynak({
    isler: [is('a')], takilanlar: [{ id: 't', ogrenci_id: 'elif', konu: 'Üslü İfadeler', an: '2026-12-24T09:00:00+03:00', test: true }],
    itirazlar: [{ id: 'd', ogrenci_id: 'elif', tur: 'benim_degil', ders: null, an: '2026-12-21T09:00:00+03:00' }],
  }, { son_isaret: '2026-12-20', isaretsiz: '2026-12-21', haftalar: [[], ['calisamaz', 'calisamaz', 'calisamaz', 'calisamaz'], []] }));
  expect(l.satirlar.map((s) => s.id)).toEqual(['karne-d', 'takildi-t', 'is-a', 'gun-elif-calisamaz-2026-12-21', 'sessiz-elif-2026-12-20']);
  expect(l.satirlar[0].sure).toBe('3 iş günüdür');
});

it('çoktandır konuşulmayanlardan günde iki kişi', () => {
  const kisiler = ['a', 'b', 'c'].map((id, n) => ({ ...elif, id, son_temas: `2026-12-0${1 + n}T10:00:00+03:00` }));
  const l = kur(kaynak({ ogrenciler: kisiler }));
  expect([l.satirlar.map((s) => s.neden), l.uzunKalan]).toEqual([['23 gündür konuşmadınız', '22 gündür konuşmadınız'], 1]);
});

it('onay bekleyen öğrencinin başka işi yazmaz', () => {
  const l = kur(kaynak({ isler: [is('a')] }, { onayli: false, acildi_at: '2026-12-24T09:15:00+03:00' })).satirlar;
  expect(l).toMatchObject([{ id: 'onay-elif', sure: 'Bugün 09.15', is: { yazilanAd: 'Elif Naz Nalbant' } }]);
});

it('en geç tarihini aşan kamp düşer, yeni tarih onaylanınca kalkar', () => {
  const kamplar = ornekKamplar('2026-12-28');
  const satir = (enGec: string) => kampSatirlari({ alindi: '', tarih: BUGUN, ayar: KAMP_AYARI, kayitli: [], ogrenciler: KAMP_OGRENCILERI.map((o) => ({ ...o, ilkHafta: '2026-12-28' })), kamplar: kamplar.map((k) => (k.id === 'kerem' ? { ...k, enGec } : k)) }).filter((s) => s.id === 'kamp-kerem');
  expect(satir('2027-04-06')).toEqual([]);
  expect(satir('2027-03-25')[0]).toMatchObject({ ad: 'Kerem', neden: expect.stringContaining('Kampı 7 gün kaydı'), is: { tur: 'kamp', kamp: 'kerem' } });
});
