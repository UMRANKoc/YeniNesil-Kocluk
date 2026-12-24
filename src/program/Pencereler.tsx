import { useState, type ReactNode } from 'react';
import { Cerceve, Uyari } from '../koc/Cerceve';
import { Bag, Dugme } from '../ortak/parcalar';
import { gunEkle, haftaYazisi, kisaTarih } from '../ortak/tarih';
import type { ProgramBilgisi, ProgramGorevi, ProgramTaslagi } from '../servis';
import {
  asanGun, dakika, dersVar, farkliUygula, gorevSil, gunAdi, gundekiler, gune, GUNLER, ilkBosGun, kaynakYazisi,
  kilitli, nedenYazisi, otomatikGerekce, sinir, siradaki, siraHatasi, soruYazisi, yerVar, type Farkli,
} from './mantik';

export type Acik = { tur: 'ekle'; gun: number; yerine?: string } | { tur: 'gorev'; id: string } | { tur: 'farkli' } | { tur: 'karar' } | { tur: 'gerekce' };

interface Ortak {
  b: ProgramBilgisi;
  t: ProgramTaslagi;
  /** Değişikliği yazar, pencereyi kapatır, geri alma sunar. */
  uygula: (yeni: ProgramTaslagi, mesaj: string) => void;
  ac: (a: Acik) => void;
  kapat: () => void;
  bildirim: ReactNode;
}

interface Secenek<D> { deger: D; ad: string; alt?: string; kapali?: boolean }

function Grup<D extends string | number>({ ad, secenekler, secili, sec, tam }: { ad: string; secenekler: Secenek<D>[]; secili?: D; sec: (d: D) => void; tam?: boolean }) {
  return (
    <fieldset className={tam ? 'cipler tam' : 'cipler'}>
      <legend>{ad}</legend>
      {secenekler.map((s) => (
        <label key={s.deger}>
          <input type="radio" name={ad} checked={secili === s.deger} disabled={s.kapali} onChange={() => sec(s.deger)} />
          <span>{s.ad}{s.alt && <small>{s.alt}</small>}</span>
        </label>
      ))}
    </fieldset>
  );
}

function gunler(b: ProgramBilgisi, t: ProgramTaslagi, haric?: string): Secenek<number>[] {
  return GUNLER.map((ad, g) => {
    const kapali = !yerVar(b, t, g, haric);
    const alt = g < b.ilkGun ? 'Geçti' : g === t.dinlenme ? 'Dinlenme' : t.ozel[g] === 'yok' ? 'Çalışamayacak' : kapali ? 'Dolu' : b.tatiller.includes(g) ? 'Tatil' : '';
    return { deger: g, ad, alt, kapali };
  });
}

const kaydetYazisi = (b: ProgramBilgisi) => (b.gonderim ? 'Kaydet, öğrenci görsün' : 'Kaydet');
const gunBasligi = (b: ProgramBilgisi, g: number) => `${GUNLER[g]} · ${kisaTarih(gunEkle(b.hafta, g))}`;

function Alt({ kapat, sil }: { kapat: () => void; sil?: () => void }) {
  return (
    <div className="alt-sira">
      <Bag className="kucuk duz" onClick={kapat}>Vazgeç</Bag>
      {sil && <Bag className="kucuk sil" onClick={sil}>Görevi sil</Bag>}
    </div>
  );
}

export function ProgramPenceresi({ acik, ...o }: Ortak & { acik: Acik }) {
  if (acik.tur === 'ekle') return <Ekle {...o} {...acik} />;
  if (acik.tur === 'farkli') return <FarkliHafta {...o} />;
  if (acik.tur === 'karar') return <Karar {...o} />;
  if (acik.tur === 'gerekce') return <Gerekce {...o} />;
  const x = o.t.gorevler.find((g) => g.id === acik.id);
  return x ? <Gorev key={x.id} {...o} x={x} /> : null;
}

type Is = 'test' | 'test2' | 'not' | 'video';

