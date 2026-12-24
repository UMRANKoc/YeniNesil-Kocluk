import { useMemo, useState, type ReactNode } from 'react';
import { oturumDeposu, oturumKapat, type Oturum } from '../ortak/oturum';
import { Bag, Dugme, useBildirim, useIslem } from '../ortak/parcalar';
import { bugunTarihi, saatYaz, sonrakiGunAdi, uzunTarih } from '../ortak/tarih';
import { useGunluk, type Kaynak } from '../ortak/useGunluk';
import { servis, type KocIsareti, type KocSatiri, type KocVerisi } from '../servis';
import { useKilit } from './kilit';
import { kalanYazisi, listeyiKur, satirDurumu, type Is, type Ogrenci } from './mantik';
import { IsPenceresi, NotPenceresi, useGenis, YoklamaPenceresi } from './Pencereler';

const KAYNAK: Kaynak<KocVerisi, KocIsareti> = { getir: servis.kocVerisi, gonder: servis.kocIsaretGonder };

const MENU = [
  ['Bugün', 'M5 12l5 5L20 7'],
  ['Öğrenciler', 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21c0-4 3-6 7-6s7 2 7 6M16 3.5a4 4 0 0 1 0 7M18 15.5c2.5 .8 4 2.7 4 5.5'],
  ['Program', 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4'],
  ['Mesajlar', 'M4 5h16v11H9l-5 4z'],
];

const DUGME = { ara: 'Ara', yanit: 'Yanıtla', plan: 'Kalanı planla', incele: 'Birlikte incele', onay: 'Bu öğrencim mi?' };
const dugmeAdi = ({ satir, durum }: Is) => (durum.bekliyor ? 'Düzenle' : satir.is.tur === 'soru' ? satir.is.dugme : DUGME[satir.is.tur]);

type Acik = { tur: 'is'; satir: KocSatiri } | { tur: 'not'; id: string } | { tur: 'yoklama' };

export function Koc({ oturum }: { oturum: Oturum }) {
  const g = useGunluk(oturum, KAYNAK);
  const { veri } = g;
  const [kilitli, kilidiAc] = useKilit(veri?.ayar.kilitDakika ?? 10);
  const [bildirim, bildir] = useBildirim();
  const [acik, setAcik] = useState<Acik | null>(null);
  const genis = useGenis();
  const depo = oturumDeposu(oturum);
  // Yarım kalan yazı öğrenci başına saklanır, oturum kapanınca silinir.
  const [taslak, setTaslak] = useState<Record<string, string | undefined>>(() => depo.oku('taslak') ?? {});

  if (kilitli) return <Kilit oturum={oturum} ac={kilidiAc} />;

  const taslakYaz = (id: string, v: string | undefined) =>
    setTaslak((t) => {
      const yeni = { ...t, [id]: v };
      depo.yaz('taslak', yeni);
      return yeni;
    });
  const sonrakiGun = sonrakiGunAdi(veri?.tarih ?? bugunTarihi());

  function karar(s: KocSatiri, i: KocIsareti | null) {
    const eski = g.isaretler[s.id];
    if (i || eski) g.isaretle(s.id, i);
    taslakYaz(s.id, undefined);
    setAcik(null);
    if (!i) return bildir('Mesaj gönderilmeyecek.');
    const d = satirDurumu(s, i, g.cevrimdisi, sonrakiGun);
    if (d.bekliyor) bildir('Mesaj henüz gitmedi. Satır listede kalıyor.');
    else if (i.is === 'mesaj') bildir(s.is.tur === 'yanit' ? 'Yanıt gönderildi.' : 'Mesaj gönderildi.');
    else if (d.hal === 'kapandi') bildir(`${d.yazi}.${d.geriAlinir ? ' Aşağıdan geri alabilirsin.' : ''}`);
  }

  const pencere = (() => {
    if (!acik || !veri || g.hal !== 'hazir') return null;
    const kapat = () => setAcik(null);
    const ortak = { kapat, bildir, bildirim };
    if (acik.tur === 'yoklama') return <YoklamaPenceresi {...ortak} hesap={oturum} yoklamalar={veri.yoklamalar} isaretler={g.isaretler} isaretle={g.isaretle} />;
    if (acik.tur === 'not') {
      const x = veri.gorusmeler.find((o) => o.id === acik.id)!;
      const i = g.isaretler[x.id];
      return (
        <NotPenceresi
          {...ortak}
          key={x.id}
          ust={`${x.ad} · ${x.sinif} · ${x.saat}`}
          notlar={i?.is === 'not' ? i.notlar : undefined}
          taslak={taslak[x.id]}
          taslakYaz={(v) => taslakYaz(x.id, v)}
          kaydet={(notlar) => {
            g.isaretle(x.id, { is: 'not', notlar });
            taslakYaz(x.id, undefined);
            kapat();
            bildir(g.cevrimdisi ? 'Not bağlanınca kaydedilecek.' : 'Görüşme notu kaydedildi.');
          }}
        />
      );
    }
    const s = acik.satir;
    return (
      <IsPenceresi
        {...ortak}
        key={s.id}
        satir={s}
        isaret={g.isaretler[s.id]}
        bekliyor={g.isaretler[s.id]?.is === 'mesaj' && g.gonderilmedi(s.id)}
        cevrimdisi={g.cevrimdisi}
        sonrakiGun={sonrakiGun}
        taslak={taslak[s.id]}
        taslakYaz={(v) => taslakYaz(s.id, v)}
        karar={(i) => karar(s, i)}
      />
    );
  })();

  return (
    <div className="koc">
      <main>
        <div className="sutun">
          <header>
            <p>{uzunTarih(veri?.tarih ?? bugunTarihi())}</p>
            <h1>Bugün kime bakmalıyım</h1>
          </header>

          {g.hal === 'hata' && (
            <section className="bilgi">
              <h2>Listeyi şu an açamadık.</h2>
              <p>Kayıtların duruyor.</p>
              <Dugme onClick={g.yenile}>Yeniden dene</Dugme>
            </section>
          )}
          {g.hal === 'yukleniyor' && (
            <>
              <p role="status" className="satir"><strong>Öğrencilerin geliyor…</strong></p>
              <div aria-hidden="true" className="iskelet kart" />
              <div aria-hidden="true" className="iskelet" />
              <div aria-hidden="true" className="iskelet" />
            </>
          )}
          {g.hal === 'hazir' && veri && <Liste veri={veri} g={g} taslak={taslak} sonrakiGun={sonrakiGun} ac={(a) => { bildir(''); setAcik(a); }} bildir={bildir} />}

          <Bag className="kucuk duz cikis" onClick={oturumKapat}>Çıkış yap</Bag>
        </div>
      </main>

      <nav aria-label="Ana menü">
        {MENU.map(([ad, ikon], i) => (
          <button type="button" key={ad} aria-current={i === 0 ? 'page' : undefined} onClick={() => i > 0 && bildir(`${ad} ekranı henüz hazır değil.`)}>
            <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={i ? 2 : 3} strokeLinecap="round" strokeLinejoin="round"><path d={ikon} /></svg>
            {ad}
          </button>
        ))}
      </nav>

      {genis ? <aside>{pencere ?? <p>Bir öğrencinin düğmesine bas, işin burada açılsın. Liste yerinde kalır.</p>}</aside> : pencere}
      {/* Telefonda pencere açıkken bildirim onun içinde görünür. */}
      {(genis || !pencere) && bildirim}
    </div>
  );
}

function Liste({ veri, g, taslak, sonrakiGun, ac, bildir }: {
  veri: KocVerisi;
  g: ReturnType<typeof useGunluk<KocIsareti, KocVerisi>>;
  taslak: Record<string, string | undefined>;
  sonrakiGun: string;
  ac: (a: Acik) => void;
  bildir: (m: string) => void;
}) {
  const [hepsi, setHepsi] = useState(false);
  const [kat, setKat] = useState('');
  const l = useMemo(() => listeyiKur(veri, g.isaretler, g.gonderilmedi, sonrakiGun), [veri, g.isaretler, g.gonderilmedi, sonrakiGun]);
  const isAc = (i: Is) => ac({ tur: 'is', satir: i.satir });
  const yarim = (i: Is) => {
    const t = taslak[i.satir.id];
    return !i.durum.bekliyor && !!t?.trim() && t !== (i.satir.is.tur === 'soru' ? i.satir.is.hazir : '');
  };
  const ogrenciAc = () => bildir('Öğrenci sayfası henüz hazır değil.');
  const siradakiGorusme = veri.gorusmeler.find((x) => x.saat > saatYaz());
  const katlama = (id: string, ad: string, alt: string, satirlar: { id: string; ad: string; alt: string; dugme?: string; yap?: () => void }[]) => (
    <section className="katlama">
      <div>
        <span><strong>{ad}</strong><small>{alt}</small></span>
        <Bag className="kucuk" aria-expanded={kat === id} aria-label={`${ad}, ${kat === id ? 'kapat' : 'aç'}`} onClick={() => setKat(kat === id ? '' : id)}>{kat === id ? 'Kapat' : 'Aç'}</Bag>
      </div>
      {kat === id && satirlar.map((s) => (
        <div key={s.id}>
          <span>{s.ad}<small>{s.alt}</small></span>
          {s.dugme && <Bag className="kucuk" onClick={s.yap}>{s.dugme}</Bag>}
        </div>
      ))}
    </section>
  );

  return (
    <>
      {g.cevrimdisi && <p className="uyari">İnternet yok. Bu liste saat {veri.saat} itibarıyla. Yazdıklarını bağlanınca göndeririz.</p>}
      {veri.mesajlarEksik && (
        <div className="uyari iki-uc"><span>Mesajları alamadık. Liste eksik olabilir.</span><Bag className="kucuk" onClick={g.yenile}>Yeniden dene</Bag></div>
      )}

      {l.once.map((o) => {
        const [ilk, ...diger] = o.isler;
        return (
          <article className="oncelikli" key={ilk.satir.id}>
            <div className="ust"><span>Önce bunlar</span><span>{ilk.satir.sure}</span></div>
            <button type="button" className="ogrenci" onClick={ogrenciAc}>{o.ad} · {o.sinif}</button>
            <p>{ilk.durum.yazi}</p>
            <Dugme bos onClick={() => isAc(ilk)}>{dugmeAdi(ilk)}</Dugme>
            <DigerNedenler isler={diger} ac={isAc} />
          </article>
        );
      })}

      <section className="liste">
        <div className="iki-uc"><h2>Bugünkü görüşmeler</h2><Bag className="kucuk" onClick={() => bildir('Randevular ekranı henüz hazır değil.')}>Randevular</Bag></div>
        <div className="gorusmeler">
          {veri.gorusmeler.length === 0 && <p>Bugün görüşme yok.</p>}
          {veri.gorusmeler.map((x) => {
            const notVar = g.isaretler[x.id]?.is === 'not';
            return (
              <div key={x.id}>
                <strong>{x.saat}</strong>
                <span><strong>{x.ad} · {x.sinif}</strong><small>{notVar ? (g.gonderilmedi(x.id) ? 'Not bağlanınca kaydedilecek' : 'Not kaydedildi') : x.alt}</small></span>
                {x.dugme === 'not'
                  ? <Dugme bos onClick={() => ac({ tur: 'not', id: x.id })}>{notVar ? 'Notu aç' : 'Notu yaz'}</Dugme>
                  : <Dugme bos onClick={() => bildir('Deneme sürümünde görüşme bağlantısı yok.')}>Görüşmeye katıl</Dugme>}
              </div>
            );
          })}
        </div>
      </section>

      {l.once.length + l.sira.length === 0 && (
        <section className="buyuk">
          <h2>{veri.mesajlarEksik ? 'Görünen işler bitti.' : 'Bugün bekleyen öğrenci yok.'}</h2>
          <p>{veri.mesajlarEksik ? 'Mesajlar gelmeden liste tamam sayılmaz.' : siradakiGorusme ? `Sıradaki görüşme ${siradakiGorusme.saat}.` : ''}</p>
        </section>
      )}

      {l.sira.length > 0 && (
        <section className="liste">
          <h2>Sıradaki öğrenciler</h2>
          {[...l.sira, ...(hepsi ? l.kalan : [])].map((o, i) => <OgrenciSatiri key={o.isler[0].satir.ogrenciId} ogrenci={o} ilk={i === 0} yarim={o.isler.some(yarim)} ac={isAc} ogrenciAc={ogrenciAc} />)}
          {l.kalan.length > 0 && (
            <div className="iki-uc kalan"><span>{hepsi ? '' : kalanYazisi(l.kalan)}</span><Bag className="kucuk" onClick={() => setHepsi(!hepsi)}>{hepsi ? 'Daha az göster' : 'Hepsini gör'}</Bag></div>
          )}
        </section>
      )}

      {veri.yoklamalar.length > 0 && (
        <div className="serit">
          <strong>{l.okunmamis ? `${l.okunmamis} yeni yoklama yanıtı` : `Bugün okunan yoklama: ${veri.yoklamalar.length}`}</strong>
          <Bag className="kucuk" onClick={() => ac({ tur: 'yoklama' })}>{l.okunmamis ? 'Oku' : 'Yeniden oku'}</Bag>
        </div>
      )}

      <section className="liste">
        <h2>Uzun süredir konuşmadıkların</h2>
        {l.uzun.map((o) => (
          <div className="serit" key={o.isler[0].satir.id}>
            <span><strong>{o.ad}</strong> <span className="soluk">{o.sinif}</span><small>{o.isler[0].durum.yazi}</small>{yarim(o.isler[0]) && <span className="dikkat">Yarım yazın var</span>}</span>
            <Bag className="kucuk" onClick={() => isAc(o.isler[0])}>{dugmeAdi(o.isler[0])}</Bag>
          </div>
        ))}
        <p className="soluk">{l.uzun.length ? '' : 'Bugünlük tamam. '}{veri.uzunKalan > 0 && `${veri.uzunKalan} öğrenci daha var. `}Her gün en çok 2 kişi gösterilir.</p>
      </section>

      {l.sorulan.length > 0 && katlama('sorulan', `Yanıtı bekleniyor: ${l.sorulan.length}`, '2 iş günü ses çıkmazsa listeye döner', l.sorulan.map(({ satir: s, durum }) => ({
        id: s.id,
        ad: `${s.ad} · ${s.sinif}`,
        alt: durum.yazi,
        dugme: s.is.tur === 'soru' && s.is.test ? 'Testi aç' : 'Görüştüm',
        yap: () => g.isaretle(s.id, { is: s.is.tur === 'plan' ? 'konusuldu' : s.is.tur === 'soru' && s.is.test ? 'testAc' : 'gorustu' }),
      })))}
      {katlama('toplu', `Toplu işler: ${veri.toplu.reduce((n, t) => n + parseInt(t.ad), 0)}`, `En eskisi: ${veri.topluEnEski}`, veri.toplu.map((t) => ({ ...t, id: t.ad, dugme: 'Aç', yap: () => bildir('Toplu işler ekranı henüz hazır değil.') })))}
      {l.kapanan.length > 0 && katlama('kapanan', `Bugün kapananlar: ${l.kapanan.length}`, 'Gün sonuna dek geri alabilirsin', l.kapanan.map(({ satir: s, durum }) => ({
        id: s.id,
        ad: `${s.ad} · ${s.sinif}`,
        alt: durum.yazi,
        dugme: durum.geriAlinir ? 'Geri al' : undefined,
        yap: () => g.isaretle(s.id, null),
      })))}
    </>
  );
}

function OgrenciSatiri({ ogrenci: o, ilk, yarim, ac, ogrenciAc }: { ogrenci: Ogrenci; ilk: boolean; yarim: boolean; ac: (i: Is) => void; ogrenciAc: () => void }) {
  const [acik, setAcik] = useState(false);
  const [bas, ...diger] = o.isler;
  return (
    <article className="siradaki">
      <button type="button" className="ogrenci" onClick={ogrenciAc}><strong>{o.ad}</strong> <span className="soluk">{o.sinif}</span></button>
      <p>{bas.durum.yazi}</p>
      {yarim && <p className="dikkat">Yarım yazın var</p>}
      {acik && <DigerNedenler isler={diger} ac={ac} />}
      <div className="iki-uc">
        <div className="soluk">
          {bas.satir.sure}
          {diger.length > 0 && <Bag className="kucuk" aria-expanded={acik} onClick={() => setAcik(!acik)}>{acik ? 'Gizle' : `+${diger.length} neden`}</Bag>}
        </div>
        <Dugme bos={!ilk} onClick={() => ac(bas)}>{dugmeAdi(bas)}</Dugme>
      </div>
    </article>
  );
}

const DigerNedenler = ({ isler, ac }: { isler: Is[]; ac: (i: Is) => void }): ReactNode =>
  isler.map((i) => (
    <div className="iki-uc diger" key={i.satir.id}>
      <span>{i.durum.yazi}</span>
      <Bag className="kucuk" onClick={() => ac(i)}>{dugmeAdi(i)}</Bag>
    </div>
  ));

function Kilit({ oturum, ac }: { oturum: Oturum; ac: () => void }) {
  const is = useIslem();
  return (
    <main className="kilit">
      <svg aria-hidden="true" width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4" /></svg>
      <h1>Ekran gizlendi</h1>
      <p>Yarım kalan yazın duruyor.</p>
      {is.uyari && <p role="alert" className="uyari">{is.uyari.metin}</p>}
      <Dugme bos kapali={is.mesgul} onClick={() => is.calistir(() => servis.yenidenDogrula(oturum), (oldu) => (oldu ? ac() : is.uyar('Doğrulanamadı. Yeniden dene.')))}>Kilidi aç</Dugme>
      <Bag onClick={oturumKapat}>Çıkış yap</Bag>
    </main>
  );
}
