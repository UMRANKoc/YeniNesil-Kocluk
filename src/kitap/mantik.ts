import { kullaniciAdiDuzelt } from '../ortak/metin';
import { gunFarki } from '../ortak/tarih';
import type { BelirsizTest, KitapAyari, KitapIsi, KitapKonusu, KitaplarBilgisi, KitapTesti, KocKitapIsi, KocKitapOgrencisi, KocKitapVerisi, OgrenciKitabi, RafKitabi, RafKonusu, TestDurumu, YazilanTest } from '../servis';

// Kitap kontrolünün kuralları: sıradaki test, atlanan, hız, plan azaltma, koça düşen işler.
// Ekran da deneme sunucusu da aynı kuralı kullanır.

/** Yazım farkına bakmadan karşılaştırır: "Uslu ifadeler" ile "Üslü İfadeler" aynıdır. */
export const sade = kullaniciAdiDuzelt;
export const ayniAd = (a: string, b: string) => sade(a) === sade(b);

export const DOKUNULDU: TestDurumu[] = ['once', 'cozuldu', 'bekliyor', 'yarim'];
export const ACIK: TestDurumu[] = ['bos', 'yarim', 'atlandi'];
const sonIslenen = (k: KitapKonusu) => Math.max(0, ...k.testler.filter((t) => DOKUNULDU.includes(t.durum)).map((t) => t.no));

export const testSorusu = (k: { soru: number }, t: { soru?: number }) => t.soru ?? k.soru;
export const bosSayisi = (k: { soru: number }, t: KitapTesti) => testSorusu(k, t) - t.dogru! - t.yanlis!;
export const acikVar = (k: KitapKonusu) => k.testler.some((t) => t.plan && ACIK.includes(t.durum));

/** Koçun sıraya aldığı, yarım kalan ya da işlenen en büyük numaradan sonraki ilk test. */
export function siradaki(k: KitapKonusu, yarimDahil = true): KitapTesti | undefined {
  const planli = k.testler.some((t) => t.plan);
  const son = sonIslenen(k);
  return (
    k.testler.find((t) => t.sirada && t.durum !== 'cozuldu' && t.durum !== 'bekliyor') ??
    (yarimDahil ? k.testler.find((t) => t.durum === 'yarim') : undefined) ??
    k.testler.find((t) => t.no > son && t.durum === 'bos' && (t.plan || !planli)) ??
    // İleride boş test kalmayınca atlananlar sıraya döner. "Konuyu görmedik" ve "Takıldım" koçu bekler.
    k.testler.find((t) => t.plan && t.durum === 'atlandi' && t.neden === 'Sonra çözeceğim') ??
    k.testler.find((t) => t.plan && t.durum === 'atlandi' && !t.neden)
  );
}

/** Bir test işlem görünce ondan önceki boş testler atlanmış, sonrakiler boş olur. */
export function atlat(k: KitapKonusu): KitapKonusu {
  const son = sonIslenen(k);
  return {
    ...k,
    testler: k.testler.map((t) => {
      if (t.no < son && t.durum === 'bos') return { ...t, durum: 'atlandi' };
      return t.no > son && t.durum === 'atlandi' ? { ...t, durum: 'bos', neden: undefined } : t;
    }),
  };
}

/** Testin yalnız koça ait bilgisi kalır. */
const bosalt = ({ no, plan, sirada, eskiPlan, soru }: KitapTesti): KitapTesti => ({ no, plan, sirada, eskiPlan, soru, durum: 'bos' });

const konuyuDegistir = (l: OgrenciKitabi[], kitap: string, konu: string, f: (k: KitapKonusu) => KitapKonusu) =>
  l.map((k) => (k.id !== kitap ? k : { ...k, konular: k.konular.map((c) => (c.ad === konu ? f(c) : c)) }));

export const yeniKonu = (ad: string, sayi: number, soru: number, sorular?: number[]): KitapKonusu => ({
  ad, soru, testler: Array.from({ length: sayi }, (_, i) => ({ no: i + 1, plan: false, durum: 'bos' as const, ...(sorular && sorular[i] !== soru && { soru: sorular[i] }) })),
});

