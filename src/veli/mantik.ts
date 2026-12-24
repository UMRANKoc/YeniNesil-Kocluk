import type { GorevSonu, PlanDersi, ProgramGorevi, SinavBilgisi, VeliBilgisi } from '../servis';
import { bulunma, iyelik, saatte, sayiIyelik, yonelme } from '../ortak/metin';
import { egilim } from '../ortak/net';
import { bugunTarihi, gunEkle, haftaninGunu, haftaYazisi, kisaTarih, saatYaz } from '../ortak/tarih';

// Velinin gördüğü cümleler. "Yapılmadı" yazmaz, yüzde ve kıyas yoktur.

const SIRA: GorevSonu[] = ['yapildi', 'sonucsuz', 'yarim', 'yarimDevir', 'devir', 'cikarildi', 'karar', 'mazeret'];

/** Toplam tutar, sıfır olan durum yazılmaz. */
export function haftaSonucu({ biten, suren }: Pick<VeliBilgisi, 'suren' | 'biten'>) {
  if (!biten) return null;
  const { sonlar, hafta } = biten;
  const say = (s: GorevSonu) => sonlar[s] ?? 0;
  const toplam = SIRA.reduce((t, s) => t + say(s), 0);
  // Yeni özet açılana dek görünen eski özette "bu hafta" yanlış haftayı gösterir.
  const nereye = gunEkle(hafta, 7) === suren.hafta ? 'bu haftaya' : `${haftaYazisi(gunEkle(hafta, 7))} haftasına`;
  const yazi: Record<GorevSonu, string> = {
    yapildi: '',
    sonucsuz: 'bitti, sonucu girilmedi',
    yarim: 'yarım',
    yarimDevir: `yarım, kalanı ${nereye} devredildi`,
    devir: `${nereye} devredildi`,
    cikarildi: 'programdan çıkarıldı',
    karar: 'koçun kararını bekliyor',
    mazeret: 'mazeretli',
  };
  const yapilan = say('yapildi');
  return {
    baslik: !toplam ? 'Bu hafta görev yoktu.' : !yapilan ? `${toplam} görev vardı.` : yapilan === toplam ? `${toplam} görevin hepsi yapıldı.` : `${toplam} görevin ${sayiIyelik(yapilan)} yapıldı.`,
    kutular: SIRA.flatMap((s) => Array.from({ length: say(s) }, () => s)),
    durumlar: SIRA.filter((s) => s !== 'yapildi' && say(s)).map((s) => ({ son: s, yazi: `${sayiIyelik(say(s))} ${yazi[s]}` })),
    sonucNotu: say('sonucsuz') > 0,
    onceki: biten.oncekiPlan === undefined ? '' : `Bir önceki hafta ${biten.oncekiPlan} görev planlanmıştı.`,
  };
}

export const ozetAcilisi = (hafta: string, saat: string) => `${kisaTarih(gunEkle(hafta, 7))} Pazartesi ${saatte(saat)}`;

/** Pazartesi, biten haftanın özeti veliye daha açılmadı. */
export const bekleyenOzet = (v: VeliBilgisi) => {
  const biten = gunEkle(v.suren.hafta, -7);
  return v.biten && v.biten.hafta < biten && haftaninGunu(v.tarih) === 0 ? haftaYazisi(biten) : '';
};

/** Veliye giden plan. Yarım kalan görev de yalnız soru sayısıyla yazar, "kalan" denmez. */
export function dersDers(l: { ders: string; konu?: string | null; is: ProgramGorevi['is'] | 'deneme'; soru?: number | null; no?: number }[]): PlanDersi[] {
  const yazi = ({ konu, is, soru, no }: (typeof l)[number]) => {
    if (konu === 'Paragraf') return `${soru} paragraf sorusu`;
    if (is === 'not') return 'Ders notunu gözden geçir';
    const ne = { test: soru ? `${soru} soru` : 'test', video: no ? `${no}. video` : 'video', ogren: 'konuyu öğren', deneme: 'deneme sınavı' }[is];
    return konu ? `${konu}, ${ne}` : ne[0].toLocaleUpperCase('tr') + ne.slice(1);
  };
  return [...new Set(l.map((x) => x.ders))].map((ders) => ({ ders, isler: l.filter((x) => x.ders === ders).map(yazi) }));
}

/** Koç yazmadıysa bu açıkça yazar, site koçun ağzından konuşmaz. */
export function kocYazisi({ koc, aciklama, aciklamaEnGec, tarih, suren }: VeliBilgisi): { baslik: string; metin: string; alt?: string } {
  if (aciklama?.metin) return { baslik: `${iyelik(koc)} açıklaması`, metin: aciklama.metin, alt: kisaTarih(aciklama.tarih) };
  const enGec = kisaTarih(aciklamaEnGec);
  const gecikti = tarih > aciklamaEnGec && `Açıklama gecikti, ${yonelme(koc)} hatırlatıldı.`;
  if (suren.gecGun) return { baslik: 'Programın gecikmesi', metin: `${koc} nedenini henüz yazmadı, kendisine hatırlatıldı.` };
  if (!aciklama) return { baslik: `${koc} henüz açıklama yazmadı`, metin: gecikti || `İlk açıklaması en geç ${bulunma(enGec)} gelir.` };
  return { baslik: `${koc} ayrıca açıklama yazmadı`, metin: `Son açıklaması: ${kisaTarih(aciklama.tarih)}. ${gecikti || `Sonraki en geç ${enGec}.`}` };
}

export function egilimYazisi(b: SinavBilgisi) {
  const e = egilim(b);
  if (e.tur === 'eksik')
    return {
      metin: e.kac ? `Eğilim için aynı yayından 3 tam deneme gerekiyor. Şu an ${e.kac} var (${e.yayin}).` : 'Henüz açılmış tam deneme yok. Eğilim için aynı yayından 3 tam deneme gerekiyor.',
      not: 'Farklı yayınların zorluğu farklıdır. Tek deneme karar verdirmez.',
    };
  return {
    metin: {
      belirsiz: 'Son 3 denemede belirgin bir değişim yok.',
      artti: 'Son 3 denemede net arttı. Sonraki deneme farklı olabilir.',
      azaldi: 'Son 3 denemede net azaldı. Bu, nedenini tek başına göstermez.',
      dalgali: 'Son 3 denemede net inip çıktı. Tek deneme karar verdirmez.',
    }[e.tur],
    not: `${b.esik} netten küçük farkı belirgin saymıyoruz. Denemelerin zorluğu değişir.`,
  };
}

/** "bugün 20.15'te", "yarın 20.15'te" ya da "28 Aralık 20.15'te" */
export function anYazisi(iso: string, bugun: string) {
  const t = new Date(iso);
  const gun = bugunTarihi(t);
  return `${gun === bugun ? 'bugün' : gun === gunEkle(bugun, 1) ? 'yarın' : kisaTarih(gun)} ${saatte(saatYaz(t))}`;
}
