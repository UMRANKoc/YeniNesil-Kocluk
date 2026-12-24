import { useEffect, useRef, useState } from 'react';
import { kucuk, sayiIyelik, sayiYonelme } from '../ortak/metin';
import type { Oturum } from '../ortak/oturum';
import { Bag, Dugme, useIslem } from '../ortak/parcalar';
import { Pencere } from '../ortak/Pencere';
import { gunEkle, gunFarki, kisaTarih } from '../ortak/tarih';
import { servis, type KampOgrencisi, type KampVerisi, type KampVideosu, type VideoListesi, type YeniKamp } from '../servis';
import { baglantiTuru, dersi, ilkSecim, kampAdi, kampKonulari, kampListesi, kararsizlar, konuVideolari, olaganYuk, planYazisi, secilebilir, secilenler, sinavi, suruyor, tempoHesabi, videoIsi, type Ekleme } from './mantik';
import { Secim } from './Pencereler';

interface Props { v: KampVerisi; e: Ekleme; yaz: (e: Ekleme) => void }

export function KampEkle({ oturum, v, e, yaz, kur, mesgul, cevrimdisi }: Props & { oturum: Oturum; kur: (k: YeniKamp) => void; mesgul: boolean; cevrimdisi: boolean }) {
  const o = v.ogrenciler.find((x) => x.id === e.ogrenciId);
  const h1 = useRef<HTMLHeadingElement>(null);
  useEffect(() => h1.current?.focus({ preventScroll: true }), [e.adim]);
  const onceki = () => yaz({ ...e, adim: (e.adim - 1) as Ekleme['adim'] });
  return (
    <>
      {e.adim > 1 && <Bag className="kucuk duz geri" onClick={onceki}><span aria-hidden="true">‹ </span>Önceki adım</Bag>}
      <header>
        <p>Adım {e.adim} / 3{e.adim > 1 && ` · ${o!.ad}`}</p>
        <h1 ref={h1} tabIndex={-1}>{e.adim === 1 ? (e.kaynak?.tur === 'kamp' ? 'Başka öğrenciye ver' : 'Kamp ekle') : e.adim === 2 ? 'Hangi videoları izlesin?' : 'Haftada kaç video?'}</h1>
      </header>
      {e.adim === 1 && <Baglanti oturum={oturum} v={v} e={e} yaz={yaz} cevrimdisi={cevrimdisi} />}
      {e.adim === 2 && <Videolar o={o!} e={e} yaz={yaz} />}
      {e.adim === 3 && <Tempo v={v} e={e} yaz={yaz} kur={kur} mesgul={mesgul} />}
    </>
  );
}

const Dip = ({ yazi, dikkat, dugme, kapali, onClick }: { yazi: string; dikkat?: boolean; dugme: string; kapali?: boolean; onClick: () => void }) => (
  <div className="yapisik">
    <p role="status" className={dikkat ? 'dikkat' : undefined}>{yazi}</p>
    <Dugme kapali={kapali} onClick={() => !kapali && onClick()}>{dugme}</Dugme>
  </div>
);

