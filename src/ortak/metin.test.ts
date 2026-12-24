import { expect, it } from 'vitest';
import { adUyar, iyelik, kolayTahmin, kullaniciAdiDuzelt } from './metin';
import { bugunTarihi, uzunTarih } from './tarih';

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

it('gün İstanbul saatiyle değişir', () => {
  expect(bugunTarihi(new Date('2026-12-23T21:30:00Z'))).toBe('2026-12-24');
  expect(uzunTarih('2026-12-24')).toBe('24 Aralık Perşembe');
});