/** En sık geçen soru sayısı konunundur; hepsi aynı değilse liste de durur. */
export function rafKonusu(ad: string, sorular: number[]): RafKonusu {
  const say = (n: number) => sorular.filter((x) => x === n).length;
  const soru = sorular.reduce((a, x) => (say(x) > say(a) ? x : a), sorular[0]);
  return { ad, sayi: sorular.length, soru, ...(say(soru) < sorular.length && { sorular }) };
}
export const sorulari = (k: RafKonusu) => k.sorular ?? Array<number>(k.sayi).fill(k.soru);
/** "12 test, her biri 12 soru" */
export const rafYazisi = (k: RafKonusu) => (k.sorular ? `${k.sayi} test, ${Math.min(...k.sorular)} ile ${Math.max(...k.sorular)} soru arası` : `${k.sayi} test, her biri ${k.soru} soru`);
/** Kitabın sınıfına ve programına uyan konular. */
export const konuListesi = (konular: Record<string, string[]>, k: { ders: string; sinif: string; program: string }) => konular[`${k.ders}|${k.sinif}|${k.program}`] ?? konular[k.ders] ?? [];

/** Kütüphanedeki kitap öğrenciye hep yedek eklenir. */
const raftan = (r: RafKitabi, yeni?: boolean): OgrenciKitabi => ({ id: r.id, ad: r.ad, ders: r.ders, tur: 'yedek', yeni, konular: r.konular.map((k) => yeniKonu(k.ad, k.sayi, k.soru, k.sorular)) });

/** Öğrencinin işi. Telefon hemen gösterir, sunucu aynı kuralla kaydeder. */
export function uygula(v: KitaplarBilgisi, is: KitapIsi): KitaplarBilgisi {
  switch (is.tur) {
    case 'test':
      return {
        ...v,
        kitaplar: konuyuDegistir(v.kitaplar, is.kitap, is.konu, (k) =>
          atlat({
            ...k,
            testler: k.testler.map((t) => {
              if (t.no !== is.no || t.bakildi) return t;
              const s = is.sonuc;
              if (s.durum === 'neden') return t.durum === 'atlandi' ? { ...t, neden: s.neden } : t;
              const temiz = bosalt(t);
              if (s.durum === 'cozmedi') return { ...temiz, cozmedi: t.durum === 'once' || undefined };
              // Sonuç sonradan yazılınca çözdüğü gün değişmez.
              const tarih = (t.durum === 'cozuldu' || t.durum === 'bekliyor') && t.tarih ? t.tarih : is.tarih;
              const kendi = t.durum === 'cozuldu' || t.durum === 'bekliyor' ? t.kendi : !programda(v.program, is.konu, is.no) || undefined;
              if (s.durum === 'cozuldu') return { ...temiz, sirada: undefined, durum: 'cozuldu', dogru: s.dogru, yanlis: s.yanlis, tarih, kendi };
              if (s.durum === 'bekliyor') return { ...temiz, sirada: undefined, durum: 'bekliyor', tarih, kendi };
              return { ...temiz, sirada: undefined, durum: 'once', beyan: true, tarih };
            }),
          }),
        ),
      };
    case 'once':
      return { ...v, sor: v.sor.filter((x) => x !== is.konu), kitaplar: konuyuDegistir(v.kitaplar, is.kitap, is.konu, (k) => onceYaz(k, is.n)) };
    case 'hatirlamiyor':
      return { ...v, sor: [...new Set([...v.sor, is.konu])] };
    case 'ekle': {
      if ([...v.kitaplar, ...v.onay].some((k) => ayniAd(k.ad, is.ad))) return v;
      const r = v.raf.find((x) => ayniAd(x.ad, is.ad));
      return r ? { ...v, kitaplar: [...v.kitaplar, raftan(r, true)] } : { ...v, onay: [...v.onay, { ad: is.ad, testler: [] }] };
    }
    case 'yaz':
    case 'yazSil': {
      const cikan = is.tur === 'yazSil' ? [is] : [is.test, ...(is.eski ? [is.eski] : [])];
      const ayni = (t: YazilanTest) => cikan.some((c) => c.no === t.no && ayniAd(c.konu, t.konu));
      return {
        ...v,
        onay: v.onay.map((o) => {
          if (o.ad !== is.ad) return o;
          const sira = o.testler.findIndex(ayni);
          const testler = o.testler.filter((t) => !ayni(t));
          if (is.tur === 'yaz') testler.splice(sira < 0 ? testler.length : sira, 0, is.test);
          return { ...o, testler };
        }),
      };
    }
    case 'geri':
      return {
        ...v,
        kitaplar: konuyuDegistir(v.kitaplar, is.kitap, is.konu.ad, (k) => ({
          ...k,
          testler: k.testler.map((t) => {
            const eski = is.konu.testler.find((x) => x.no === t.no);
            // Koçun bu arada verdiği karar korunur.
            return !eski || t.bakildi ? t : { ...eski, plan: t.plan, eskiPlan: t.eskiPlan, bakildi: undefined };
          }),
        })),
      };
  }
}

