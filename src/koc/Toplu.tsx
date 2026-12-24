import { useCallback, useEffect, useRef, useState } from 'react';
import { oturumDeposu, type Oturum } from '../ortak/oturum';
import { Bag, Dugme, useBildirim } from '../ortak/parcalar';
import { SonucAlanlari, sonucHesapla, type Yazilan } from '../ortak/Sonuc';
import { kisaTarih } from '../ortak/tarih';
import { useCevrimdisi } from '../ortak/useCevrimdisi';
import { git, yerineGit } from '../ortak/yol';
import { KuralHatasi, servis, UlasilamadiHatasi, type TopluGorevi, type TopluIsi, type TopluOgrencisi, type TopluVerisi } from '../servis';
import { Cerceve, Uyari } from './Cerceve';
import { KocDuzeni } from './KocDuzeni';
import { useKilit } from './Kilit';
import { ACIKLAMA_BOYU, beklenir, gecikmeYazisi, gorevYazisi, isSonucu, sorulmaYazisi, soruMesaji } from './toplu';

type Aciklama = TopluVerisi['aciklamalar'][number];
type Acik = { tur: 'gorev'; o: TopluOgrencisi; g: TopluGorevi } | { tur: 'sor'; kisiler: TopluOgrencisi[] } | { tur: 'aciklama'; a: Aciklama };
type Yap = (is: TopluIsi) => Promise<boolean>;