function Baglanti({ oturum, v, e, yaz, cevrimdisi }: Props & { oturum: Oturum; cevrimdisi: boolean }) {
  const [kime, setKime] = useState('');
  const [kayitli, setKayitli] = useState(false);
  const [ogrenciYok, setOgrenciYok] = useState(false);
  const [uyari, setUyari] = useState('');
  const islem = useIslem();
  const o = v.ogrenciler.find((x) => x.id === e.ogrenciId);
  const uyan = v.ogrenciler.filter((x) => kucuk(x.ad).includes(kucuk(kime.trim())));
  // Seçilen öğrenci, arama silinse de görünür kalır.
  const gorunen = uyan.slice(0, kime.trim() ? 6 : 3);
  if (o && !kime.trim() && !gorunen.includes(o)) gorunen.push(o);

  function ileri() {
    if (!o) return setOgrenciYok(true);
    const ac = (l: VideoListesi) => yaz({ ...e, adim: 2, liste: l, secili: ilkSecim(o, l), kararlar: {}, tempo: undefined, hedef: '' });
    const { kaynak } = e;
    const kamp = kaynak?.tur === 'kamp' && v.kamplar.find((k) => k.id === kaynak.id);
    if (kamp) return ac(kampListesi(kamp));
    if (!kaynak && !baglantiTuru(e.baglanti)) return setUyari(e.baglanti.trim() ? 'Bu bir YouTube bağlantısı değil. Video ya da liste bağlantısını kopyala.' : 'Önce bağlantıyı yapıştır.');
    setUyari('');
    void islem.calistir(
      () => servis.videolariGetir(oturum, kaynak ? { kayitli: kaynak.id } : { baglanti: e.baglanti.trim() }),
      (l) => (l ? ac(l) : setUyari('Liste açılmıyor. Gizli ya da silinmiş olabilir. Başka bir bağlantı dene.')),
    );
  }

  if (islem.mesgul)
    return (
      <>
        <p role="status" className="satir"><strong>Videolar geliyor. Biraz sürebilir.</strong></p>
        <div aria-hidden="true" className="iskelet" />
        <div aria-hidden="true" className="iskelet" />
        <Dugme bos onClick={islem.iptal}>Vazgeç</Dugme>
      </>
    );

  return (
    <>
      <section className="kutu bolum">
        <label className="yazi">Kime?<input type="text" autoComplete="off" placeholder="Öğrenci adı yaz" value={kime} onChange={(x) => setKime(x.target.value)} /></label>
        <Secim
          ad="Öğrenci"
          secili={e.ogrenciId}
          sec={(id) => { setOgrenciYok(false); yaz({ ...e, ogrenciId: id }); }}
          liste={gorunen.map((x) => ({ deger: x.id, yazi: x.ad, alt: `${x.sinif} · ${x.dershaneli ? 'Dershaneli' : 'Dershaneye gitmiyor'}${v.kamplar.some((k) => k.ogrenciId === x.id && suruyor(k)) ? ' · süren kampı var' : ''}` }))}
        />
        {!uyan.length && <p className="soluk">Bu adla öğrencin yok.</p>}
      </section>

      <section className="kutu bolum">
        {e.kaynak ? (
          <>
            <p className="soluk">Kayıtlı kamp</p>
            <strong>{e.kaynak.ad}</strong>
            <Bag className="kucuk" onClick={() => yaz({ ...e, kaynak: undefined })}>Bağlantı yapıştırayım</Bag>
          </>
        ) : (
          <>
            <label className="yazi">YouTube video veya liste bağlantısı<input type="url" autoComplete="off" placeholder="Buraya yapıştır" value={e.baglanti} onChange={(x) => { setUyari(''); islem.temizle(); yaz({ ...e, baglanti: x.target.value }); }} /></label>
            <Bag className="kucuk" onClick={() => setKayitli(true)}>Kayıtlı kamptan seç</Bag>
          </>
        )}
        {(uyari || islem.uyari) && <p role="alert" className="uyari">{uyari || (islem.uyari!.metin.startsWith('İnternet') ? 'İnternet yok. Bağlantın duruyor.' : islem.uyari!.metin.startsWith('Şu an') ? 'Videoları şu an getiremedik. Bağlantın duruyor.' : islem.uyari!.metin)}</p>}
      </section>

      <Dip
        yazi={ogrenciYok ? 'Önce öğrenciyi seç.' : cevrimdisi ? 'İnternet yok. Bağlanınca sürdürebilirsin.' : o ? `Kamp ${o.ad} için hazırlanıyor.` : 'Kamp kimin için? Önce öğrenciyi seç.'}
        dikkat={ogrenciYok}
        dugme={e.kaynak ? 'Videolara geç' : islem.tekrar ? 'Yeniden dene' : 'Videoları getir'}
        kapali={cevrimdisi}
        onClick={ileri}
      />

      {kayitli && (
        <Pencere ust="Kamp ekle" baslik="Kayıtlı kamplar" kapat={() => setKayitli(false)}>
          <p>Öğrencilerin ilerlemesi taşınmaz. Videolar yeni öğrenciye göre seçili gelir.</p>
          <Secim
            ad="Kayıtlı kamp"
            sec={(id) => { setUyari(''); islem.temizle(); setKayitli(false); yaz({ ...e, kaynak: { id, ad: v.kayitli.find((k) => k.id === id)!.ad, tur: 'kayitli' } }); }}
            liste={v.kayitli.map((k) => ({ deger: k.id, yazi: k.ad, alt: `${k.kanal} · ${k.sayi} video` }))}
          />
          <Bag className="duz" onClick={() => setKayitli(false)}>Vazgeç</Bag>
        </Pencere>
      )}
    </>
  );
}

