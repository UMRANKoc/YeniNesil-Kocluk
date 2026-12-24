import { useEffect, useRef, useState } from 'react';
import { OgrenciMenusu } from '../ortak/OgrenciMenusu';
import { oturumDeposu, type Oturum } from '../ortak/oturum';
import { Bag, Dugme, useBildirim } from '../ortak/parcalar';
import { git, yerineGit } from '../ortak/yol';
import type { AtlamaNedeni, KitapIsi, KitapKonusu, KitaplarBilgisi, KitapTesti, OgrenciKitabi } from '../servis';
import { acikVar, bekleyenler, bosSayisi, kartlar, kartTesti, siradaki, testSorusu } from './mantik';
import { OgrenciPenceresi, type OgrenciAcik } from './OgrenciPencereleri';
import { useKitaplar } from './useKitaplar';

const DIGER = {
  ana: 'Hepsini bitirmen gerekmez.',
  yedek: 'Yedek kitap. Çözersen yine kaydedilir.',
  ara: 'Koçunla bu kitaba ara verdiniz. Çözdüklerin duruyor.',
  bitti: 'Bu kitabı bitirdin. Testlerin burada duruyor.',
};
const NEDENLER: AtlamaNedeni[] = ['Konuyu görmedik', 'Takıldım', 'Sonra çözeceğim'];

/** Öğrencinin kitapları. sayfa: açık kitap. Yüzde ve bitiş baskısı yoktur, kartta sıradaki test yazar. */
export function Kitaplarim({ oturum, sayfa }: { oturum: Oturum; sayfa?: string }) {
  const { veri: v, hata, cevrimdisi, yaz, yenile } = useKitaplar(oturum);
  const [bildirim, bildir] = useBildirim();
  const [acik, setAcik] = useState<OgrenciAcik | null>(null);
  const ana = useRef<HTMLElement>(null);
  useEffect(() => void ana.current?.scrollTo(0, 0), [sayfa]);

  const kitap = v?.kitaplar.find((k) => k.id === sayfa);
  /** Kaydeder, geri alınabilir işte "Geri al" çıkar. */
  const kaydet = (is: KitapIsi, mesaj: string, geri?: KitapIsi) => {
    yaz(is);
    bildir(cevrimdisi ? 'Bu cihaza yazıldı. Bağlanınca gidecek.' : mesaj, geri && (() => yaz(geri)));
  };

  return (
    <div className="sayfa bugun menulu kitaplarim">
      <main ref={ana}>
        {cevrimdisi && v && <p className="uyari">İnternet yok. Yazdıkların bu cihazda duruyor, bağlanınca göndereceğiz.</p>}
        {!kitap && <h1>Kitaplarım</h1>}

        {!v && !hata && (
          <>
            <p role="status" className="satir"><strong>Kitaplar geliyor…</strong></p>
            <div aria-hidden="true" className="iskelet" />
            <div aria-hidden="true" className="iskelet" />
            <div aria-hidden="true" className="iskelet" />
          </>
        )}
        {hata && (
          <section className="bilgi">
            <h2>Şu{'\u00a0'}an açamadık.</h2>
            <p>{cevrimdisi ? 'İnternet yok. Bağlanınca açılır.' : 'Kayıtların duruyor.'}</p>
            <Dugme onClick={yenile}>Yeniden dene</Dugme>
          </section>
        )}
        {v && !kitap && !v.kitaplar.length && !v.onay.length && (
          <section className="bilgi">
            <h2>Henüz kitabın yok.</h2>
            <p>Sorun değil, elindeki kitabı ekleyebilirsin.</p>
            <Dugme onClick={() => setAcik({ tur: 'ekle' })}>Kitap ekle</Dugme>
          </section>
        )}
        {v && !kitap && (v.kitaplar.length > 0 || v.onay.length > 0) && <Liste oturum={oturum} v={v} ac={setAcik} />}
        {v && kitap && <KitapIci key={kitap.id} v={v} k={kitap} ac={setAcik} kaydet={kaydet} />}
      </main>
      <OgrenciMenusu bolum="Kitaplarım" />
      {v && acik && <OgrenciPenceresi v={v} acik={acik} ac={setAcik} kaydet={kaydet} bildir={bildir} />}
      {bildirim}
    </div>
  );
}

const kitapAc = (k: OgrenciKitabi) => () => git('kitaplarim/' + k.id);