/** "Önceden çözdüklerim" en çok kaçıncı teste kadar yazılabilir? İlk kayıtlı teste kadar. */
export function onceSiniri(k: KitapKonusu) {
  const ilk = k.testler.find((t) => ['cozuldu', 'bekliyor', 'yarim'].includes(t.durum) || t.beyan);
  return { ilk: ilk?.no, enCok: ilk ? ilk.no - 1 : k.testler.length, simdi: Math.max(0, ...k.testler.filter((t) => t.durum === 'once' && !t.beyan).map((t) => t.no)) };
}

export function onceYaz(k: KitapKonusu, n: number): KitapKonusu {
  const { enCok } = onceSiniri(k);
  return atlat({ ...k, testler: k.testler.map((t) => (t.no > enCok || !['bos', 'once', 'atlandi'].includes(t.durum) ? t : t.no <= n && !t.cozmedi ? { ...bosalt(t), durum: 'once' } : { ...bosalt(t), neden: t.neden, cozmedi: t.cozmedi })) });
}

export const programda = (program: KitaplarBilgisi['program'], konu: string, no: number) => program.some((p) => p.konu === konu && p.no === no);

export interface TestYeri { kitap: string; konu: string; no: number }

/** Sonucu girilmeyi bekleyenler, eskisi önce. */
export const bekleyenler = (l: OgrenciKitabi[]) =>
  l.flatMap((k) => k.konular.flatMap((c) => c.testler.filter((t) => t.durum === 'bekliyor').map((t) => ({ kitap: k.id, konu: c.ad, no: t.no, tarih: t.tarih! })))).sort((a, b) => a.tarih.localeCompare(b.tarih));

const sonTarih = (l: KitapTesti[]) => l.reduce((a, t) => (t.tarih && t.tarih > a ? t.tarih : a), '');

/** Kitabın kartında önce programdaki test, yoksa son çalışılan konunun sıradakisi. */
export function kartTesti(k: OgrenciKitabi, program: KitaplarBilgisi['program'] = []) {
  for (const p of k.tur === 'ana' ? program : []) {
    const konu = k.konular.find((c) => c.ad === p.konu);
    const test = konu?.testler.find((t) => t.no === p.no);
    if (konu && test && (test.durum === 'bos' || test.durum === 'atlandi')) return { konu, test, program: true };
  }
  const [ilk] = k.konular.filter((c) => !c.gelmedi && siradaki(c)).sort((a, b) => sonTarih(b.testler).localeCompare(sonTarih(a.testler)));
  return ilk && { konu: ilk, test: siradaki(ilk)!, program: false };
}

/** Ana kitaplar: önce programdaki, sonra son çalışılan. */
export function kartlar(v: KitaplarBilgisi) {
  return v.kitaplar
    .filter((k) => k.tur === 'ana')
    .map((kitap) => ({ kitap, siradaki: kartTesti(kitap, v.program) }))
    .sort((a, b) => Number(!!b.siradaki?.program) - Number(!!a.siradaki?.program) || sonTarih(b.kitap.konular.flatMap((c) => c.testler)).localeCompare(sonTarih(a.kitap.konular.flatMap((c) => c.testler))));
}

// Koçun gördükleri

export interface PlanliTest extends KitapTesti { kitap: string; konu: string; soru: number }

