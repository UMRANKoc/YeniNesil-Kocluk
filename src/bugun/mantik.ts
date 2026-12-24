import type { Gorev, Isaret, Isaretler, Program } from '../servis';

// Bugün ekranının kuralları. Görünümden ayrı durur ki tek başına sınanabilsin.

export type Engel = 'videoBekliyor' | 'yanitBekliyor' | 'kocBekliyor' | null;

/** Videoya bağlı test ne zaman açılır? */
export function engel(g: Gorev, isaretler: Isaretler): Engel {
  if (!g.bagli) return null;
  const video = isaretler[g.bagli];
  if (!video) return 'videoBekliyor';
  if (video.durum !== 'yapildi' || video.takildi) return 'kocBekliyor';
  return video.anladi ? null : 'yanitBekliyor';
}

export const ENGEL_YAZISI = {
  videoBekliyor: 'Videodan sonra',
  yanitBekliyor: 'Önce video sorusunu yanıtla',
  kocBekliyor: 'Koçunun yanıtını bekliyor',
};

/** Test çözüldü ama yanlış ve boş sayısı yazılmadı. */
export const sonucEksik = (g: Gorev, i?: Isaret) => g.tur === 'test' && i?.durum === 'yapildi' && i.yanlis === undefined;

export function gunuOzetle(gorevler: Gorev[], isaretler: Isaretler, oneAlinan: string | null) {
  const bekleyen = gorevler.filter((g) => !isaretler[g.id]);
  const uygun = bekleyen.filter((g) => !engel(g, isaretler));
  const simdi = uygun.find((g) => g.id === oneAlinan) ?? uygun[0];
  const kocta = bekleyen.filter((g) => engel(g, isaretler) === 'kocBekliyor');
  const sonra = bekleyen.filter((g) => g !== simdi && !kocta.includes(g));
  const isaretli = gorevler.filter((g) => isaretler[g.id]);
  const biten = isaretli.filter((g) => isaretler[g.id].durum === 'yapildi');
  // Dershanede çözülen testte sonuç isteğe bağlıdır, eksik sayılmaz.
  const eksikSonuc = biten.filter((g) => sonucEksik(g, isaretler[g.id]) && !isaretler[g.id].dershane).length;
  const koctaSayi = kocta.length + isaretli.length - biten.length;
  const kaldi = bekleyen.length - kocta.length;
  const sayac =
    `${biten.length} bitti, ${kaldi} kaldı${koctaSayi ? `, ${koctaSayi} koçunda` : ''}.` +
    (eksikSonuc ? ` ${eksikSonuc} testin sonucu eksik.` : '');
  return { simdi, sonra, kocta, isaretli, eksikSonuc, sayac, hepsiBitti: biten.length === gorevler.length };
}

/** "Telefonu bırakabilirsin" yalnız gerçekten iş kalmadıysa yazılır. */
export function gunSonu(ozet: ReturnType<typeof gunuOzetle>, program: Program, gorusmeSaati?: string) {
  const is: string[] = [];
  if (!ozet.hepsiBitti) is.push('Kalanını koçun planlayacak.');
  const kalan: string[] = [];
  if (gorusmeSaati) kalan.push(`Bugün ${gorusmeSaati} için görüşmen var.`);
  if (ozet.eksikSonuc) kalan.push(`${ozet.eksikSonuc} testin sonucu eksik.`);
  if (program.yoklama) kalan.push('4 soruluk yoklaman aşağıda.');
  return {
    baslik: !ozet.hepsiBitti ? 'Bugünü işaretledin.' : kalan.length ? 'Görevlerin bitti.' : 'Bugünlük bu kadar.',
    metin: [...is, ...kalan].join(' ') || 'Telefonu bırakabilirsin.',
  };
}

/** Yanlış ve boş sayısından doğruyu bulur. Sayılar testi aşarsa null. */
export function dogruSayisi(soru: number, yanlis: string, bos: string) {
  if (!yanlis || !bos) return null;
  const dogru = soru - Number(yanlis) - Number(bos);
  return Number.isInteger(dogru) && dogru >= 0 ? dogru : null;
}

/** Listede görevin altında yazan durum. Dil suçlamaz. */
export function durumYazisi(g: Gorev, i: Isaret, gonderilmedi: boolean) {
  const metin = (() => {
    if (i.durum === 'islenmedi') return 'Bu konu işlenmedi. Koçun yeniden planlayacak.';
    if (i.durum === 'yapilmadi') return 'Koçun bunu görecek ve birlikte yeniden planlayacaksınız.';
    if (i.durum === 'yarim') return `${i.kac ? `${g.soru} sorunun ${i.kac} tanesi` : 'Bir kısmı'} yapıldı. Kalanını koçun planlayacak.`;
    if (g.tur === 'test' && i.yanlis !== undefined) return `Yapıldı: ${g.soru! - i.yanlis - i.bos!} doğru, ${i.yanlis} yanlış, ${i.bos} boş`;
    if (i.dershane) return 'Dershanede yapıldı' + (g.tur === 'test' ? '. İstersen sonucunu da yaz.' : '');
    if (g.tur === 'test') return 'Yapıldı, sonuç bekliyor';
    if (g.tur !== 'video') return 'Yapıldı';
    if (i.takildi) return gonderilmedi ? 'İzlendi, takıldığın yer var' : 'İzlendi. Takıldığın yer olduğunu koçuna haber verdik.';
    return i.anladi ? 'İzlendi, anladın' : 'İzlendi, yanıtın bekleniyor';
  })();
  return gonderilmedi ? metin.replace(/\.$/, '') + '. Bağlanınca gönderilecek.' : metin;
}
