import { useEffect, useRef, useState, type ReactNode } from 'react';
import { dersNeti, netYaz, toplamNet } from '../ortak/net';
import { OgrenciMenusu } from '../ortak/OgrenciMenusu';
import { oturumDeposu, type Oturum } from '../ortak/oturum';
import { Bag, Dugme, useBildirim, useIslem } from '../ortak/parcalar';
import { Pencere } from '../ortak/Pencere';
import { gunFarki, kisaTarih, uzunTarih } from '../ortak/tarih';
import { git, yerineGit } from '../ortak/yol';
import { servis, type Alan, type DenemelerBilgisi, type Sinav, type SinavIsi, type SinavTuru } from '../servis';
import { VeliSinavi } from '../veli/Denemeler';
import { egilimYazisi } from '../veli/mantik';
import { Hangisi, KarneYukle, Okuma, Sayilar } from './Giris';
import { Konular, Oneri } from './Konular';
import { acilisYazisi, duzeltmeBasligi, egilimCumlesi, iyiHaber, kacanVar, kacanYazisi, kapsamDersleri, konuDersi, sirali, tarihVeKapsam, velininGorecegi, veliyeAcik, veliyeGiden } from './mantik';
import { useSinavlar, type Sinavlar } from './useSinavlar';

export type Acik = { tur: 'yanlislik' | 'sayi' | 'paylas' | 'sil'; x: Sinav } | { tur: 'yarimSil' };
export interface P {
  v: DenemelerBilgisi;
  b: Sinavlar;
  bildir: (m: string) => void;
}

export const Bas = ({ geri, geriYazi = 'Denemelerim', baslik, alt }: { geri?: () => void; geriYazi?: string; baslik: string; alt?: string }) => (
  <header>
    {geri && <Bag className="kucuk duz" onClick={geri}><span aria-hidden="true">‹ </span>{geriYazi}</Bag>}
    <h1>{baslik}</h1>
    {alt && <p className="soluk">{alt}</p>}
  </header>
);

export const listeye = () => yerineGit('denemelerim');

/** Adım ekranlarında menü yerine düğmeler durur. */
export const Govde = ({ alt, children, sira }: { alt?: ReactNode; children: ReactNode; /** Değişince en üste kayar. */ sira?: string }) => {
  const ana = useRef<HTMLElement>(null);
  useEffect(() => void ana.current?.scrollTo(0, 0), [sira]);
  return <><main ref={ana}>{children}</main>{alt && <footer className="dip">{alt}</footer>}</>;
};

interface SayfaProps { oturum: Oturum; sayfa?: string; alt?: string }

/** Öğrencinin denemeleri. sayfa: adım ya da denemenin kimliği. YKS'de son açılan sınav hatırlanır. */
export function Denemelerim(p: SayfaProps) {
  const depo = oturumDeposu(p.oturum);
  const [tur, setTur] = useState<SinavTuru>(() => depo.oku('sinav-turu') ?? 'TYT');
  const sec = (t: SinavTuru) => {
    depo.yaz('sinav-turu', t);
    setTur(t);
  };
  return <Sinavlari key={tur} {...p} tur={tur} sec={sec} />;
}

const ALANLAR: Record<Alan, string> = { sayisal: 'Sayısal', esit_agirlik: 'Eşit ağırlık', sozel: 'Sözel' };

/** Dersler alana göre geldiği için AYT'ye girmeden bir kez sorulur. */
function AlanSec({ b, oturum }: Pick<P, 'b'> & { oturum: Oturum }) {
  const is = useIslem();
  return (
    <section className="kutu bolum">
      <h2>AYT’de alanın hangisi?</h2>
      <p>Derslerini buna göre getireceğiz. İlk AYT denemeni girene kadar değiştirebilirsin.</p>
      {(is.uyari || b.cevrimdisi) && <p role="alert" className="uyari">{b.cevrimdisi ? 'Bunun için internet gerekiyor.' : is.uyari?.metin}</p>}
      {(Object.keys(ALANLAR) as Alan[]).map((a) => <Dugme key={a} bos kapali={is.mesgul || b.cevrimdisi} onClick={() => void is.calistir(() => servis.alanSec(oturum, a), b.al)}>{ALANLAR[a]}</Dugme>)}
      <p className="soluk">Dil öğrencisiysen şimdilik yalnız TYT denemelerini girebilirsin.</p>
    </section>
  );
}