/** Plana sayılan testler: yalnız ana kitap, yalnız planlı. */
export const planlilar = (l: OgrenciKitabi[]): PlanliTest[] =>
  l.filter((k) => k.tur === 'ana').flatMap((k) => k.konular.flatMap((c) => c.testler.filter((t) => t.plan).map((t) => ({ ...t, kitap: k.id, konu: c.ad, soru: testSorusu(c, t) }))));

/** Haftalık hız, ondalığı yukarı. */
const haftalik = (test: number, hafta: number) => Math.ceil((test / hafta) * 10 - 1e-9) / 10;

export function ozet(o: KocKitapOgrencisi, ayar: KitapAyari, tarih: string) {
  const l = planlilar(o.kitaplar);
  const say = (d: TestDurumu) => l.filter((t) => t.durum === d).length;
  const hafta = Math.floor(gunFarki(tarih, o.sinav ?? ayar.sinav) / 7) - ayar.tekrarHafta;
  const kalan = say('bos') + say('yarim') + say('atlandi');
  const kayitGun = ayar.kayitHafta * 7;
  const son = l.filter((t) => t.durum === 'cozuldu' && gunFarki(t.tarih!, tarih) <= kayitGun).length / ayar.kayitHafta;
  const erken = gunFarki(o.ilkKayit, tarih) < kayitGun;
  return {
    planli: l.length,
    sonuclu: say('cozuldu'),
    once: say('once'),
    cozulen: say('cozuldu') + say('once'),
    bekliyor: say('bekliyor'),
    yarim: say('yarim'),
    atlandi: say('atlandi'),
    kalan,
    hafta,
    /** Sınava az kalınca ya da kayıt azken hız yazılmaz. */
    gereken: hafta > 0 ? haftalik(kalan, hafta) : undefined,
    son: erken ? undefined : son,
    /** Bu hızla yetişmeyen test sayısı. */
    fazla: hafta > 0 && !erken ? Math.max(0, kalan - Math.floor(son * hafta)) : 0,
    konu: new Set(l.map((t) => t.konu)).size,
    bakilan: l.filter((t) => t.durum === 'cozuldu' && t.bakildi).length,
    sonKontrol: l.reduce((a, t) => (t.bakildi && t.bakildi > a ? t.bakildi : a), ''),
  };
}

export const azalinca = (kalan: number, cikan: number, hafta: number) => haftalik(kalan - cikan, hafta);

/** Hangi konudan kaç test çıkabilir ve sitenin önerisi. Eksik çıkan konuya dokunulmaz, gerisi boş testle orantılı. */
export function azaltOnerisi(o: KocKitapOgrencisi, ayar: KitapAyari, hedef: number) {
  const m = new Map<string, { anahtar: string; konu: string; planli: number; bos: number }>();
  for (const t of planlilar(o.kitaplar)) {
    const anahtar = `${t.kitap}|${t.konu}`;
    const x = m.get(anahtar) ?? { anahtar, konu: t.konu, planli: 0, bos: 0 };
    m.set(anahtar, x);
    x.planli++;
    if (t.durum === 'bos' && !t.sirada) x.bos++;
  }
  const l = [...m.values()].map((x) => ({ ...x, eksik: o.eksik.includes(x.konu), enCok: Math.max(0, Math.min(x.bos, x.planli - ayar.enAzPlan)), n: 0, pay: 0 }));
  const aday = l.filter((x) => !x.eksik && x.enCok);
  const toplam = aday.reduce((a, x) => a + x.bos, 0);
  for (const x of aday) {
    x.pay = (hedef * x.bos) / toplam;
    x.n = Math.min(x.enCok, Math.floor(x.pay));
  }
  let kalan = Math.min(hedef, aday.reduce((a, x) => a + x.enCok, 0)) - aday.reduce((a, x) => a + x.n, 0);
  for (; kalan > 0; kalan--) aday.filter((x) => x.n < x.enCok).sort((a, b) => b.pay - b.n - (a.pay - a.n))[0].n++;
  return l.filter((x) => x.enCok);
}