function Liste({ oturum, v, ac }: { oturum: Oturum; v: KitaplarBilgisi; ac: (a: OgrenciAcik) => void }) {
  const depo = oturumDeposu(oturum);
  const [sonra, setSonra] = useState(() => depo.oku('kitap-sonra') === v.tarih);
  const bekleyen = bekleyenler(v.kitaplar);
  const digerleri = v.kitaplar.filter((k) => k.tur !== 'ana');
  const gir = () => ac({ tur: 'sonuc', yer: bekleyen[0], sirali: true });
  const yazi = `${bekleyen.length} testin sonucu bekliyor`;
  return (
    <>
      {bekleyen.length > 0 && !sonra && (
        <section className="oncelikli beklenen">
          <h2>{yazi}</h2>
          <p>Yazınca kitabına işlenecek.</p>
          <div className="yan-yana">
            <Dugme bos onClick={gir}>{bekleyen.length > 1 ? 'Sonuçları gir' : 'Sonucu gir'}</Dugme>
            <Dugme className="sessiz" onClick={() => { depo.yaz('kitap-sonra', v.tarih); setSonra(true); }}>Sonra</Dugme>
          </div>
        </section>
      )}
      {bekleyen.length > 0 && sonra && <button type="button" className="sonra" onClick={gir}><strong>{yazi}</strong><span className="one">Gir</span></button>}

      {kartlar(v).map(({ kitap: k, siradaki: s }) => (
        <button type="button" className="sonra kitap-karti" key={k.id} onClick={kitapAc(k)}>
          <span>
            <span>{k.ad}</span>
            <strong>{s ? `${s.konu.ad}, Test ${s.test.no}` : k.konular.some(acikVar) ? 'Boş duran testlerin var' : 'Planındaki testler bitti'}</strong>
            <span className="soluk">{!s ? 'Testlerin burada duruyor' : s.test.durum === 'yarim' ? yarimYazisi(s.test) : `${s.program ? 'Bugünün programında' : 'Sırada'} · ${testSorusu(s.konu, s.test)} soru`}</span>
          </span>
          <span className="one" aria-hidden="true">›</span>
        </button>
      ))}

      {v.onay.map((o) => (
        <section className="kutu sakin onay-kitabi" key={o.ad}>
          <strong>{o.ad}</strong>
          <p>{o.konusacak ? 'Koçun bu kitabı seninle konuşacak.' : 'Koçun onaylayacak. Bu arada çözdüğün testi yazabilirsin.'}</p>
          {o.testler.map((t) => (
            <button type="button" className="test-satiri" key={t.konu + t.no} onClick={() => ac({ tur: 'yaz', ad: o.ad, eski: t })}>
              <span>{t.konu}, Test {t.no} · {t.dogru} doğru, {t.yanlis} yanlış, {bosSayisi(t, { ...t, plan: false, durum: 'cozuldu' })} boş</span>
              <span className="one">Düzelt</span>
            </button>
          ))}
          {!o.konusacak && <Dugme bos onClick={() => ac({ tur: 'yaz', ad: o.ad })}>Test yaz</Dugme>}
        </section>
      ))}

      {digerleri.length > 0 && (
        <details className="yanitlari">
          <summary>Diğer kitaplarım ({digerleri.length})</summary>
          <div className="konu-listesi">
            {digerleri.map((k) => (
              <button type="button" className="test-satiri" key={k.id} onClick={kitapAc(k)}>
                <span><strong>{k.ad}</strong><small>{DIGER[k.tur]}</small></span>
                <span className="one" aria-hidden="true">›</span>
              </button>
            ))}
          </div>
        </details>
      )}
      <Dugme bos onClick={() => ac({ tur: 'ekle' })}>Kitap ekle</Dugme>
    </>
  );
}

const yarimYazisi = (t: KitapTesti) => (t.kalan ? `Yarım kaldı · kalan ${t.kalan} soru` : 'Yarım kaldı');

function testYazisi(k: OgrenciKitabi, c: KitapKonusu, t: KitapTesti, sirada: boolean) {
  switch (t.durum) {
    case 'cozuldu': return `${t.dogru} doğru, ${t.yanlis} yanlış, ${bosSayisi(c, t)} boş`;
    case 'bekliyor': return 'Çözüldü, sonucu bekliyor';
    case 'yarim': return yarimYazisi(t);
    case 'once': return t.beyan ? 'Çözüldü, sonucu yok' : 'Önceden çözüldü';
    case 'atlandi': return t.neden ?? 'Boş duruyor';
    case 'bos': return sirada ? 'Sırada' : !t.plan && k.tur === 'ana' ? 'İstersen çöz' : 'Boş';
  }
}