/** Tek tek satır olmayan küçük işler: eksik işaretler, veliye açıklama, kitap onayı, kayan kamp. */
export function Toplu({ oturum }: { oturum: Oturum }) {
  const depo = oturumDeposu(oturum);
  const cevrimdisi = useCevrimdisi();
  const kilit = useKilit(oturum);
  const [bildirim, bildir] = useBildirim();
  const [veri, setVeri] = useState(() => depo.oku<TopluVerisi>('toplu'));
  const [hata, setHata] = useState(false);
  const [acik, setAcik] = useState<Acik | null>(null);
  // Koçun değiştirdiği seçimler. Yazmayan öğrenci son sorulduğu güne göre seçilidir.
  const [secim, setSecim] = useState<Record<string, boolean>>({});
  const istek = useRef(0);
  const kaydediyor = useRef(false);

  const al = useCallback((v: TopluVerisi) => {
    depo.yaz('toplu', v);
    setVeri(v);
  }, [depo]);
  const getir = useCallback(async () => {
    if (kaydediyor.current) return;
    const benim = ++istek.current;
    setHata(false);
    try {
      const v = await servis.topluIsler(oturum);
      if (benim === istek.current) al(v);
    } catch (e) {
      if (!(e instanceof UlasilamadiHatasi)) console.error(e);
      if (benim === istek.current) setHata(true);
    }
  }, [al, oturum]);
  useEffect(() => {
    void getir();
    return () => void istek.current++;
  }, [getir, cevrimdisi]);

  if (kilit) return kilit;

  /** Değişiklik sunucuya ulaşmadan ekranda olmuş gibi görünmez. */
  const yap: Yap = async (is) => {
    if (kaydediyor.current || !veri) return false;
    if (cevrimdisi) {
      bildir('İnternet yok. Bağlanınca yapabilirsin.');
      return false;
    }
    kaydediyor.current = true;
    const benim = ++istek.current;
    try {
      const v = await servis.topluYaz(oturum, is);
      if (benim !== istek.current) return false;
      al(v);
      setAcik(null);
      const { mesaj, geri } = isSonucu(is, veri);
      bildir(mesaj, geri && (() => void yap(geri)));
      return true;
    } catch (e) {
      if (!(e instanceof UlasilamadiHatasi || e instanceof KuralHatasi)) console.error(e);
      if (benim === istek.current) bildir(e instanceof KuralHatasi ? e.message : 'Kaydedilemedi. Biraz sonra yeniden dene.');
      return false;
    } finally {
      kaydediyor.current = false;
    }
  };

  const ac = (a: Acik) => {
    bildir('');
    setAcik(a);
  };
  const secili = (o: TopluOgrencisi) => secim[o.id] ?? !beklenir(o, veri!.tarih, veri!.tatiller);
  const secilenler = veri?.ogrenciler.filter(secili) ?? [];
  const ortak = { kapat: () => setAcik(null), yap, bildirim };
  const pencere =
    acik?.tur === 'gorev' ? <GorevPenceresi key={acik.g.id} {...acik} {...ortak} />
    : acik?.tur === 'sor' ? <SorPenceresi {...acik} {...ortak} />
    : acik?.tur === 'aciklama' ? <AciklamaPenceresi key={acik.a.ogrenciId} {...acik} {...ortak} tarih={veri!.tarih} />
    : null;
  const bos = veri && !veri.ogrenciler.length && !veri.aciklamalar.length && !veri.kitaplar.length && !veri.kamplar.length;

  return (
    <KocDuzeni bolum="Bugün" sinif="toplu" pencere={pencere} bosYan="Bir işe bas, burada açılsın." bildirim={bildirim}>
      <header>
        <Bag className="kucuk duz" onClick={() => yerineGit('')}><span aria-hidden="true">‹ </span>Bugün</Bag>
        <h1>Toplu işler</h1>
      </header>
      {cevrimdisi && veri && <p className="uyari">İnternet yok. Liste eski olabilir.</p>}
      {!veri && hata && (
        <section className="bilgi">
          <h2>Listeyi şu an açamadık.</h2>
          <p>{cevrimdisi ? 'İnternet yok. Bağlanınca açılır.' : 'Kayıtların duruyor.'}</p>
          <Dugme onClick={getir}>Yeniden dene</Dugme>
        </section>
      )}
      {!veri && !hata && (
        <>
          <p role="status" className="satir"><strong>Liste geliyor…</strong></p>
          <div aria-hidden="true" className="iskelet" />
          <div aria-hidden="true" className="iskelet" />
        </>
      )}
      {veri && hata && !cevrimdisi && <div className="uyari iki-uc"><span>Liste yenilenemedi.</span><Bag className="kucuk" onClick={getir}>Yeniden dene</Bag></div>}
      {bos && <section className="buyuk"><h2>Toplu iş kalmadı.</h2><p>Yenisi çıkınca Bugün ekranında görürsün.</p></section>}

      {veri && veri.ogrenciler.length > 0 && (
        <section className="liste">
          <h2>Öğrencinin yazmadıkları</h2>
          <p className="soluk">Son 7 gün. Seçtiklerine tek seferde sor ya da biliyorsan kendin yaz.</p>
          {veri.ogrenciler.map((o) => (
            <article className="siradaki" key={o.id}>
              <label className="secim">
                <input type="checkbox" checked={secili(o)} onChange={(e) => setSecim({ ...secim, [o.id]: e.target.checked })} />
                <span><strong>{o.ad}</strong> <span className="soluk">{o.sinif}</span>{o.soruldu && <small>{sorulmaYazisi(o.soruldu, veri.tarih)}</small>}</span>
              </label>
              {o.isler.map((g) => (
                <div className="iki-uc" key={g.id}>
                  <span>{gorevYazisi(g)}<small>{kisaTarih(g.gun)} · {g.eksik === 'isaret' ? 'İşaretlenmedi' : 'Sonucu yok'}</small></span>
                  <Bag className="kucuk" aria-label={`Yaz: ${o.ad}, ${gorevYazisi(g)}`} onClick={() => ac({ tur: 'gorev', o, g })}>Yaz</Bag>
                </div>
              ))}
            </article>
          ))}
          <Dugme disabled={!secilenler.length} onClick={() => ac({ tur: 'sor', kisiler: secilenler })}>{secilenler.length ? `${secilenler.length} öğrenciye sor` : 'Sormak için öğrenci seç'}</Dugme>
        </section>
      )}

      {veri && veri.aciklamalar.length > 0 && (
        <section className="liste">
          <h2>Velilere açıklama</h2>
          <p className="soluk">Her veliye en geç 28 günde bir kısa açıklama yazarsın.</p>
          {veri.aciklamalar.map((a) => (
            <div className="serit" key={a.ogrenciId}>
              <span><strong>{a.ad}</strong> <span className="soluk">{a.sinif}</span><small className={a.enGec < veri.tarih ? 'dikkat' : undefined}>{gecikmeYazisi(a.enGec, veri.tarih)}</small></span>
              <Bag className="kucuk" aria-label={`Açıklama yaz: ${a.ad}`} onClick={() => ac({ tur: 'aciklama', a })}>Yaz</Bag>
            </div>
          ))}
        </section>
      )}

      {veri && veri.kitaplar.length > 0 && (
        <section className="liste">
          <h2>Kitap onayı</h2>
          {veri.kitaplar.map((k) => (
            <div className="serit" key={k.ogrenciId}>
              <span><strong>{k.ad}</strong> <span className="soluk">{k.sinif}</span><small>{k.sayi === 1 ? 'Bir kitap ekledi' : `${k.sayi} kitap ekledi`}</small></span>
              <Bag className="kucuk" aria-label={`Kitaba bak: ${k.ad}`} onClick={() => git('kitaplar/' + k.ogrenciId)}>Bak</Bag>
            </div>
          ))}
        </section>
      )}

      {veri && veri.kamplar.length > 0 && (
        <section className="liste">
          <h2>Kayan kamplar</h2>
          {veri.kamplar.map((k) => (
            <div className="serit" key={k.id}>
              <span><strong>{k.ad}</strong> <span className="soluk">{k.sinif}</span><small>{k.kamp}: bitişi {k.kayma} gün kaydı</small></span>
              <Bag className="kucuk" aria-label={`Kampa bak: ${k.ad}, ${k.kamp}`} onClick={() => git('kamplar/' + k.id)}>Bak</Bag>
            </div>
          ))}
        </section>
      )}
    </KocDuzeni>
  );
}