function Ekle({ b, t, uygula, kapat, bildirim, gun, yerine }: Ortak & { gun: number; yerine?: string }) {
  const [ders, setDers] = useState('');
  const [konuAdi, setKonu] = useState('');
  const [is, setIs] = useState<Is>('test');
  const [uyari, setUyari] = useState('');
  const konular = b.konular[ders] ?? [];
  const konu = konular.find((k) => k.ad === konuAdi);

  const secenekler: (Secenek<Is> & { gorev: Pick<ProgramGorevi, 'is' | 'no' | 'soru'> })[] = [];
  if (konu) {
    const ilk = siradaki(t, konu, 'test');
    const ikinci = siradaki(t, konu, 'test', ilk);
    const test = (deger: Is, no: number, alt: string) => secenekler.push({ deger, ad: `Test ${no}, ${konu.soru} soru`, alt, gorev: { is: 'test', no, soru: konu.soru } });
    const son = konu.sonTest ?? Infinity;
    if (ilk <= son) test('test', ilk, `Sıradaki boş test · ${konu.kitap}`);
    if (ikinci <= son) test('test2', ikinci, konu.kitap);
    if (!konu.notsuz) secenekler.push({ deger: 'not', ad: 'Ders notunu gözden geçir', alt: `${b.ayar.notDakika} dk`, gorev: { is: 'not' } });
    if (konu.siradakiVideo) {
      const no = siradaki(t, konu, 'video');
      secenekler.push({ deger: 'video', ad: `Kamp, ${no}. video`, alt: `${b.ayar.videoDakika} dk`, gorev: { is: 'video', no } });
    }
  }

  function kaydet() {
    const secim = secenekler.find((s) => s.deger === is);
    if (!konu || !secim) return setUyari(konu ? 'Önce görevi seç.' : ders ? 'Önce konuyu seç.' : 'Önce dersi seç.');
    const cikan = yerine ? gorevSil(t, yerine) : { taslak: t, testiDe: false };
    const yeni: ProgramGorevi = { ...secim.gorev, id: 'y' + Date.now().toString(36), gun, ders, konu: konu.ad, neden: 'Koçun ekledi', elle: true };
    const hata = siraHatasi(cikan.taslak.gorevler, yeni);
    if (hata) return setUyari(hata);
    uygula(
      { ...cikan.taslak, gorevler: [...cikan.taslak.gorevler, yeni], kararVerildi: t.kararVerildi || yerine === b.bekleyen?.gorev.id },
      `${yerine ? 'Değiştirildi' : 'Eklendi'}: ${konu.ad}, ${gunAdi(gun)}${cikan.testiDe ? '. Eski konunun testi de çıktı' : ''}`,
    );
  }

  return (
    <Cerceve ust={gunBasligi(b, gun)} baslik={yerine ? 'Yerine ne gelsin?' : 'Görev ekle'} kapat={kapat} gonder={kaydet} bildirim={bildirim}>
      {b.tatiller.includes(gun) && <p>Bu gün resmî tatil. Yine de ekleyebilirsin.</p>}
      <Grup
        ad="Ders"
        secenekler={Object.keys(b.konular).map((d) => ({ deger: d, ad: d }))}
        secili={ders}
        sec={(d) => {
          setDers(d);
          setKonu(b.konular[d].length === 1 ? b.konular[d][0].ad : '');
          setIs('test');
          setUyari('');
        }}
      />
      {ders && <Grup ad="Konu" secenekler={konular.map((k) => ({ deger: k.ad, ad: k.ad }))} secili={konuAdi} sec={(k) => { setKonu(k); setIs('test'); setUyari(''); }} />}
      {konu && <Grup ad="Görev" tam secenekler={secenekler} secili={is} sec={(d) => { setIs(d); setUyari(''); }} />}
      <Uyari>{uyari}</Uyari>
      <Dugme type="submit">{kaydetYazisi(b)}</Dugme>
      <Alt kapat={kapat} />
    </Cerceve>
  );
}

