import { expect, it } from 'vitest';
import { bulunma, saatte, sayiBelirtme, sayiYonelme, adUyar, iyelik, kolayTahmin, kullaniciAdiDuzelt, sayiIyelik, yonelme } from './metin';
import { bugunTarihi, programHaftasi, uzunTarih } from './tarih';

it('kullanıcı adı Türkçe klavyeyle de tanınır', () => {
  for (const s of ['elif.n27', 'Elif.n27 ', 'ELİF.N27', 'ELIF.N27']) expect(kullaniciAdiDuzelt(s)).toBe('elif.n27');
});

it('ad ve soyad tutmalı, ikinci ad yazılmasa da olur', () => {
  expect(adUyar('elif nalbant', 'Elif Naz Nalbant')).toBe(true);
  expect(adUyar(' ELİF  NAZ NALBANT ', 'Elif Naz Nalbant')).toBe(true);
  expect(adUyar('Elif', 'Elif Naz Nalbant')).toBe(false);
  expect(adUyar('Kerem Nalbant', 'Elif Naz Nalbant')).toBe(false);
});

it('örnek ve çok bilinen şifreler reddedilir', () => {
  for (const s of ['mavi defter kedi yağmur', 'Mavi Defter  Kedi Yağmur', '123456789012345', 'aaaaaaaaaaaaaaaa', 'kedikedikedikedi', 'qwertyuiop12345']) expect(kolayTahmin(s), s).toBe(true);
  expect(kolayTahmin('sarı bisiklet göl')).toBe(false);
});

it('iyelik eki ünlüye uyar', () => {
  expect(['Elif Naz', 'Kerem', 'Ayşe', 'Umut', 'Gül', 'Banu'].map(iyelik)).toEqual(["Elif Naz'ın", "Kerem'in", "Ayşe'nin", "Umut'un", "Gül'ün", "Banu'nun"]);
});

it('yönelme eki ünlüye uyar', () => {
  expect(['Elif Naz', 'Kerem', 'Ayşe', 'Umut', 'Banu'].map(yonelme)).toEqual(["Elif Naz'a", "Kerem'e", "Ayşe'ye", "Umut'a", "Banu'ya"]);
});

it('sayı eki okunuşa uyar', () => {
  expect([17, 13, 6, 20, 40, 9].map(sayiIyelik)).toEqual(["17'si", "13'ü", "6'sı", "20'si", "40'ı", "9'u"]);
});

it('sayı ekleri', () => {
  expect([sayiBelirtme(7), sayiBelirtme(3), sayiYonelme(2), sayiYonelme(9), sayiIyelik(100), sayiIyelik(120)]).toEqual(["7'sini", "3'ünü", "2'sine", "9'una", "100'ü", "120'si"]);
});

it('bulunma eki okunuşa uyar', () => {
  expect(['24 Aralık', '5 Eylül', '1 Mayıs', '3 Ekim', '2 Nisan'].map(bulunma)).toEqual(["24 Aralık'ta", "5 Eylül'de", "1 Mayıs'ta", "3 Ekim'de", "2 Nisan'da"]);
  expect(['20.15', '18.00', '09.00', '20.00', '18.40', '10.30', '00.00'].map(saatte)).toEqual(["20.15'te", "18.00'de", "09.00'da", "20.00'de", "18.40'ta", "10.30'da", "00.00'da"]);
});

it('perşembeden itibaren gelecek haftanın programı yazılır', () => {
  expect(['2026-12-23', '2026-12-24', '2026-12-27', '2026-12-28'].map(programHaftasi)).toEqual(['2026-12-21', '2026-12-28', '2026-12-28', '2026-12-28']);
});

it('gün İstanbul saatiyle değişir', () => {
  expect(bugunTarihi(new Date('2026-12-23T21:30:00Z'))).toBe('2026-12-24');
  expect(uzunTarih('2026-12-24')).toBe('24 Aralık Perşembe');
});