function Sinavlari({ oturum, sayfa, alt, tur, sec }: SayfaProps & { tur: SinavTuru; sec: (t: SinavTuru) => void }) {
  const b = useSinavlar(oturum, tur);
  const [alanDegis, setAlanDegis] = useState(false);
  const [bildirim, bildir] = useBildirim();
  const [acik, setAcik] = useState<Acik | null>(null);
  const { veri: v, cevrimdisi, taslak, taslakYaz } = b;
  const x = v?.sinavlar.find((y) => y.id === sayfa && !y.silindi);
  useEffect(() => setAcik(null), [sayfa, alt]);
  // Yarıda bırakılan düzeltme saklanmaz, eski yarım giriş geri gelir.
  const sonSayfa = useRef<string | null | undefined>(null);
  useEffect(() => {
    // Düzelt'e basınca taslak sayfadan önce değişir, o an silinmez.
    const gecti = sonSayfa.current !== sayfa;
    sonSayfa.current = sayfa;
    if (gecti && taslak?.duzelt && sayfa !== 'giris' && sayfa !== 'sayilar') taslakYaz(taslak.saklanan ?? null);
  }, [sayfa, taslak, taslakYaz]);

  const alanYok = v?.tur === 'AYT' && !v.alan;
  const p = v && !alanYok && { v, b, bildir };
  const adim = (() => {
    if (!p) return null;
    if (sayfa === 'ekle') return <KarneYukle {...p} oturum={oturum} />;
    if (sayfa === 'oku') return <Okuma {...p} />;
    if (sayfa === 'giris' && taslak) return <Hangisi {...p} t={taslak} />;
    if (sayfa === 'sayilar' && taslak) return <Sayilar {...p} t={taslak} />;
    if (x && alt === 'konular' && !x.itiraz) return <Konular key={x.id} {...p} x={x} />;
    if (x && alt === 'oneri' && !x.itiraz) return <Oneri key={x.id} {...p} x={x} oturum={oturum} />;
    if (x && alt === 'veli') return <VeliNeGoruyor {...p} x={x} ac={setAcik} />;
    return null;
  })();

  return (
    <div className={`sayfa bugun denemelerim ${adim ? 'adimli' : 'menulu'}`}>
      {adim ?? (
        <Govde sira={sayfa}>
          {cevrimdisi && v && <p className="uyari">İnternet yok. Yazdıkların telefonunda duruyor, bağlanınca göndeririz.</p>}
          {p && x ? <Ayrinti {...p} x={x} ac={setAcik} /> : <Bas baslik="Denemelerim" />}
          {v?.tur && !x && (
            <div role="group" aria-label="Sınavı seç" className="cocuklar">
              {(['TYT', 'AYT'] as const).map((t) => <button type="button" key={t} aria-pressed={t === tur} onClick={() => sec(t)}>{t}</button>)}
            </div>
          )}
          {v?.otekiKarne && !x && (
            <section className="kutu yarim">
              <strong>{tur === 'TYT' ? 'AYT' : 'TYT'} karnen bakmanı bekliyor.</strong>
              <Dugme onClick={() => sec(tur === 'TYT' ? 'AYT' : 'TYT')}>Aç</Dugme>
            </section>
          )}
          {(alanYok || (alanDegis && v?.tur === 'AYT' && !v.sinavlar.length)) && <AlanSec b={{ ...b, al: (y) => { b.al(y); setAlanDegis(false); } }} oturum={oturum} />}
          {!v && !b.hata && (
            <>
              <p role="status" className="satir"><strong>Denemelerin geliyor…</strong></p>
              <div aria-hidden="true" className="iskelet" />
              <div aria-hidden="true" className="iskelet" />
              <div aria-hidden="true" className="iskelet" />
            </>
          )}
          {b.hata && (
            <section className="bilgi">
              <h2>Denemelerini getiremedik.</h2>
              <p>{cevrimdisi ? 'İnternet yok. Bağlanınca açılır.' : 'Kayıtların duruyor.'}</p>
              <Dugme onClick={b.yenile}>Yeniden dene</Dugme>
            </section>
          )}
          {p && !x && !alanDegis && <Liste {...p} ac={setAcik} />}
          {p && !x && v?.tur === 'AYT' && !v.sinavlar.length && !alanDegis && <p className="soluk">Alanın {ALANLAR[v.alan!].toLocaleLowerCase('tr')}. <Bag className="kucuk" onClick={() => setAlanDegis(true)}>Değiştir</Bag></p>}
        </Govde>
      )}
      {!adim && <OgrenciMenusu bolum="Denemelerim" />}
      {p && acik && <DenemePenceresi {...p} oturum={oturum} acik={acik} ac={setAcik} />}
      {bildirim}
    </div>
  );
}

