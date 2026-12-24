import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Cikis } from '../ortak/Cikis';
import { oturumDeposu, type Oturum } from '../ortak/oturum';
import { Bag, Dugme, useBildirim } from '../ortak/parcalar';
import { bugunTarihi, saatYaz, sonrakiGunAdi, uzunTarih } from '../ortak/tarih';
import { git } from '../ortak/yol';
import { useGunluk, type Kaynak } from '../ortak/useGunluk';
import { servis, type KocIsareti, type KocSatiri, type KocVerisi } from '../servis';
import { KocDuzeni } from './KocDuzeni';
import { useKilit } from './Kilit';
import { kalanYazisi, listeyiKur, satirDurumu, type Is, type Ogrenci } from './mantik';
import { IsPenceresi, IzinPenceresi, NotPenceresi, YoklamaPenceresi } from './Pencereler';

const KAYNAK: Kaynak<KocVerisi, KocIsareti> = { getir: servis.kocVerisi, gonder: servis.kocIsaretGonder };

const DUGME = { ara: 'Ara', yanit: 'Yanıtla', plan: 'Kalanı planla', incele: 'Birlikte incele', onay: 'Bu öğrencim mi?', ilkHafta: 'Aç', hafta: 'Bak', karne: 'Karneye bak', kamp: 'Tarihe bak', baglanti: 'Bak' };
const dugmeAdi = ({ satir, durum }: Is) => (durum.bekliyor ? 'Düzenle' : satir.is.tur === 'soru' ? satir.is.dugme : DUGME[satir.is.tur]);

type Acik = { tur: 'is'; satir: KocSatiri } | { tur: 'not'; id: string } | { tur: 'yoklama' } | { tur: 'izin' };

export function Koc({ oturum }: { oturum: Oturum }) {
  const g = useGunluk(oturum, KAYNAK);
  const { veri } = g;
  const kilit = useKilit(oturum);
  const [bildirim, bildir] = useBildirim();
  const [acik, setAcik] = useState<Acik | null>(null);
  const depo = oturumDeposu(oturum);
  // Yarım kalan yazı öğrenci başına saklanır, oturum kapanınca silinir.
  const [taslak, setTaslak] = useState<Record<string, string | undefined>>(() => depo.oku('taslak') ?? {});

  // Gün dolduysa ya da öğrenci göreve başladıysa karar uygulanmaz, liste yeniden okunur.
  const { reddedilen, yenile } = g;
  useEffect(() => {
    if (!reddedilen) return;
    bildir(`Kararın uygulanmadı. ${reddedilen.neden}.`);
    void yenile();
  }, [reddedilen, yenile, bildir]);

  if (kilit) return kilit;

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
    else if (i.is === 'mesaj') bildir('Mesaj gönderildi.');
    else if (d.hal === 'kapandi') bildir(`${d.yazi}.${d.geriAlinir ? ' Aşağıdan geri alabilirsin.' : ''}`);
  }

  const pencere = (() => {
    if (!acik || !veri || g.hal !== 'hazir') return null;
    const kapat = () => setAcik(null);
    const ortak = { kapat, bildir, bildirim };
    if (acik.tur === 'yoklama') return <YoklamaPenceresi {...ortak} hesap={oturum} yoklamalar={veri.yoklamalar} isaretler={g.isaretler} isaretle={g.isaretle} />;
    if (acik.tur === 'izin') {
      const l = listeyiKur(veri, g.isaretler, g.gonderilmedi, sonrakiGun);
      return (
        <IzinPenceresi
          {...ortak}
          gorusmeler={veri.gorusmeler.filter((x) => x.saat > saatYaz())}
          okunmamis={l.okunmamis}
          bekleyen={l.once.map((o) => o.ad)}
          sorumlu={veri.sorumlu}
          bak={() => (l.once.length ? kapat() : setAcik({ tur: 'yoklama' }))}
          baslat={async (izin) => {
            await servis.izinYaz(oturum, izin);
            void g.yenile();
            bildir(veri.sorumlu && (l.once.length || l.okunmamis) ? `İzin başladı. ${veri.sorumlu} haber aldı.` : 'İzin başladı.');
          }}
        />
      );
    }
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
          ad={x.ad}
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
        hesap={oturum}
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
    <KocDuzeni bolum="Bugün" pencere={pencere} bosYan="Bir öğrencinin düğmesine bas, işin burada açılsın. Liste yerinde kalır." bildirim={bildirim}>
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
      {g.hal === 'hazir' && veri && <Liste veri={veri} g={g} taslak={taslak} sonrakiGun={sonrakiGun} ac={(a) => {
        bildir('');
        if (a.tur === 'is' && a.satir.is.tur === 'ilkHafta') git('program/' + a.satir.ogrenciId);
        else if (a.tur === 'is' && a.satir.is.tur === 'karne') git('karneler');
        else if (a.tur === 'is' && a.satir.is.tur === 'kamp') git('kamplar/' + a.satir.is.kamp);
        else if (a.tur === 'is' && a.satir.is.tur === 'yanit') git('mesajlar/' + a.satir.is.yazisma);
        else setAcik(a);
      }} izniKaldir={() => {
        servis.izinYaz(oturum, null).then(() => { void g.yenile(); bildir('İzin kaldırıldı. İptal edilen görüşmeler geri gelmez.'); }, () => bildir('Şu an yapılamadı. Biraz sonra yeniden dene.'));
      }} bildir={bildir} />}

      <Cikis oturum={oturum} />
    </KocDuzeni>
  );
}