/** Testte iyi, denemede zor. Az soruyla uyarı çıkmaz, yalnız koç görür. */
export function farklar(o: KocKitapOgrencisi, ayar: KitapAyari, tarih: string) {
  const cozulen = planlilar(o.kitaplar).filter((t) => t.durum === 'cozuldu' && gunFarki(t.tarih!, tarih) <= ayar.farkGun);
  return Object.entries(o.denemeler)
    .map(([konu, l]) => {
      const testler = cozulen.filter((t) => t.konu === konu);
      const topla = (f: (t: PlanliTest) => number) => testler.reduce((a, t) => a + f(t), 0);
      return { konu, testler, soru: topla((t) => t.soru), dogru: topla((t) => t.dogru!), denemeDogru: l.reduce((a, x) => a + x[0], 0), denemeSoru: l.reduce((a, x) => a + x[1], 0), deneme: l.length };
    })
    .filter(
      (x) =>
        x.testler.length >= ayar.farkTest &&
        x.soru >= ayar.farkSoru &&
        x.dogru / x.soru >= ayar.farkTestUst &&
        x.deneme >= ayar.farkDeneme &&
        x.denemeSoru >= ayar.farkDenemeSoru &&
        x.denemeDogru / x.denemeSoru < ayar.farkDenemeAlt &&
        !o.kapananFark.includes(farkAnahtari(x)),
    );
}
export const farkAnahtari = (x: { konu: string; deneme: number }) => `${x.konu}|${x.deneme}`;

/** Koçun açtığı iş ya da test. Öğrencisi ayrıca bilinir. */
export type Acik =
  | ({ tur: 'test' } & TestYeri)
  | { tur: 'fark'; konu: string }
  | { tur: 'sor'; konu: string }
  | { tur: 'yeni'; kitap: string; konu?: string }
  | { tur: 'onay'; ad: string }
  | { tur: 'azalt' }
  | { tur: 'eski' };

export interface Is { ad: string; not: string; kisa: string; ac: Acik }

/** Bir öğrenci için koçtan beklenenler. */
export function isler(o: KocKitapOgrencisi, ayar: KitapAyari, tarih: string): Is[] {
  const l: Is[] = o.onay.filter((x) => !x.konusacak).map((x) => ({ ad: 'Yeni kitap adı onay bekliyor', kisa: 'yeni kitap adı', not: x.ad, ac: { tur: 'onay', ad: x.ad } }));
  if (o.eskiKitap) l.push({ ad: 'Kitabı eski programa göre', kisa: 'kitabı eski programa göre', not: `${o.eskiKitap.ad}, ${o.eskiKitap.yil}`, ac: { tur: 'eski' } });
  const planli = planlilar(o.kitaplar);
  const yer = (t: PlanliTest): Acik => ({ tur: 'test', kitap: t.kitap, konu: t.konu, no: t.no });
  for (const t of planli)
    if (t.durum === 'atlandi' && !t.sirada && t.neden !== 'Konuyu görmedik')
      l.push({ ad: `${t.konu}, Test ${t.no} atlandı`, kisa: t.neden === 'Takıldım' ? 'takıldığı 1 test' : 'atlanan 1 test', not: t.neden ? `${o.ad}: ${t.neden}` : 'Neden seçmedi.', ac: yer(t) });
  for (const t of planli) {
    const gun = t.durum === 'bekliyor' ? gunFarki(t.tarih!, tarih) : 0;
    if (gun >= ayar.bekleme) l.push({ ad: `${t.konu}, Test ${t.no}`, kisa: `${gun} gündür bekleyen sonuç`, not: `Çözdü, sonucu ${gun} gündür girilmedi.${t.hatirlatildi ? ' Hatırlattın.' : ''}`, ac: yer(t) });
  }
  for (const f of farklar(o, ayar, tarih)) l.push({ ad: `${f.konu}: testte iyi, denemede zor`, kisa: 'test ve deneme farkı', not: `Testte ${f.dogru}/${f.soru}, denemelerde ${f.denemeDogru}/${f.denemeSoru} doğru.`, ac: { tur: 'fark', konu: f.konu } });
  for (const konu of o.sor) l.push({ ad: `${konu}: kaldığı testi sor`, kisa: 'kaldığı test', not: 'Siteden önce çözdüklerini hatırlamıyor.', ac: { tur: 'sor', konu } });
  for (const k of o.kitaplar.filter((x) => x.yeni)) l.push({ ad: 'Yeni kitap ekledi', kisa: 'yeni eklediği kitap', not: k.ad, ac: { tur: 'yeni', kitap: k.id } });
  for (const konu of new Set(planli.map((t) => t.konu))) {
    if (planli.some((t) => t.konu === konu && ACIK.includes(t.durum))) continue;
    const bos = (k: OgrenciKitabi) => k.konular.find((c) => c.ad === konu)?.testler.filter((t) => t.durum === 'bos').length ?? 0;
    const yedek = o.kitaplar.find((k) => k.tur === 'yedek' && bos(k));
    if (yedek) l.push({ ad: `${konu}: plandaki testler bitti`, kisa: 'biten konu', not: `Yedekte ${bos(yedek)} boş test var.`, ac: { tur: 'yeni', kitap: yedek.id, konu } });
  }
  return l;
}