/** İnternet isteyen işler: sonucu sunucudan gelmeden olmuş görünmez. */
function useCevrimici({ b, bildir }: Pick<P, 'b' | 'bildir'>, oturum: Oturum) {
  const islem = useIslem();
  const calistir = (is: SinavIsi, sonra: () => void) => {
    if (b.cevrimdisi) return bildir('Bunun için internet gerekiyor. Bağlanınca yeniden dene.');
    void islem.calistir(async () => {
      if (b.bekleyen) await b.yenile();
      return servis.denemeYaz(oturum, is, b.tur);
    }, (v) => {
      b.al(v);
      sonra();
    });
  };
  return { ...islem, calistir };
}

const simdi = () => new Date().toISOString();

function Liste({ v, b, bildir, ac }: P & { ac: (a: Acik) => void }) {
  const [tumu, setTumu] = useState(false);
  const l = sirali(v.sinavlar);
  const son = l.at(-1);
  const onceki = l.slice(0, -1).reverse();
  const { taslak: t, taslakYaz } = b;
  const okuma = v.okuma?.durum;
  const silinenler = v.sinavlar.filter((x) => x.silindi && gunFarki(x.silindi, v.tarih) <= 30);
  const geriAl = (x: Sinav) => {
    if (b.cevrimdisi) return bildir('Bunun için internet gerekiyor. Bağlanınca yeniden dene.');
    b.yaz({ tur: 'geriAl', id: x.id, an: simdi() });
    bildir('Geri alındı.');
  };
  const ekle = <Dugme onClick={() => git('denemelerim/ekle')}>Deneme ekle</Dugme>;
  const bos = !l.length && !t && !okuma && !silinenler.length;

  if (bos)
    return <section className="bilgi"><h2>Henüz deneme yok.</h2><p>{v.karneKapali ? 'Yanlış ve boş sayılarını yaz, konularını çıkaralım.' : 'Karneni yükle, sonucunu ve konularını çıkaralım.'}</p>{ekle}</section>;
  return (
    <>
      {okuma === 'okunuyor' && <section role="status" className="kutu"><strong>Karnen okunuyor…</strong><span>Hazır olunca burada görünecek.</span></section>}
      {okuma && okuma !== 'okunuyor' && (
        <section className="kutu yarim">
          <strong>{okuma === 'okundu' ? 'Karnen okundu.' : 'Karneni okuyamadık.'}</strong>
          <span>{okuma === 'okundu' ? 'Sayılara bir kez bak, sonra kaydet.' : 'Hiçbir şey kaydetmedik.'}</span>
          <Dugme onClick={() => git('denemelerim/oku')}>{okuma === 'okundu' ? 'Kontrol et' : 'Bak'}</Dugme>
        </section>
      )}
      {t && !t.karne && !t.duzelt && (
        <section className="kutu yarim">
          <strong>Yarım kalan bir denemen var.</strong>
          <span>{t.ad}. Yazdıkların telefonunda duruyor.</span>
          <Dugme onClick={() => git(Object.keys(t.g).length ? 'denemelerim/sayilar' : 'denemelerim/giris')}>Kaldığın yerden devam et</Dugme>
          <Bag className="kucuk" onClick={() => ac({ tur: 'yarimSil' })}>Bu girişi sil</Bag>
        </section>
      )}
      {!okuma && !(t && !t.karne) && <Dugme onClick={() => { taslakYaz(null); git('denemelerim/ekle'); }}>Deneme ekle</Dugme>}

      {son && <SonDeneme v={v} b={b} bildir={bildir} x={son} haber={iyiHaber(v, l)} ac={ac} />}
      {son && <p className="egilim">{egilimCumlesi(v)}</p>}

      {onceki.length > 0 && (
        <section className="liste">
          <h2>Önceki denemeler</h2>
          <div className="kisiler">
            {onceki.slice(0, tumu ? undefined : 3).map((x) => (
              <button type="button" key={x.id} onClick={() => git('denemelerim/' + x.id)}>
                <span><strong>{x.ad}</strong><small>{tarihVeKapsam(v, x)}{x.itiraz ? ' · Koçun bakıyor' : x.secili ? '' : ' · Konular seçilmedi'}</small></span>
                <span><b>{netYaz(toplamNet(v, x.dersler))}</b> <span className="soluk">net</span></span>
              </button>
            ))}
          </div>
          {onceki.length > 3 && !tumu && <Bag className="kucuk" onClick={() => setTumu(true)}>Tümünü göster</Bag>}
        </section>
      )}
      {silinenler.map((x) => <p className="soluk" key={x.id}>Silinen: {x.ad}, {kisaTarih(x.tarih)}. 30 gün içinde geri alabilirsin. <Bag className="kucuk" onClick={() => geriAl(x)}>Geri al</Bag></p>)}
    </>
  );
}