function Liste({ veri, g, taslak, sonrakiGun, ac, izniKaldir, bildir }: {
  veri: KocVerisi;
  g: ReturnType<typeof useGunluk<KocIsareti, KocVerisi>>;
  taslak: Record<string, string | undefined>;
  sonrakiGun: string;
  ac: (a: Acik) => void;
  izniKaldir: () => void;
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
        <div className="iki-uc"><h2>Bugünkü görüşmeler</h2><Bag className="kucuk" onClick={() => git('randevular')}>Randevular</Bag></div>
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
                  : <Dugme bos onClick={() => git('randevular')}>Görüşmeye katıl</Dugme>}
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

      {veri.yoklamalar.length === 0 ? <div className="serit"><span><strong>Haftalık yoklama</strong><small>Yeni yanıt yok.</small></span></div> : (
        <div className="serit">
          <span><strong>{l.okunmamis ? `${l.okunmamis} yeni yoklama yanıtı` : 'Hepsini okudun'}</strong>{l.okunmamis > 0 && l.okunmamis < veri.yoklamalar.length && <small>{veri.yoklamalar.length - l.okunmamis} yanıt okundu</small>}</span>
          <Bag className="kucuk" onClick={() => ac({ tur: 'yoklama' })}>{l.okunmamis ? 'Oku' : 'Yeniden oku'}</Bag>
        </div>
      )}

      <div className="serit sakin">
        <span>{veri.izin && <strong>{veri.izin === 'bugun' ? 'Bugün' : 'Bu hafta'} izinlisin</strong>}<small>{veri.izin ? 'Yoklama kartları kapandı. Öğrenciler izinli olduğunu görüyor.' : 'Yanıtları okuyamayacağın gün yoklama açılmaz.'}</small></span>
        <Bag className="kucuk" onClick={() => (g.cevrimdisi ? bildir('Bunun için internet gerekiyor.') : veri.izin ? izniKaldir() : ac({ tur: 'izin' }))}>{veri.izin ? 'İzni kaldır' : 'İzinliyim'}</Bag>
      </div>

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
      {veri.toplu.length > 0 && (
        <div className="serit">
          <span><strong>Toplu işler: {veri.toplu.reduce((n, t) => n + t.n, 0)}</strong><small>{veri.toplu.map((t) => `${t.n} ${t.ad}`).join(', ')}{veri.topluEnEski && `. En eskisi: ${veri.topluEnEski}`}</small></span>
          <Bag className="kucuk" aria-label="Toplu işleri aç" onClick={() => git('toplu')}>Aç</Bag>
        </div>
      )}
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