/** Bakılmamış yeni sonuçlar: önce eksik konu, sonra yanlışı ve boşu çok olan. Konu başına bir. */
export function kontrolOnerisi(o: KocKitapOgrencisi, tarih: string) {
  const puan = (t: PlanliTest) => (o.eksik.includes(t.konu) ? 1000 : 0) + t.soru - t.dogru!;
  const gorulen = new Set<string>();
  return planlilar(o.kitaplar)
    .filter((t) => t.durum === 'cozuldu' && !t.bakildi && gunFarki(t.tarih!, tarih) <= 28)
    .sort((a, b) => puan(b) - puan(a) || b.tarih!.localeCompare(a.tarih!))
    .filter((t) => !gorulen.has(t.konu) && gorulen.add(t.konu));
}

/** Çalışılan ama ana kitabı kalmayan konular. */
export function sahipsizKonular(o: KocKitapOgrencisi) {
  const testler = (konu: string, ana: boolean) => o.kitaplar.filter((k) => (ana ? k.tur === 'ana' : k.tur !== 'bitti')).flatMap((k) => k.konular.filter((c) => c.ad === konu).flatMap((c) => c.testler));
  const adlar = new Set(o.kitaplar.filter((k) => k.tur !== 'bitti').flatMap((k) => k.konular.map((c) => c.ad)));
  return [...adlar].filter((a) => {
    const l = testler(a, false);
    return l.some((t) => t.durum === 'bos') && l.some((t) => t.plan || t.eskiPlan || t.durum !== 'bos') && !testler(a, true).some((t) => t.plan);
  });
}

/** Ana kitap değişince eskisinin planı saklanır, geri dönünce o da döner. */
function turDegistir(l: OgrenciKitabi[], id: string, tur: 'ana' | 'yedek' | 'ara'): OgrenciKitabi[] {
  const kitap = l.find((k) => k.id === id)!;
  const ana = tur === 'ana';
  return l.map((k) => {
    if (k.id === id) {
      const hepsi = ana && !k.konular.some((c) => c.testler.some((t) => t.plan));
      return { ...k, tur, yeni: undefined, oto: ana && (hepsi || k.oto) ? true : undefined, konular: k.konular.map((c) => ({ ...c, testler: c.testler.map((t) => ({ ...t, plan: hepsi || (!ana && k.oto ? false : t.plan) })) })) };
    }
    if (k.tur !== 'ana') return k;
    return {
      ...k,
      konular: k.konular.map((c) => {
        if (!kitap.konular.some((x) => x.ad === c.ad)) return c;
        return { ...c, testler: c.testler.map((t) => (ana ? (t.plan && (t.durum === 'bos' || t.durum === 'atlandi') ? { ...t, plan: false, eskiPlan: true } : t) : t.eskiPlan ? { ...t, plan: true, eskiPlan: undefined } : t)) };
      }),
    };
  });
}

