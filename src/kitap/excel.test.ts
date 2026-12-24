import { describe, expect, it } from 'vitest';
import { excelOku, testleriAyikla } from './excel';

const KONULAR = ['Üslü İfadeler', 'Kareköklü İfadeler', 'Veri Analizi'];

const bayt = (l: number[]) => new Uint8Array(l);
const sayi = (n: number, boy: number) => Array.from({ length: boy }, (_, i) => (n >>> (8 * i)) & 255);

/** Excel'in yazdığına benzeyen küçük bir zip. */
async function zip(dosyalar: Record<string, string>) {
  const parca: number[] = [];
  const dizin: number[] = [];
  for (const [ad, yazi] of Object.entries(dosyalar)) {
    const sik = [...new Uint8Array(await new Response(new Blob([yazi]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer())];
    const a = [...new TextEncoder().encode(ad)];
    const ortak = [...sayi(8, 2), ...sayi(0, 8), ...sayi(sik.length, 4), ...sayi(yazi.length, 4), ...sayi(a.length, 2), ...sayi(0, 2)];
    dizin.push(...sayi(0x02014b50, 4), ...sayi(0, 6), ...ortak, ...sayi(0, 10), ...sayi(parca.length, 4), ...a);
    parca.push(...sayi(0x04034b50, 4), ...sayi(0, 4), ...ortak, ...a, ...sik);
  }
  return bayt([...parca, ...dizin, ...sayi(0x06054b50, 4), ...sayi(0, 6), ...sayi(Object.keys(dosyalar).length, 2), ...sayi(dizin.length, 4), ...sayi(parca.length, 4), 0, 0]);
}

describe('kitap dosyası', () => {
  it('konuya bağlar, belirsizi ve sıra dışını ayırır', () => {
    expect(testleriAyikla([
      ['Konu', 'Test', 'Soru sayısı'],
      ['Uslu ifadeler', '1', '12'], ['Üslü İfadeler', 'Test 2', '16'], ['Üslü İfadeler', 'Test 2', '16'], ['Üslü İfadelr', 'Test 3', '12'],
      ['', 'Tarama testi', '20'], ['Karekök', 'Test 1', '12'], ['Veri Analizi', 'Genel', '120'], ['', '', ''],
    ], KONULAR)).toEqual({
      konular: [{ ad: 'Üslü İfadeler', sayi: 3, soru: 12, sorular: [12, 16, 12] }],
      belirsiz: [
        { ad: 'Tarama testi', soru: 20, secenekler: KONULAR },
        { ad: 'Karekök, Test 1', soru: 12, secenekler: ['Kareköklü İfadeler'] },
      ],
      tekrar: 1,
      siraDisi: [{ ad: 'Veri Analizi, Genel', soru: 120 }],
    });
  });

  it('xlsx: ortak yazı, sütun atlama, sayı', async () => {
    const z = await zip({
      'xl/sharedStrings.xml': '<sst><si><t>Üslü İfadeler</t></si><si><r><t>Veri </t></r><r><t xml:space="preserve">Analizi</t></r></si></sst>',
      'xl/worksheets/sheet1.xml': '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1"><v>1</v></c><c r="C1"><v>12</v></c></row><row r="2"/><row r="3"><c r="A3" t="s"><v>1</v></c><c r="B3" t="inlineStr"><is><t>A &amp; B</t></is></c><c r="C3"><v>10</v></c></row><row r="4"><c r="B4" t="inlineStr"><is><t>Karma</t></is></c><c r="C4"><v>12</v></c></row></sheetData></worksheet>',
    });
    expect(await excelOku(new File([z], 'k.xlsx'), KONULAR)).toMatchObject({
      konular: [{ ad: 'Üslü İfadeler', sayi: 1, soru: 12 }, { ad: 'Veri Analizi', sayi: 1, soru: 10 }], belirsiz: [{ ad: 'Karma', secenekler: ['Veri Analizi', 'Üslü İfadeler', 'Kareköklü İfadeler'] }],
    });
  });

  it('csv: örnek dosya ve Türkçe Excel kaydı', async () => {
    const beklenen = { konular: [{ ad: 'Üslü İfadeler', sayi: 2, soru: 12 }], belirsiz: [], tekrar: 0, siraDisi: [] };
    expect(await excelOku(new File(['\ufeffKonu;Test;Soru sayısı\nÜslü İfadeler;Test 1;12\nÜslü İfadeler;"Test 2";12\n'], 'k.csv'), KONULAR)).toEqual(beklenen);
    // Windows-1254'te İ, Latin-1'in Ý harfinin yerindedir.
    const b = bayt([...'Konu;Test;Soru\r\nÜslü Ýfadeler;1;12\r\nÜslü Ýfadeler;2;12\r\n'].map((h) => h.charCodeAt(0)));
    expect(await excelOku(new File([b], 'k.csv'), KONULAR)).toEqual(beklenen);
  });

  it('okunamayan dosya', async () => {
    expect(await excelOku(new File([bayt([0xd0, 0xcf, 0x11, 0xe0, 0, 0])], 'eski.xls'), KONULAR)).toBeNull();
    expect(await excelOku(new File(['PK bozuk'], 'k.xlsx'), KONULAR)).toBeNull();
    expect(await excelOku(new File([''], 'bos.csv'), KONULAR)).toBeNull();
  });
});