function KitapIci({ v, k, ac, kaydet }: { v: KitaplarBilgisi; k: OgrenciKitabi; ac: (a: OgrenciAcik) => void; kaydet: (is: KitapIsi, mesaj: string, geri?: KitapIsi) => void }) {
  const s = k.tur === 'ana' || k.tur === 'yedek' ? kartTesti(k, v.program) : undefined;
  const [acikKonu, setAcikKonu] = useState(() => (k.tur === 'ana' ? '' : k.konular[0]?.ad));
  const [sorulan, setSorulan] = useState(0);
  const sonucAc = (konu: string, no: number) => () => ac({ tur: 'sonuc', yer: { kitap: k.id, konu, no } });
  const konuYazisi = (c: KitapKonusu, x?: KitapTesti) =>
    c.gelmedi ? 'Sırası gelmedi' : k.tur === 'bitti' ? 'Bitti' : k.tur === 'ara' ? 'Ara verildi' : x ? (x.durum === 'yarim' ? `Test ${x.no} yarım` : `Sırada: Test ${x.no}`) : acikVar(c) ? 'Boş duran test var' : 'Planındaki testler bitti';
  return (
    <>
      <header>
        <Bag className="kucuk duz" onClick={() => yerineGit('kitaplarim')}><span aria-hidden="true">‹ </span>Kitaplarım</Bag>
        <h1>{k.ad}</h1>
        <p className="soluk">{DIGER[k.tur]}</p>
      </header>
      {s && (
        <section className="simdi">
          <div className="ust"><span>{s.test.durum === 'yarim' ? 'Yarım kaldı' : s.program ? 'Bugünün programında' : 'Sırada'}</span></div>
          <div>
            <p className="gorev">{s.konu.ad}, Test {s.test.no}</p>
            <p className="kaynak">{s.test.durum === 'yarim' && s.test.kalan ? `Kalan ${s.test.kalan} soru` : `${testSorusu(s.konu, s.test)} soru`}</p>
          </div>
          <Dugme bos onClick={sonucAc(s.konu.ad, s.test.no)}>Bu testi çözdüm</Dugme>
        </section>
      )}
      <div className="kutu konu-listesi kitap-konulari">
        {k.konular.map((c) => {
          const x = siradaki(c);
          const acik = acikKonu === c.ad;
          return (
            <section key={c.ad}>
              <h2>
                <button type="button" className="test-satiri" aria-expanded={acik} onClick={() => { setAcikKonu(acik ? '' : c.ad); setSorulan(0); }}>
                  <span><strong>{c.ad}</strong><small>{konuYazisi(c, x)}</small></span>
                  <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M6 9l6 6 6-6" /></svg>
                </button>
              </h2>
              {acik && (
                <div>
                  {c.testler.map((t) => {
                    const atlandi = t.durum === 'atlandi';
                    const sor = atlandi && sorulan === t.no;
                    const is = atlandi ? (sor ? 'Kapat' : 'Aç') : t.bakildi ? 'Bak' : t.durum === 'bekliyor' ? 'Sonucu gir' : t.durum === 'bos' || t.durum === 'yarim' ? 'Çözdüm' : 'Düzelt';
                    return (
                      <div key={t.no}>
                        <button type="button" className="test-satiri" aria-expanded={atlandi ? sor : undefined} onClick={atlandi ? () => setSorulan(sor ? 0 : t.no) : sonucAc(c.ad, t.no)}>
                          <span><strong>Test {t.no}</strong> · {testYazisi(k, c, t, x?.no === t.no && !c.gelmedi)}{t.bakildi && <small>Koçun baktı</small>}</span>
                          <span className="one">{is}</span>
                        </button>
                        {sor && (
                          <div className="neden-sor">
                            <p>Test {t.no} boş duruyor. İstersen nedenini seç.</p>
                            <div className="cipler">
                              {NEDENLER.map((neden) => (
                                <button
                                  type="button"
                                  key={neden}
                                  aria-pressed={t.neden === neden}
                                  onClick={() => {
                                    setSorulan(0);
                                    kaydet({ tur: 'test', kitap: k.id, konu: c.ad, no: t.no, tarih: v.tarih, sonuc: { durum: 'neden', neden } }, neden === 'Takıldım' ? 'Kaydedildi. Koçun bakacak.' : 'Kaydedildi.', { tur: 'geri', kitap: k.id, konu: c });
                                  }}
                                >
                                  {neden}
                                </button>
                              ))}
                              <button type="button" className="simdi-cozdum" onClick={sonucAc(c.ad, t.no)}>Şimdi çözdüm</button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                  <Bag className="kucuk" onClick={() => ac({ tur: 'once', kitap: k.id, konu: c.ad })}>Önceden çözdüklerim</Bag>
                </div>
              )}
            </section>
          );
        })}
      </div>
    </>
  );
}