const netCumlesi = (v: DenemelerBilgisi, x: Sinav) => {
  const net = netYaz(toplamNet(v, x.dersler));
  if (x.itiraz) return `Karnedeki net ${net}. ${x.itiraz.neden === 'benimDegil' ? 'Senin netin sayılmıyor.' : 'Koçun bakınca kesinleşir.'}`;
  return `Netin ${net}. Tek deneme seni anlatmaz.`;
};

export function veliCumlesi(v: DenemelerBilgisi, x: Sinav) {
  const acik = veliyeAcik(v, x, Date.now());
  if (x.itiraz) return `Koçuna ilettik${x.itiraz.ders ? `: ${x.itiraz.ders}` : ''}. ${acik ? 'Velin bu karneyi görmüştü, şimdi “Karne kontrol ediliyor” yazıyor.' : 'O bakana kadar velin görmez.'}`;
  return acik ? 'Velin bunu görüyor.' : `Velin ${acilisYazisi(v, x, Date.now())} görecek. Düzeltirsen bu saat değişmez.`;
}

const konuYolu = (x: Sinav) => `denemelerim/${x.id}/${x.kazanimlar ? 'oneri' : 'konular'}`;

function ItirazGeri({ b, x, bildir }: Pick<P, 'b' | 'bildir'> & { x: Sinav }) {
  return <Bag className="kucuk" onClick={() => { b.yaz({ tur: 'itirazGeri', id: x.id, an: simdi() }); bildir('İtirazını geri aldın.'); }}>İtirazı geri al</Bag>;
}