const IZLEME = { youtube: 'YouTube’da açılır, öğrenci işaretler', cocuk: 'Çocuklara yönelik: izleme ölçülmez, öğrenci işaretler' };

function Videolar({ o, e, yaz }: { o: KampOgrencisi; e: Ekleme; yaz: Props['yaz'] }) {
  const [acik, setAcik] = useState('');
  const [konuSec, setKonuSec] = useState<string | null>(null);
  const l = e.liste!;
  const kararsiz = kararsizlar(e).length;
  const n = secilenler(e).length;
  // Seçim değişince eski tempo ve hedef geçersizdir.
  const degis = (ek: Partial<Ekleme>) => yaz({ ...e, ...ek, tempo: undefined, hedef: '' });
  const sec = (ids: string[], evet: boolean) => degis({ secili: evet ? [...new Set([...e.secili, ...ids])] : e.secili.filter((x) => !ids.includes(x)) });
  const kararVer = (id: string, k: string | null | undefined) => {
    const { [id]: _, ...kararlar } = e.kararlar;
    degis({ kararlar: k === undefined ? kararlar : { ...kararlar, [id]: k }, secili: k ? [...new Set([...e.secili, id])] : e.secili.filter((x) => x !== id) });
  };
  const secilen = l.konusuz.find((x) => x.id === konuSec);
  return (
    <>
      <p>
        {l.videolar.length + l.konusuz.length} video geldi. {kararsiz ? `${sayiIyelik(l.videolar.length)} konuya bağlandı, ${sayiYonelme(kararsiz)} sen bak.` : 'Hepsi konuya bağlı.'}{' '}
        {o.eksik ? `${o.ad} konuyu derste görüyor, yalnız eksikleri seçili.` : o.bitirdi.length > 0 && 'Bitirdiği konular seçili değil.'}
      </p>
      {l.konusuz.map((x) => {
        const k = e.kararlar[x.id];
        return (
          <section className={k === undefined ? 'kutu bolum' : 'kutu bolum sakin'} key={x.id}>
            <div><strong>{x.ad}</strong><small>{x.dk} dk · {k === undefined ? 'Konusu anlaşılmadı' : k === null ? 'Çıkarıldı' : `${k} konusuna eklendi`}</small></div>
            <div className="yan-yana">
              <Dugme bos onClick={() => setKonuSec(x.id)}>{k ? 'Konuyu değiştir' : 'Konu seç'}</Dugme>
              {k === null ? <Dugme bos onClick={() => kararVer(x.id, undefined)}>Geri al</Dugme> : <Dugme bos onClick={() => kararVer(x.id, null)}>Çıkar</Dugme>}
            </div>
          </section>
        );
      })}
      <section className="kutu konu-listesi">
        {kampKonulari(e).map((ad) => {
          const videolar = konuVideolari(e, ad);
          const ids = videolar.map((x) => x.id);
          const sayi = ids.filter((x) => e.secili.includes(x)).length;
          const eklenen = videolar.filter((x) => x.eklenen).length;
          const isaretlenen = videolar.filter((x) => x.izleme).length;
          const not = [
            sayi && sayi < ids.length ? `${ids.length} videonun ${sayiIyelik(sayi)} seçili` : `${ids.length} video`,
            eklenen && `${sayiIyelik(eklenen)} senin eklediğin`,
            o.eksik ? (o.eksik.includes(ad) ? 'son denemede eksik çıktı' : 'derste görüyor') : o.bitirdi.includes(ad) && `${o.ad} bitirdi`,
            isaretlenen && `${isaretlenen} videoyu öğrenci işaretler`,
          ].filter(Boolean).join(' · ');
          return (
            <div key={ad}>
              <div className="iki-uc">
                <Isaretli ad={ad} alt={not} secili={sayi === ids.length} yarim={sayi > 0 && sayi < ids.length} sec={() => sec(ids, sayi < ids.length)} />
                <Bag className="kucuk" aria-expanded={acik === ad} aria-label={`${ad} videolarını ${acik === ad ? 'kapat' : 'göster'}`} onClick={() => setAcik(acik === ad ? '' : ad)}>{acik === ad ? 'Kapat' : 'Videolar'}</Bag>
              </div>
              {acik === ad && videolar.map((x) => (
                <div className="iki-uc video" key={x.id}>
                  <Isaretli ad={`${x.no}. video`} alt={x.eklenen ?? (x.izleme && IZLEME[x.izleme])} secili={e.secili.includes(x.id)} sec={(evet) => sec([x.id], evet)} />
                  <span className="soluk">{x.dk} dk</span>
                </div>
              ))}
            </div>
          );
        })}
      </section>
      <Dip
        yazi={kararsiz ? `Önce ${kararsiz} videoya karar ver.` : n ? `${n} video seçili` : 'En az 1 video seç.'}
        dikkat={kararsiz > 0}
        dugme="Onayla"
        kapali={!!kararsiz || !n}
        onClick={() => yaz({ ...e, adim: 3 })}
      />
      {secilen && (
        <Pencere ust={`${secilen.ad} · ${secilen.dk} dk`} baslik="Hangi konu?" kapat={() => setKonuSec(null)}>
          <Secim ad="Konu" secili={e.kararlar[secilen.id] ?? undefined} sec={(k) => { kararVer(secilen.id, k); setKonuSec(null); }} liste={secilebilir(e).map((k) => ({ deger: k.ad, yazi: k.ad, alt: dersi(e) ? undefined : k.ders }))} />
          <Bag className="duz" onClick={() => setKonuSec(null)}>Vazgeç</Bag>
        </Pencere>
      )}
    </>
  );
}