function Gorev({ b, t, x, uygula, ac, kapat, bildirim }: Ortak & { x: ProgramGorevi }) {
  const [gun, setGun] = useState(x.gun);
  const [soru, setSoru] = useState(x.soru);
  const [uyari, setUyari] = useState('');
  const baslik = `${x.ders}: ${x.konu}`;
  if (kilitli(b, x))
    return (
      <Cerceve ust={gunBasligi(b, x.gun)} baslik={baslik} kapat={kapat} bildirim={bildirim}>
        <p>{b.baslayan.includes(x.id) ? 'Bu göreve başlandı. Artık değişmez, sonucu kaybolmaz.' : 'Bu gün geçti. Görev artık değişmez.'}</p>
        <Alt kapat={kapat} />
      </Cerceve>
    );
  const tam = x.tamSoru ?? x.soru;

  function kaydet() {
    if (gun === x.gun && soru === x.soru) return kapat();
    const yeni = { ...x, gun, soru, tamSoru: tam, elle: true };
    const hata = siraHatasi(t.gorevler, yeni);
    if (hata) return setUyari(hata);
    uygula({ ...t, gorevler: t.gorevler.map((g) => (g.id === x.id ? yeni : g)) }, x.konu + (gun !== x.gun ? ` ${gune(gun)} alındı` : `: ${soru} soru oldu`));
  }
  function sil() {
    const s = gorevSil(t, x.id);
    if (b.gonderim && !s.taslak.gorevler.length) return setUyari('Bu, programdaki son görev. Silmek yerine başka görev seç.');
    uygula(s.taslak, `Silindi: ${x.konu}${s.testiDe ? ' ve testi' : ''}`);
  }

  return (
    <Cerceve ust={[kaynakYazisi(b, x), soruYazisi(x)].filter(Boolean).join(', ')} baslik={baslik} kapat={kapat} gonder={kaydet} bildirim={bildirim}>
      <p>{nedenYazisi(t, { ...x, gun })}. Yaklaşık {dakika(b, { ...x, soru })} dk.</p>
      <Grup ad="Gün" secenekler={gunler(b, t, x.id)} secili={gun} sec={(g) => { setGun(g); setUyari(''); }} />
      {tam && <Grup ad="Soru sayısı" secenekler={[...new Set([tam, Math.round((tam * 2) / 3), Math.round(tam / 3)])].map((n) => ({ deger: n, ad: `${n} soru` }))} secili={soru} sec={setSoru} />}
      <Uyari>{uyari}</Uyari>
      <Dugme type="submit">{kaydetYazisi(b)}</Dugme>
      <Dugme bos onClick={() => ac({ tur: 'ekle', gun: x.gun, yerine: x.id })}>Başka görev seç</Dugme>
      <Alt kapat={kapat} sil={sil} />
    </Cerceve>
  );
}

function Karar({ b, t, uygula, ac, kapat, bildirim }: Ortak) {
  const [gun, setGun] = useState<number>();
  const [uyari, setUyari] = useState('');
  const { gorev, baslik, bilgi } = b.bekleyen!;
  const karar = { ...t, kararVerildi: true };
  const bos = gun ?? ilkBosGun(b, t);
  return (
    <Cerceve
      ust="Karar bekleyen iş"
      baslik={baslik}
      kapat={kapat}
      gonder={() => (gun === undefined ? setUyari('Önce günü seç.') : uygula({ ...karar, gorevler: [...t.gorevler, { ...gorev, gun }] }, `${gorev.konu} ${gune(gun)} kondu`))}
      bildirim={bildirim}
    >
      <p>{bilgi}</p>
      <Grup ad="Bir güne koy" secenekler={gunler(b, t)} secili={gun} sec={(g) => { setGun(g); setUyari(''); }} />
      <Uyari>{uyari}</Uyari>
      <Dugme type="submit">Kaydet</Dugme>
      <Dugme bos onClick={() => (bos === undefined ? setUyari('Boş gün yok. Önce bir görev sil.') : ac({ tur: 'ekle', gun: bos, yerine: gorev.id }))}>Başka görev seç</Dugme>
      <Alt kapat={kapat} sil={() => uygula(karar, 'Silindi. Özette yapılmayan sayılır')} />
    </Cerceve>
  );
}

