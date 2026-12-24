import { iyelik } from '../ortak/metin';
import { gunEkle, kisaTarih } from '../ortak/tarih';
import type { KampVerisi, TopluGorevi, TopluIsi, TopluOgrencisi, TopluVerisi } from '../servis';
import { durum } from '../kamp/mantik';
import { isGunuFarki } from './satirlar';

export const ACIKLAMA_BOYU = 200;
const GOSTERILEN = 4;

/** Koçun Bugün ekranındaki tek satır. Sıfır olan yazılmaz. */
export const topluOzeti = (n: Record<'isaretsiz' | 'sonucsuz' | 'aciklama' | 'kitap' | 'kamp', number>) =>
  [
    { n: n.isaretsiz, ad: 'işaretsiz görev' },
    { n: n.sonucsuz, ad: 'testin sonucu eksik' },
    { n: n.aciklama, ad: 'veli açıklama bekliyor' },
    { n: n.kitap, ad: 'kitap onayı' },
    { n: n.kamp, ad: 'kayan kamp' },
  ].filter((x) => x.n > 0);

/** Yeni tarihi onay bekleyen kamp Bugün ekranında ayrı satırdır, burada sayılmaz. */
export const kayanKamplar = (v: KampVerisi): TopluVerisi['kamplar'] =>
  v.kamplar.filter((k) => !k.yeni).flatMap((k) => {
    const { ogrenci: o, asti, kayma } = durum(v, k);
    return kayma > 0 && !asti ? [{ id: k.id, ad: o.ad, sinif: o.sinif, kamp: k.ad, kayma }] : [];
  });

export const gorevYazisi = (g: TopluGorevi) => `${g.ders && g.ders !== g.konu ? `${g.ders}, ` : ''}${g.konu}${g.soru ? `, ${g.soru} soru` : ''}`;

/** Sorulduktan sonra 2 iş günü beklenir, o arada öğrenci kendiliğinden seçilmez. */
export const beklenir = (o: TopluOgrencisi, tarih: string, tatiller: string[] = []) => !!o.soruldu && isGunuFarki(o.soruldu, tarih, tatiller) < 2;

export const sorulmaYazisi = (soruldu: string, tarih: string) => (soruldu === tarih ? 'Bugün soruldu' : soruldu === gunEkle(tarih, -1) ? 'Dün soruldu' : `${kisaTarih(soruldu)} günü soruldu`);

const liste = (l: TopluGorevi[]) =>
  [...l.slice(0, GOSTERILEN).map((g) => `- ${kisaTarih(g.gun)}: ${gorevYazisi(g)}`), ...(l.length > GOSTERILEN ? [`- ve ${l.length - GOSTERILEN} görev daha`] : [])].join('\n');

/** Hesap sormaz: yapmamış olmak da yanıttır. */
export function soruMesaji(o: TopluOgrencisi) {
  const isaretsiz = o.isler.filter((g) => g.eksik === 'isaret');
  const sonucsuz = o.isler.filter((g) => g.eksik === 'sonuc');
  return [
    `Merhaba ${o.ad}.`,
    ...(isaretsiz.length ? [`Bunları yapıp yapmadığını bilmiyorum:\n${liste(isaretsiz)}\nYapamadıysan sorun değil, onu da yaz.`] : []),
    ...(sonucsuz.length ? [`${isaretsiz.length ? 'Bunların da' : 'Bunların'} doğru ve yanlış sayısını yazar mısın?\n${liste(sonucsuz)}`] : []),
  ].join('\n\n');
}

export function gecikmeYazisi(enGec: string, tarih: string) {
  return enGec < tarih ? `Gecikti. En geç ${kisaTarih(enGec)} günü yazılacaktı.` : enGec === tarih ? 'Bugün son gün.' : `En geç ${kisaTarih(enGec)}.`;
}

/** İş yapıldıktan sonra ekranda çıkan yazı ve varsa geri alma işi. */
export function isSonucu(is: TopluIsi, v: TopluVerisi): { mesaj: string; geri?: TopluIsi } {
  switch (is.tur) {
    case 'sor': return { mesaj: `${is.mesajlar.length} öğrenciye soruldu.` };
    case 'isaret': return { mesaj: 'Yazıldı.', geri: { tur: 'geriAl', id: is.id, eksik: v.ogrenciler.flatMap((o) => o.isler).find((g) => g.id === is.id)?.eksik ?? 'isaret' } };
    case 'aciklama': return { mesaj: `${iyelik(v.aciklamalar.find((a) => a.ogrenciId === is.ogrenciId)?.ad ?? 'Öğrenci')} velisi 3 saat sonra görecek.`, geri: { tur: 'aciklamaSil', id: is.id } };
    default: return { mesaj: 'Geri alındı.' };
  }
}
