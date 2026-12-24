import type { KocIsareti, KocSatiri, KocVerisi } from '../servis';

// "Bugün kime bakmalıyım" kuralları. Bakmak satırı kapatmaz, karar veya yanıt kapatır.

type Isaretler = Record<string, KocIsareti>;

export interface Durum {
  hal: 'acik' | 'soruldu' | 'kapandi';
  /** Satırda nedenin yerine yazılır. */
  yazi: string;
  geriAlinir?: boolean;
  /** Mesaj yazıldı ama sunucuya ulaşmadı. */
  bekliyor?: boolean;
}

export function satirDurumu(s: KocSatiri, i: KocIsareti | undefined, gonderilmedi: boolean, sonrakiGun: string): Durum {
  if (!i) return { hal: s.grup === 'bekleyen' ? 'soruldu' : 'acik', yazi: s.neden };
  if (i.is === 'mesaj') {
    // Gitmeyen mesaj satırı kapatmaz, yoksa koç yanıt verdiğini sanır.
    if (gonderilmedi) return { hal: 'acik', yazi: 'Gönderilmedi, bağlanınca gidecek' + (s.is.tur === 'yanit' ? `. Söz saati ${s.is.soz}` : ''), bekliyor: true };
    return s.is.tur === 'yanit' ? { hal: 'kapandi', yazi: 'Yanıt gönderildi' } : { hal: 'soruldu', yazi: 'Bugün soruldu' };
  }
  if (i.is === 'ulasilamadi') return { hal: 'acik', yazi: `Ulaşılamadı, ${i.saat}. Yeniden ara.` };
  if (i.is === 'konusuldu') return { hal: 'acik', yazi: (s.is.tur === 'plan' && s.is.konusunca) || s.neden };
  const [yazi, geriAlinir] = kapanis(s, i, sonrakiGun);
  return { hal: 'kapandi', yazi: gonderilmedi ? yazi + '. Bağlanınca uygulanacak' : yazi, geriAlinir };
}

function kapanis(s: KocSatiri, i: KocIsareti, sonrakiGun: string): [string, boolean] {
  switch (i.is) {
    case 'secim': return [i.sonuc, true];
    case 'yarin': return [`${sonrakiGun} “${sonrakiGun === 'Yarın' ? 'Dünden' : 'Cumadan'} kaldı” diye çıkacak`, true];
    case 'yanitGerekmiyor': return ['Yanıt gerekmiyor dedin', true];
    case 'testAc': return [(s.is.tur === 'soru' && s.is.test ? s.is.test : 'Test') + ' açıldı', true];
    case 'onayla': return [`${s.ad} onaylandı, görevleri açıldı`, true];
    case 'reddet': return ['Oturum ve bağlantı kapatıldı. Numarayı öğrenci sayfasından düzelt', false];
    default: return [`${s.ad} ile görüştün`, true];
  }
}

export interface Is {
  satir: KocSatiri;
  durum: Durum;
}

/** Aynı öğrencinin işleri tek satırda toplanır. */
export interface Ogrenci {
  ad: string;
  sinif: string;
  isler: [Is, ...Is[]];
}

export function listeyiKur(v: KocVerisi, isaretler: Isaretler, gonderilmedi: (id: string) => boolean, sonrakiGun: string) {
  const kur = (satir: KocSatiri): Is => ({ satir, durum: satirDurumu(satir, isaretler[satir.id], gonderilmedi(satir.id), sonrakiGun) });
  const isler = v.satirlar.map(kur);
  const aramasiAcik = (id: string) => isler.some((i) => i.satir.ogrenciId === id && i.satir.is.tur === 'ara' && i.durum.hal === 'acik');

  // Yoklamada "Bugün görüşeceğim" denen öğrenci "Önce bunlar"a girer.
  const gorusulecek = v.yoklamalar
    .filter((y) => isaretler[y.id]?.is === 'gorusecek' && !aramasiAcik(y.ogrenciId))
    .map((y) => kur({ id: 'gorus-' + y.id, ogrenciId: y.ogrenciId, ad: y.ad, sinif: y.sinif, grup: 'once', neden: 'Bugün görüşeceğim dedin', sure: 'Bugün', gun: 0, is: { tur: 'ara', telefon: y.telefon } }));

  const sirali = [...isler.filter((i) => i.satir.grup === 'once'), ...gorusulecek, ...isler.filter((i) => i.satir.grup !== 'once')];
  const gruplar: Ogrenci[] = [];
  const yerler = new Map<string, Ogrenci>();
  for (const i of sirali) {
    if (i.durum.hal !== 'acik') continue;
    const g = yerler.get(i.satir.ogrenciId);
    if (g) g.isler.push(i);
    else {
      const yeni: Ogrenci = { ad: i.satir.ad, sinif: i.satir.sinif, isler: [i] };
      yerler.set(i.satir.ogrenciId, yeni);
      gruplar.push(yeni);
    }
  }
  const grup = (g: Ogrenci) => g.isler[0].satir.grup;
  const once = gruplar.filter((g) => grup(g) === 'once');
  const uzun = gruplar.filter((g) => grup(g) === 'uzun');
  const sira = gruplar.filter((g) => grup(g) === 'sira' || grup(g) === 'bekleyen');
  // Güvenlik satırları sınıra sayılır ama sınır yüzünden gizlenmez.
  const yer = Math.max(1, v.ayar.enCokOgrenci - once.length);
  return {
    once,
    sira: sira.slice(0, yer),
    kalan: sira.slice(yer),
    uzun,
    sorulan: sirali.filter((i) => i.durum.hal === 'soruldu'),
    kapanan: sirali.filter((i) => i.durum.hal === 'kapandi'),
    okunmamis: v.yoklamalar.filter((y) => !isaretler[y.id]).length,
  };
}

/** "3 öğrenci daha bekliyor. Hepsi bugün eklendi." */
export function kalanYazisi(kalan: Ogrenci[]) {
  const gun = Math.max(...kalan.flatMap((g) => g.isler.map((i) => i.satir.gun)));
  const enEski = gun === 0 ? 'Hepsi bugün eklendi.' : gun === 1 ? 'En eskisi dünden.' : `En uzun bekleyen: ${gun} iş günü.`;
  return `${kalan.length} öğrenci daha bekliyor. ${enEski}`;
}