function FarkliHafta({ b, t, uygula, kapat, bildirim }: Ortak) {
  const [gun, setGun] = useState<number>();
  const [ne, setNe] = useState<Farkli>();
  const [uyari, setUyari] = useState('');

  const secenekler: Secenek<Farkli>[] = [];
  if (gun !== undefined) {
    secenekler.push({ deger: 'yogun', ad: 'Yoğun gün', alt: 'En çok 1 görev' }, { deger: 'yok', ad: 'Çalışamayacak', alt: 'O güne görev konmaz' });
    if (dersVar(b, t, gun)) secenekler.push({ deger: 'derssiz', ad: 'Dershane yok', alt: `Sınır ${sinir(b, farkliUygula(b, t, gun, 'derssiz'), gun)} göreve çıkar` });
    secenekler.push({ deger: 'dinlenme', ad: 'Dinlenme günü olsun', alt: `${GUNLER[t.dinlenme]} yerine` });
    if (t.ozel[gun] || t.derssiz.includes(gun)) secenekler.push({ deger: 'normal', ad: 'Eski hâline dönsün' });
  }

  function kaydet() {
    if (gun === undefined || !ne) return setUyari(gun === undefined ? 'Önce günü seç.' : 'O günün nasıl olduğunu seç.');
    const yeni = farkliUygula(b, t, gun, ne);
    const asan = asanGun(b, yeni);
    // Gönderilmiş program sınırı aşan hâle gelemez.
    if (b.gonderim && asan !== undefined)
      return setUyari(`${GUNLER[asan]} günü elle koyduğun görev var: ${gundekiler(yeni, asan).filter((x) => !kilitli(b, x)).map((x) => x.konu).join(', ')}. Önce taşı ya da sil.`);
    const fark = yeni.gorevler.length - t.gorevler.length;
    uygula(yeni, `${GUNLER[gun]} güncellendi, ${fark ? `hafta ${Math.abs(fark)} görev ${fark < 0 ? 'azaldı' : 'arttı'}` : 'görevler yeniden dağıldı'}`);
  }

  return (
    <Cerceve ust={haftaYazisi(b.hafta)} baslik="Bu hafta farklı olan ne?" kapat={kapat} gonder={kaydet} bildirim={bildirim}>
      <Grup
        ad="Hangi gün?"
        secenekler={GUNLER.map((ad, g) => {
          const alt = g < b.ilkGun ? 'Geçti' : b.tatiller.includes(g) ? 'Tatil' : g === t.dinlenme ? 'Dinlenme' : '';
          return { deger: g, ad, alt, kapali: !!alt };
        })}
        secili={gun}
        sec={(g) => { setGun(g); setNe(undefined); setUyari(''); }}
      />
      {gun !== undefined && <Grup ad="O gün nasıl?" tam secenekler={secenekler} secili={ne} sec={(d) => { setNe(d); setUyari(''); }} />}
      <Uyari>{uyari}</Uyari>
      <Dugme type="submit">Uygula</Dugme>
      <Alt kapat={kapat} />
    </Cerceve>
  );
}

function Gerekce({ b, t, uygula, kapat, bildirim }: Ortak) {
  const otomatik = otomatikGerekce(b, t);
  const [yazi, setYazi] = useState(t.gerekce || otomatik);
  const kaydet = () => {
    const y = yazi.trim();
    uygula({ ...t, gerekce: y === otomatik ? '' : y, gerekceEski: false }, 'Açıklama kaydedildi');
  };
  return (
    <Cerceve ust={b.ogrenci.ad} baslik="Bu hafta neden böyle?" kapat={kapat} gonder={kaydet} bildirim={bildirim}>
      <p>Bir iki kısa cümle yeter. Sağlık ya da aile bilgisi yazma.</p>
      <label className="yazi">
        Öğrenci ve velisi görecek
        <textarea rows={4} maxLength={400} value={yazi} onChange={(e) => setYazi(e.target.value)} />
      </label>
      <Dugme type="submit">{kaydetYazisi(b)}</Dugme>
      <Alt kapat={kapat} />
    </Cerceve>
  );
}