/** Öğrencinin onay beklerken yazdığı testler kitabına işlenir. Kitapta olmayan test de kaybolmaz. */
export function yazilaniIsle(k: OgrenciKitabi, testler: YazilanTest[], tarih: string): OgrenciKitabi {
  let konular = k.konular;
  for (const y of testler) {
    if (!konular.some((c) => ayniAd(c.ad, y.konu))) konular = [...konular, yeniKonu(y.konu, 0, y.soru)];
    konular = konular.map((c) => {
      if (!ayniAd(c.ad, y.konu)) return c;
      const l = [...c.testler, ...yeniKonu('', Math.max(0, y.no - c.testler.length), 0).testler.map((t) => ({ ...t, no: t.no + c.testler.length }))];
      return atlat({ ...c, testler: l.map((t) => {
        if (t.no !== y.no || DOKUNULDU.includes(t.durum)) return t;
        // Kitaptaki soru sayısı geçerlidir. Yazdığı sonuç ona sığmıyorsa öğrenci yeniden girer.
        if (t.no <= c.testler.length && y.dogru + y.yanlis > testSorusu(c, t)) return { ...t, durum: 'bekliyor', tarih, kendi: true };
        return { ...t, durum: 'cozuldu', dogru: y.dogru, yanlis: y.yanlis, tarih, kendi: true, ...(t.no > c.testler.length && y.soru !== c.soru && { soru: y.soru }) };
      }) });
    });
  }
  return { ...k, konular };
}