function SonDeneme({ v, b, bildir, x, haber, ac }: P & { x: Sinav; haber: string; ac: (a: Acik) => void }) {
  const secili = !x.itiraz && x.secili?.length ? x.secili : null;
  return (
    <section className="kutu bolum son-deneme">
      <div><h2>{x.ad}</h2><p className="soluk">{uzunTarih(x.tarih)} · {tarihVeKapsam(v, x).split(' · ')[1]}</p></div>
      {secili && (
        <div>
          <h3>{secili.length === 3 ? 'Sıradaki 3 konun' : 'Sıradaki konuların'}</h3>
          <ul>{secili.map((k) => <li key={k}><strong>{k}</strong> <span>{konuDersi(v, k)}</span></li>)}</ul>
        </div>
      )}
      {x.gelen && !x.itiraz && (
        <div className="geldi">
          <p><strong>Karnen geldi.</strong> Koçun yükledi. Önerilen 3 konuna bak.</p>
          <Dugme onClick={() => git(konuYolu(x))}>Karneme bak</Dugme>
          <Bag className="kucuk" onClick={() => ac({ tur: 'yanlislik', x })}>Bir yanlışlık var</Bag>
        </div>
      )}
      {!x.secili && !x.gelen && !x.itiraz && (
        <div className="geldi">
          <p><strong>Konuların seçilmeyi bekliyor.</strong></p>
          <Dugme onClick={() => git(konuYolu(x))}>Konuları seç</Dugme>
        </div>
      )}
      <p>{netCumlesi(v, x)}</p>
      {haber && <p>{haber}</p>}
      <p className="soluk">{veliCumlesi(v, x)}</p>
      <div className="dip-baglar">
        <Bag className="kucuk" onClick={() => git('denemelerim/' + x.id)}>Ayrıntı</Bag>
        {!veliyeAcik(v, x, Date.now()) && <Bag className="kucuk" onClick={() => git(`denemelerim/${x.id}/veli`)}>Velim ne görüyor?</Bag>}
        {x.itiraz && <ItirazGeri b={b} x={x} bildir={bildir} />}
      </div>
    </section>
  );
}

function Ayrinti({ v, b, bildir, x, ac }: P & { x: Sinav; ac: (a: Acik) => void }) {
  const [iz, setIz] = useState(false);
  const son = sirali(v.sinavlar).at(-1) === x;
  const obur = x.kazanimlar ? [] : x.isaret.filter((k) => !x.secili?.includes(k));
  const toplamKacan = Object.values(x.dersler).reduce((t, [y, bos]) => t + y + bos, 0);
  const yazmayan = toplamKacan - (x.kazanimlar ?? []).reduce((t, k) => t + k.yanlis + k.bos, 0);
  const tek = Object.keys(x.dersler)[0];
  const duzelt = () => {
    const g = Object.fromEntries(kapsamDersleri(v, x.kapsam, tek).map((ad) => [ad, x.dersler[ad] ? (x.dersler[ad].map(String) as [string, string]) : ('yok' as const)]));
    b.taslakYaz({ id: x.id, duzelt: true, yayin: x.yayin, ad: x.ad, adElle: true, tarih: x.tarih, kapsam: x.kapsam, tek, g, saklanan: b.taslak ?? undefined });
    git('denemelerim/giris');
  };
  return (
    <>
      <Bas geri={listeye} baslik={x.ad} alt={`${uzunTarih(x.tarih)} · ${tarihVeKapsam(v, x).split(' · ')[1]} · ${x.yayin}`} />
      <section className="kutu bolum">
        <h2>{x.secili?.length === 3 && !x.itiraz ? 'Sıradaki 3 konun' : 'Sıradaki konuların'}</h2>
        {!x.itiraz && !!x.secili?.length && <p>{x.secili.join(' · ')}</p>}
        {(x.itiraz || !x.secili?.length) && <p className="soluk">{x.itiraz ? 'Koçun karneye bakana kadar konu eklenmez.' : x.secili ? (kacanVar(x.dersler) ? 'Bu denemeden konu seçilmedi.' : 'Yanlışın ve boşun yok.') : 'Konular henüz seçilmedi.'}</p>}
        {obur.length > 0 && <p className="soluk">Öbür işaretlediklerin: {obur.join(' · ')}</p>}
        {!x.itiraz && (son || !x.secili) && kacanVar(x.dersler) && <Bag className="kucuk" onClick={() => git(konuYolu(x))}>{x.secili ? 'Konuları değiştir' : 'Konuları seç'}</Bag>}
      </section>
      <section className="kutu bolum">
        <h2>{netCumlesi(v, x)}</h2>
        <table className="yanitlar">
          <thead><tr>{['Ders', 'Yanlış', 'Boş', 'Net'].map((h) => <th scope="col" key={h}>{h}</th>)}</tr></thead>
          <tbody>
            {kapsamDersleri(v, x.kapsam, tek).map((ad) => {
              const n = x.dersler[ad];
              return <tr key={ad}><th scope="row">{ad}</th>{n ? <><td>{n[0]}</td><td>{n[1]}</td><td>{netYaz(dersNeti(v, ad, n))}</td></> : <td colSpan={3}>Çözülmedi</td>}</tr>;
            })}
          </tbody>
        </table>
        {!!x.izler?.length && <Bag className="kucuk" aria-expanded={iz} onClick={() => setIz(!iz)}>{duzeltmeBasligi(x.izler.at(-1)!.tarih)}</Bag>}
        {iz && x.izler?.map((i) => <p className="soluk" key={i.tarih + i.metin}>{i.metin}</p>)}
      </section>
      {x.kazanimlar && x.kazanimlar.length > 0 && (
        <section className="kutu kazanimlar">
          <h2>Karnendeki kazanımlar</h2>
          {x.kazanimlar.map((k) => (
            <div className="iki-uc" key={k.ders + k.cumle}>
              <span><strong>{k.konu ?? 'Konusu belli değil'}</strong><small>{k.cumle}{!k.konu ? ' · Koçun bakacak' : v.biten.includes(k.konu) ? '' : ' · Henüz bitirmedin, eksik sayılmaz'}</small></span>
              <span>{kacanYazisi([k.yanlis, k.bos])}</span>
            </div>
          ))}
          {yazmayan > 0 && <p className="soluk">Kaçan {yazmayan} sorunun kazanımı karnende yazmıyor.</p>}
        </section>
      )}
      <section className="kutu bolum">
        <p>{veliCumlesi(v, x)}</p>
        <div className="dip-baglar">
          <Bag className="kucuk" onClick={() => git(`denemelerim/${x.id}/veli`)}>Velim ne görüyor?</Bag>
          {x.koctan && !x.itiraz && <Bag className="kucuk" onClick={() => ac({ tur: 'yanlislik', x })}>Bir yanlışlık var</Bag>}
          {x.itiraz && <ItirazGeri b={b} x={x} bildir={bildir} />}
        </div>
      </section>
      {!x.itiraz && <div className="yan-yana"><Dugme bos onClick={duzelt}>Düzelt</Dugme><Dugme bos onClick={() => ac({ tur: 'sil', x })}>Sil</Dugme></div>}
    </>
  );
}