function Isaretli({ ad, alt, secili, yarim = false, sec }: { ad: string; alt?: string; secili: boolean; yarim?: boolean; sec: (evet: boolean) => void }) {
  const kutu = useRef<HTMLInputElement>(null);
  useEffect(() => void (kutu.current!.indeterminate = yarim), [yarim]);
  return (
    <label className="isaretli">
      <input ref={kutu} type="checkbox" checked={secili} onChange={(x) => sec(x.target.checked)} />
      <span><strong>{ad}</strong>{alt && <small>{alt}</small>}</span>
    </label>
  );
}

function Tempo({ v, e, yaz, kur, mesgul }: Props & { kur: (k: YeniKamp) => void; mesgul: boolean }) {
  const [ayrinti, setAyrinti] = useState(false);
  const h = tempoHesabi(v, e);
  const { o, sonuc, hedef } = h;
  const { ad: sinavAdi, gun: sinav } = sinavi(v, o);
  const topla = (f: (x: KampVideosu) => number) => h.videolar.reduce((t, x) => t + f(x), 0);
  const ilkHafta = sonuc?.plan.filter((p) => p.hafta === sonuc.plan[0].hafta) ?? [];
  const hizYazi = (x: number) => String(x).replace('.', ',') + ' hız';
  return (
    <>
      <p>{h.videolar.length} video. Her videodan sonra testi gelir.</p>
      <Secim
        ad="Haftada kaç video?"
        secili={sonuc ? h.tempo : undefined}
        sec={(tempo) => yaz({ ...e, tempo, hedef: '' })}
        liste={h.secenekler.map((s) => {
          const gec = !!s.sonuc && s.sonuc.bitis >= sinav;
          return { deger: s.tempo, yazi: `${s.tempo}${s.tempo === h.oneri && h.enCok ? ' · öneri' : ''}`, alt: !s.sonuc ? 'Haftaya sığmıyor' : gec ? `${sinavAdi}’den sonraya kalır` : `Tahmini bitiş ${kisaTarih(s.sonuc.bitis)}`, kapali: !s.sonuc || gec };
        })}
      />
      <section className="kutu bolum">
        <label className="yazi">Belli bir tarihe yetişsin mi?<input type="date" min={o.ilkHafta} max={gunEkle(sinav, -1)} value={e.hedef} onChange={(x) => yaz({ ...e, hedef: x.target.value, tempo: undefined })} /></label>
        {hedef && (
          <p role="status" className={hedef.tur === 'yeter' ? undefined : 'dikkat'}>
            {hedef.tur === 'yakin' && `Bu tarih çok yakın. ${kisaTarih(o.ilkHafta)} sonrasını seç.`}
            {hedef.tur === 'yeter' && `${kisaTarih(e.hedef)} için haftada ${hedef.tempo} video gerekir.`}
            {hedef.tur === 'yetmez' && `Haftada en çok ${h.enCok} video sığıyor. ${kisaTarih(e.hedef)} için ${hedef.cikar ? `${hedef.cikar} video çıkar.` : 'süre yetmiyor.'}`}
          </p>
        )}
      </section>
      {sonuc && (
        <section className="oncelikli beklenen" aria-live="polite">
          <p>Tahmini bitiş</p>
          <h2 className="buyuk-sayi">{kisaTarih(sonuc.bitis)}</h2>
          <p>En geç {kisaTarih(sonuc.enGec)}. {h.gecKaldi ? `${sinavAdi}’den sonraya kalabilir.` : `${sinavAdi}’ye ${gunFarki(sonuc.enGec, sinav)} gün kalır.`}</p>
          <p>Olağan haftada {olaganYuk(v.ayar, o)} görevin {sayiIyelik(h.tempo * 2)} kamp: {h.tempo} video, {h.tempo} test.</p>
        </section>
      )}
      {h.yakin && !h.gecKaldi && <p className="uyari">Tekrara az zaman kalıyor. Haftalık sayıyı artır ya da önceki adımda video çıkar.</p>}
      {sonuc && (
        <section className="kutu sakin">
          <h2>{o.ad} bunu görür</h2>
          <p>{kisaTarih(sonuc.plan[0].hafta)} haftası: {planYazisi(ilkHafta)}{ilkHafta.length > 1 ? ', testleriyle.' : ' ve testi.'}</p>
          <p className="soluk">Kalan video sayısı ve bitiş tarihi ana ekranında yazmaz.</p>
        </section>
      )}
      <section className="kutu bolum">
        <button type="button" className="iki-uc katlanan" aria-expanded={ayrinti} onClick={() => setAyrinti(!ayrinti)}><strong>Süre ayrıntısı</strong><b aria-hidden="true">{ayrinti ? '−' : '+'}</b></button>
        {ayrinti && (
          <>
            <p>{topla((x) => x.dk)} dk video, not almayla yaklaşık {topla((x) => videoIsi(v.ayar, x.dk, e.hiz))} dk.</p>
            <Secim ad="İzleme hızı" secili={e.hiz} sec={(hiz) => yaz({ ...e, hiz })} liste={[1, 1.25, 1.5].map((x) => ({ deger: x, yazi: hizYazi(x) }))} />
            <p className="soluk">Hız günlük süreyi kısaltır. Bitişi pek değiştirmez, çünkü her videodan sonra test var ve günlük görev sayısı sınırlı.</p>
          </>
        )}
      </section>
      <Dip
        yazi={h.gecKaldi ? 'Kamp sınava yetişmiyor. Önceki adımda video çıkar.' : sonuc ? `Kurunca ${o.ad} hemen görmez, haftalık programla gider.` : v.kamplar.some((k) => k.ogrenciId === o.id && suruyor(k)) ? 'Haftada boş yer yok. Önce süren kampı bitir ya da durdur.' : `Haftada boş yer yok. ${o.ad} son iki haftada görevlerinin çoğunu yapmadı, önce programı hafiflet.`}
        dikkat={h.gecKaldi || !sonuc}
        dugme={mesgul ? 'Kuruluyor…' : 'Kampı kur'}
        kapali={!sonuc || h.gecKaldi || mesgul}
        onClick={() => kur({ ogrenciId: o.id, ad: kampAdi(e.liste!, h.videolar), ders: dersi(e), videolar: h.videolar, tempo: h.tempo, hiz: e.hiz })}
      />
    </>
  );
}