interface Ortak { kapat: () => void; yap: Yap; bildirim: React.ReactNode }

function GorevPenceresi({ o, g, kapat, yap, bildirim }: Ortak & { o: TopluOgrencisi; g: TopluGorevi }) {
  const [deger, setDeger] = useState<Yazilan>({ dogru: '', yanlis: '' });
  const [uyari, setUyari] = useState('');
  const test = !!g.soru;
  const yaz = () => {
    const { sonuc, hata } = sonucHesapla(g.soru!, deger);
    if (!sonuc) return setUyari(hata!);
    void yap({ tur: 'isaret', id: g.id, durum: 'yapildi', yanlis: sonuc.yanlis, bos: sonuc.bos });
  };
  return (
    <Cerceve ust={`${o.ad} · ${o.sinif}`} baslik={gorevYazisi(g)} kapat={kapat} bildirim={bildirim} gonder={test ? yaz : undefined}>
      <p>{kisaTarih(g.gun)} günü için. {g.eksik === 'isaret' ? 'Öğrenci bir şey işaretlemedi.' : 'Öğrenci yaptığını işaretledi, sonucunu yazmadı.'}</p>
      {test && <SonucAlanlari soru={g.soru!} deger={deger} yaz={(d) => { setDeger(d); setUyari(''); }} uyari={uyari} />}
      {test ? <Dugme type="submit">Sonucu yaz</Dugme> : <Dugme onClick={() => void yap({ tur: 'isaret', id: g.id, durum: 'yapildi' })}>Yaptı</Dugme>}
      {test && g.eksik === 'isaret' && <Dugme className="secenek" onClick={() => void yap({ tur: 'isaret', id: g.id, durum: 'yapildi' })}>Yaptı, sonucu bilmiyorum</Dugme>}
      {g.eksik === 'isaret' && <Dugme className="secenek" onClick={() => void yap({ tur: 'isaret', id: g.id, durum: 'yapilmadi' })}>Yapmadı</Dugme>}
      <div className="alt-sira"><Bag className="kucuk duz" onClick={kapat}>Vazgeç</Bag></div>
    </Cerceve>
  );
}

function SorPenceresi({ kisiler, kapat, yap, bildirim }: Ortak & { kisiler: TopluOgrencisi[] }) {
  // Yanıt gelmeyince yeniden basılırsa aynı mesaj ikinci kez gitmez.
  const [mesajlar] = useState(() => kisiler.map((o) => ({ id: crypto.randomUUID(), ogrenciId: o.id, yazi: soruMesaji(o) })));
  return (
    <Cerceve ust="Her öğrenciye kendi mesajı gider" baslik={`${kisiler.length} öğrenciye sor`} kapat={kapat} bildirim={bildirim} gonder={() => void yap({ tur: 'sor', mesajlar })}>
      <p>Yanıtları Mesajlar’a gelir. Gelen sonucu buradan yazabilirsin.</p>
      {kisiler.map((o, i) => (
        <details key={o.id} className="yanitlari" open={kisiler.length === 1}>
          <summary>{o.ad}</summary>
          <p className="mesaj-metni">{mesajlar[i].yazi}</p>
        </details>
      ))}
      <Dugme type="submit">Gönder</Dugme>
      <div className="alt-sira"><Bag className="kucuk duz" onClick={kapat}>Vazgeç</Bag></div>
    </Cerceve>
  );
}

function AciklamaPenceresi({ a, tarih, kapat, yap, bildirim }: Ortak & { a: Aciklama; tarih: string }) {
  const [id] = useState(() => crypto.randomUUID());
  const [yazi, setYazi] = useState('');
  const [uyari, setUyari] = useState('');
  const gonder = () => (yazi.trim() ? void yap({ tur: 'aciklama', id, ogrenciId: a.ogrenciId, yazi: yazi.trim() }) : setUyari('Önce açıklamanı yaz.'));
  return (
    <Cerceve ust={`${a.ad} · ${a.sinif}`} baslik="Veliye açıklama" kapat={kapat} bildirim={bildirim} gonder={gonder}>
      <p>{gecikmeYazisi(a.enGec, tarih)} Neye çalıştığınızı ve sıradaki adımı yaz.</p>
      {a.bekleyenDeneme && <p className="dikkat">Son denemesi veliye henüz açılmadı. Açıklamada sözünü etme.</p>}
      <label className="yazi">
        Açıklaman
        <textarea rows={5} maxLength={ACIKLAMA_BOYU} value={yazi} onChange={(e) => { setYazi(e.target.value); setUyari(''); }} />
      </label>
      <p className="not">{yazi.length} / {ACIKLAMA_BOYU}. Öğrenci hemen, veli 3 saat sonra görür.</p>
      <Uyari>{uyari}</Uyari>
      <Dugme type="submit">Kaydet</Dugme>
      <div className="alt-sira"><Bag className="kucuk duz" onClick={kapat}>Vazgeç</Bag></div>
    </Cerceve>
  );
}