function VeliNeGoruyor({ v, x, ac }: P & { x: Sinav; ac: (a: Acik) => void }) {
  const an = Date.now();
  const acik = veliyeAcik(v, x, an);
  const kendiliginden = `${acilisYazisi(v, x, an)[0].toLocaleUpperCase('tr')}${acilisYazisi(v, x, an).slice(1)} kendiliğinden açılır.`;
  const gordugu = velininGorecegi(v, x, an);
  const benim = gordugu.find((y) => y.id === x.id)!;
  const paylasilir = !acik && !x.itiraz && !x.gelen;
  return (
    <Govde alt={paylasilir && <Dugme onClick={() => ac({ tur: 'paylas', x })}>Şimdi paylaş</Dugme>}>
      <Bas geri={() => history.back()} geriYazi="Geri" baslik="Velim ne görüyor?" alt={x.ad} />
      <p>
        {x.itiraz
          ? acik ? 'Velin bu denemede şimdilik yalnız “Karne kontrol ediliyor” yazısını görüyor.' : 'Velin bu denemeyi şimdilik görmüyor. Koçun bakınca kalan süre işlemeye devam eder.'
          : acik ? 'Velin bu denemeyi böyle görüyor.' : `Velin bu denemeyi böyle görecek. ${kendiliginden}${x.gelen ? ' Hemen paylaşmak için önce karnene bak.' : ''}`}
      </p>
      {(!x.itiraz || acik) && (
        <div className="veli">
          <section>
            <h2>{egilimYazisi({ ...v, sinavlar: gordugu }).metin}</h2>
            <VeliSinavi b={v} x={benim} bastan />
          </section>
          {!x.itiraz && <section><h2>Sırada çalışılacak konular</h2><p>{x.secili?.length ? x.secili.join(', ') : 'Konular henüz seçilmedi.'}</p></section>}
        </div>
      )}
      <p className="soluk">İşaretlediğin konular ve denemenin adı velinde görünmez.</p>
    </Govde>
  );
}