/** Koçun kararı. Deneme sunucusu bununla kaydeder. */
export function kocUygula(v: KocKitapVerisi, is: KocKitapIsi, yeniId = ''): KocKitapVerisi {
  const kisi = (id: string, f: (o: KocKitapOgrencisi) => Partial<KocKitapOgrencisi>): KocKitapVerisi => ({ ...v, ogrenciler: v.ogrenciler.map((o) => (o.id === id ? { ...o, ...f(o) } : o)) });
  const onayla = (veri: KocKitapVerisi, r: RafKitabi, kisiId: string, ad: string) => ({
    ...veri,
    ogrenciler: veri.ogrenciler.map((o) => {
      const bekleyen = o.onay.find((x) => x.ad === ad);
      if (o.id !== kisiId || !bekleyen) return o;
      const eski = o.kitaplar.find((k) => k.id === r.id);
      const yeni = yazilaniIsle(eski ?? raftan(r), bekleyen.testler, v.tarih);
      return { ...o, onay: o.onay.filter((x) => x !== bekleyen), kitaplar: eski ? o.kitaplar.map((k) => (k === eski ? yeni : k)) : [...o.kitaplar, yeni] };
    }),
  });
  switch (is.tur) {
    case 'test':
      return kisi(is.kisi, (o) => ({
        kitaplar: konuyuDegistir(o.kitaplar, is.kitap, is.konu, (k) => ({
          ...k,
          gelmedi: is.ne === 'sirada' ? undefined : k.gelmedi,
          testler: k.testler.map((t) => {
            // Konuda sıraya alınan tek test olur.
            if (t.no !== is.no) return is.ne === 'sirada' ? { ...t, sirada: undefined } : t;
            return { ...t, ...{ kontrol: { bakildi: v.tarih }, kontrolGeri: { bakildi: undefined }, sirada: { sirada: true, plan: true }, cikar: { plan: false, sirada: undefined }, plan: { plan: true }, hatirlat: { hatirlatildi: v.tarih } }[is.ne] };
          }),
        })),
      }));
    case 'kitapTuru':
      return kisi(is.kisi, (o) => ({ kitaplar: turDegistir(o.kitaplar, is.kitap, is.yeni) }));
    case 'yedekKalsin':
      return kisi(is.kisi, (o) => ({ kitaplar: o.kitaplar.map((k) => (k.id === is.kitap ? { ...k, yeni: undefined } : k)) }));
    case 'azalt':
      return kisi(is.kisi, (o) => ({
        kitaplar: o.kitaplar.map((k) => ({
          ...k,
          konular: k.konular.map((c) => {
            const n = k.tur === 'ana' ? is.sayilar[`${k.id}|${c.ad}`] ?? 0 : 0;
            // Sondan çıkar, koçun sıraya aldığına dokunulmaz.
            const cikan = n ? c.testler.filter((t) => t.plan && t.durum === 'bos' && !t.sirada).slice(-n) : [];
            return cikan.length ? { ...c, testler: c.testler.map((t) => (cikan.includes(t) ? { ...t, plan: false } : t)) } : c;
          }),
        })),
      }));
    case 'farkKapat':
      return kisi(is.kisi, (o) => ({ kapananFark: [...o.kapananFark, farkAnahtari({ konu: is.konu, deneme: o.denemeler[is.konu]?.length ?? 0 })] }));
    case 'kaldigi':
      return kisi(is.kisi, (o) => ({
        sor: o.sor.filter((x) => x !== is.konu),
        kitaplar: o.kitaplar.map((k) => (k === kaldigiKitap(o, is.konu) ? { ...k, konular: k.konular.map((c) => (c.ad === is.konu ? onceYaz(c, is.n) : c)) } : k)),
      }));
    case 'onay': {
      const r = v.raf.find((x) => x.id === is.raf);
      return r ? onayla(v, r, is.kisi, is.ad) : kisi(is.kisi, (o) => ({ onay: o.onay.map((x) => (x.ad === is.ad ? { ...x, konusacak: true } : x)) }));
    }
    case 'rafaEkle': {
      const r = { ...is.kitap, id: yeniId };
      const yeni = { ...v, raf: [...v.raf, r] };
      return is.onay ? onayla(yeni, r, is.onay.kisi, is.onay.ad) : yeni;
    }
    case 'konusuBelli': {
      const r = v.raf.find((x) => x.id === is.raf);
      if (!r) return v;
      const eklenen = is.secilen.map((s) => ({ konu: s.konu, soru: r.belirsiz.find((b) => b.ad === s.ad)!.soru }));
      const kitap = { ...r, ...konuyaKat(r.konular, r.belirsiz, is.secilen) };
      return {
        ...v,
        raf: v.raf.map((x) => (x === r ? kitap : x)),
        // Kitabı olan öğrencide de yeni testler açılır, sonuçları korunur.
        ogrenciler: v.ogrenciler.map((o) => ({
          ...o,
          kitaplar: o.kitaplar.map((k) => {
            if (k.id !== r.id) return k;
            let konular = k.konular;
            for (const e of eklenen) {
              const c = konular.find((x) => x.ad === e.konu);
              konular = c ? konular.map((x) => (x === c ? { ...c, testler: [...c.testler, { no: c.testler.length + 1, plan: false, durum: 'bos', ...(e.soru !== c.soru && { soru: e.soru }) }] } : x)) : [...konular, yeniKonu(e.konu, 1, e.soru)];
            }
            return { ...k, konular };
          }),
        })),
      };
    }
    case 'eskiKitap':
      return kisi(is.kisi, (o) => {
        const e = o.eskiKitap;
        if (!e) return {};
        const secilen = e.konular.filter((k) => is.konular.includes(k.ad));
        if (!secilen.length) return { eskiKitap: undefined, onay: [...o.onay, { ad: e.ad, testler: [], konusacak: true }] };
        return { eskiKitap: undefined, kitaplar: [...o.kitaplar, { id: 'eski-' + sade(e.ad).replace(/\W+/g, '-'), ad: e.ad, ders: e.ders, tur: 'yedek', konular: secilen.map((k) => yeniKonu(k.ad, k.sayi, k.soru)) }] };
      });
  }
}

export const kaldigiKitap = (o: KocKitapOgrencisi, konu: string) => o.kitaplar.find((k) => k.tur === 'ana' && k.konular.some((c) => c.ad === konu)) ?? o.kitaplar.find((k) => k.konular.some((c) => c.ad === konu));

/** Konusu belli olan testler kitaba geçer, kalanı iş olarak durur. */
export function konuyaKat(konular: RafKitabi['konular'], belirsiz: BelirsizTest[], secilen: { ad: string; konu: string }[]) {
  const son = [...konular];
  for (const s of secilen) {
    const { soru } = belirsiz.find((b) => b.ad === s.ad)!;
    const i = son.findIndex((x) => x.ad === s.konu);
    if (i >= 0) son[i] = rafKonusu(s.konu, [...sorulari(son[i]), soru]);
    else son.push(rafKonusu(s.konu, [soru]));
  }
  return { konular: son, belirsiz: belirsiz.filter((b) => !secilen.some((s) => s.ad === b.ad)) };
}

export const testSayisi = (k: { konular: { sayi: number }[] }) => k.konular.reduce((a, x) => a + x.sayi, 0);
export const ondalik = (n: number) => String(Math.round(n * 10) / 10).replace('.', ',');