function DenemePenceresi({ v, b, bildir, oturum, acik, ac }: P & { oturum: Oturum; acik: Acik; ac: (a: Acik | null) => void }) {
  const is = useCevrimici({ b, bildir }, oturum);
  const kapat = () => ac(null);
  const uyari = is.uyari && <p role="alert" className="uyari">{is.uyari.metin}</p>;

  if (acik.tur === 'yarimSil')
    return (
      <Pencere baslik="Yazdıkların silinsin mi?" kapat={kapat}>
        <Dugme onClick={() => { b.taslakYaz(null); kapat(); }}>Sil</Dugme>
        <Dugme bos onClick={kapat}>Vazgeç</Dugme>
      </Pencere>
    );

  const { x } = acik;
  const itiraz = (neden: 'benimDegil' | 'sayi', ders?: string) => () => {
    b.yaz({ tur: 'itiraz', id: x.id, an: simdi(), neden, ders });
    kapat();
    bildir('Koçuna ilettik.');
  };
  if (acik.tur === 'yanlislik' || acik.tur === 'sayi')
    return (
      <Pencere baslik={acik.tur === 'sayi' ? 'Hangi derste?' : 'Ne yanlış?'} kapat={kapat}>
        <p>Koçun bakana kadar netin sayılmaz, konu eklenmez.</p>
        {acik.tur === 'yanlislik' ? (
          <>
            <Dugme bos onClick={itiraz('benimDegil')}>Bu karne benim değil</Dugme>
            <Dugme bos onClick={() => ac({ tur: 'sayi', x })}>Bir sayı yanlış</Dugme>
          </>
        ) : (
          <>
            {v.dersler.map((d) => <Dugme className="secenek" key={d.ad} onClick={itiraz('sayi', d.ad)}>{d.ad}</Dugme>)}
            <Dugme className="secenek" onClick={itiraz('sayi')}>Emin değilim</Dugme>
          </>
        )}
        <Bag onClick={kapat}>Vazgeç</Bag>
      </Pencere>
    );

  const gorulen = veliyeAcik(v, x, Date.now());
  if (acik.tur === 'sil')
    return (
      <Pencere baslik="Bu denemeyi silelim mi?" kapat={kapat}>
        <p>{gorulen && 'Velin bu denemeyi gördü. Silersen onda “silindi” yazar. '}30 gün içinde geri alabilirsin. Koçun da görür.</p>
        {uyari}
        <Dugme kapali={is.mesgul} onClick={() => is.calistir({ tur: 'sil', id: x.id, an: simdi() }, () => { kapat(); listeye(); bildir('Silindi.'); })}>{is.mesgul ? 'Siliniyor…' : 'Sil'}</Dugme>
        <Dugme bos onClick={kapat}>Vazgeç</Dugme>
      </Pencere>
    );

  // Bekleyen başka deneme varsa velinin bugün okuyacağı cümle önizlemedekinden farklı olabilir.
  const hemen = egilimYazisi({ ...v, sinavlar: veliyeGiden(v, v.sinavlar.map((y) => (y === x ? { ...y, paylasildi: true } : y)), Date.now()) }).metin;
  const sonra = egilimYazisi({ ...v, sinavlar: velininGorecegi(v, x, Date.now()) }).metin;
  return (
    <Pencere baslik="Velin şimdi görecek." kapat={kapat}>
      <p>Bu geri alınamaz.{hemen !== sonra && ` Öbür denemen açılana kadar şunu okuyacak: ${hemen}`}</p>
      {uyari}
      <Dugme kapali={is.mesgul} onClick={() => is.calistir({ tur: 'paylas', id: x.id, an: simdi() }, () => { kapat(); yerineGit('denemelerim/' + x.id); bildir('Paylaşıldı. Velin artık görüyor.'); })}>{is.mesgul ? 'Paylaşılıyor…' : 'Paylaş'}</Dugme>
      <Dugme bos onClick={kapat}>Vazgeç</Dugme>
    </Pencere>
  );
}
