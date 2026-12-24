import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { kalici } from '../ortak/depo';
import { kucuk, saate, yonelme } from '../ortak/metin';
import { git } from '../ortak/yol';
import { Bag, Dugme } from '../ortak/parcalar';
import { DENEME, servis, type MesajEki, type Yazisma as Kayit } from '../servis';
import {
  anYazisi, aramaSozu, ayniGun, bekleyenler, durumYazisi, duzeltilir, gorusmeIster, gorusmeYazisi, gunBasligi, gunYazisi,
  kalanYazisi, kisi, kisiye, okunmamisVar, saatYazisi, sonAn, sorumHali,
} from './mantik';
import { mesajKimligi, useMesajlar, type MesajKuyrugu } from './MesajSaglayici';
import { ACIL_OGRENCI, ACIL_VELI, BASLANGICLAR, GIZLILIK, GORUSME_KOC } from './metinler';
import { MesajPenceresi, type MesajAcik } from './Pencereler';

export type Rol = 'ogrenci' | 'veli' | 'koc';

interface Not {
  etiket?: string;
  yazi: string;
  dugme?: string;
  sec?: () => void;
}

/** Gitmeyi bekleyen işler. Her birinin kendi "Vazgeç"i vardır. */
export function Gidenler({ bildir }: { bildir: (m: string) => void }) {
  const k = useMesajlar();
  const ad = (is: MesajKuyrugu) => {
    if (is.tur === 'duyuru') return `Duyuru ${k.veri?.alicilar?.[is.kime][is.grup]} ${is.kime === 'veli' ? 'veliye' : 'öğrenciye'} gidiyor.`;
    const y = k.veri?.yazismalar.find((x) => x.id === is.yazisma);
    if (is.tur === 'gerekmez') return 'Yanıt gerekmiyor dedin.';
    if (is.tur === 'gorustu') return `${y?.ogrenci} ile görüştün.`;
    if (is.tur !== 'gonder' || !y) return '';
    return `${k.ben === 'koc' ? kisiye(y) : y.veli ? yonelme(k.veri!.koc) : 'Koçuna'} gidiyor.`;
  };
  // Gidemeyen mesaj, yazışmada kendi satırında durur.
  return k.kuyruk
    .filter((is) => is.bitis && ad(is) && (is.tur !== 'gonder' || !k.gitmiyor))
    .map((is, i) => (
      <div role="status" className="giden" key={i}>
        <span>{ad(is)}{k.gitmiyor && ' Bağlanınca gidecek.'}</span>
        <Bag className="kucuk" onClick={() => vazgec(k, is, bildir)}>Vazgeç</Bag>
      </div>
    ));
}

function vazgec(k: ReturnType<typeof useMesajlar>, is: MesajKuyrugu, bildir: (m: string) => void) {
  if (!k.cikar((x) => x === is || JSON.stringify(x) === JSON.stringify(is))) return bildir('Az önce gitti, geri alınamadı.');
  if (is.tur === 'duyuru') k.taslakYaz('duyuru', () => ({ yazi: is.yazi }));
  if (is.tur === 'gerekmez' || is.tur === 'gorustu') return bildir('Geri alındı.');
  if (is.tur !== 'gonder' || is.gorusme) return bildir('Gitmedi.');
  // O sırada yazılan yeni yazı silinmez, vazgeçilen onun üstüne gelir.
  k.taslakYaz(is.yazisma, (t) => ({ yazi: is.yazi + (t.yazi ? '\n' + t.yazi : ''), ekler: [...(is.ekler ?? []), ...t.ekler].slice(0, k.veri?.ayar.ekSayisi) }));
  bildir(k.veri?.yazismalar.find((y) => y.id === is.yazisma)?.veli && k.ben !== 'koc' ? 'Gitmedi. Yazınız duruyor.' : 'Gitmedi. Yazın duruyor.');
}

/** Tek yazışma: başlık, mesajlar ve yazı alanı. Üç rol de bunu kullanır. */
export function Yazisma({ rol, yazisma: y, geri, ust, bildir, bildirim, gec }: {
  rol: Rol;
  yazisma: Kayit;
  geri?: () => void;
  /** Başlığın üstünde: velinin çocuk seçimi. */
  ust?: ReactNode;
  bildir: (m: string) => void;
  bildirim: ReactNode;
  /** Koçun başka yazışmaya geçişi. */
  gec?: (id: string) => void;
}) {
  const k = useMesajlar();
  const { veri: v, simdi, yaz } = k;
  const { ayar } = v!;
  const koc = rol === 'koc';
  const siz = rol === 'veli';
  const [ara, setAra] = useState<string | null>(null);
  const [acik, setAcik] = useState<MesajAcik | null>(null);
  const [oncekiler, setOncekiler] = useState(false);
  const [uyari, setUyari] = useState('');
  const ilkKez = 'mesaj-kim.' + rol;
  const [kim, setKim] = useState(() => !koc && !kalici.oku(ilkKez));
  const akis = useRef<HTMLDivElement>(null);
  const taslak = k.taslak(y.id);
  const isteniyor = gorusmeIster(y);
  const son = sonAn(ayar, y);

  useEffect(() => { if (!koc) kalici.yaz(ilkKez, 1); }, [koc, ilkKez]);
  // Yazışma açılınca okunmuş sayılır.
  const okunmamis = okunmamisVar(y, k.ben);
  useEffect(() => {
    if (okunmamis && document.visibilityState === 'visible') yaz({ tur: 'oku', yazisma: y.id, an: Date.now() });
  }, [okunmamis, y.id, yaz]);

  const sayi = y.mesajlar.length;
  // Son mesaj ve altındaki düğmeler hep görünür; açılan gizlilik yazısı da, yanıt bekleyen çağrı yoksa.
  const cagri = rol === 'ogrenci' && !!y.gorus && !y.gorusYanit;
  const alta = () => {
    const e = akis.current;
    const son = e?.querySelector<HTMLElement>('.mesaj-satiri:not(:has(~ .mesaj-satiri))');
    if (e) e.scrollTop = kim && !cagri ? e.scrollHeight : Math.min(e.scrollHeight, son ? son.offsetTop - e.offsetTop - 12 : 0);
  };
  const altaRef = useRef(alta);
  altaRef.current = alta;
  useLayoutEffect(() => altaRef.current(), [y.id, sayi, ara === null, kim, cagri]);
  // Klavye açılınca son mesaj yazı alanının arkasında kalmasın.
  useEffect(() => {
    const o = new ResizeObserver(() => altaRef.current());
    o.observe(akis.current!);
    return () => o.disconnect();
  }, []);

  const randevu = () => git(siz ? 'randevu' : 'gorusme');
  const gonder = (yazi: string, ek: { ekler?: MesajEki[]; sorum?: string; gorusme?: boolean } = {}) => yaz({ tur: 'gonder', yazisma: y.id, id: mesajKimligi(), an: Date.now(), yazi, ...ek }, true);
  function gonderTaslak() {
    const yazi = taslak.yazi.trim();
    const bos = /\[([^\]]+)\]/.exec(yazi);
    if (koc && bos) return setUyari(`[${bos[1]}] boş kaldı.`);
    if (!yazi && !taslak.ekler.length) return setUyari(siz ? 'Önce mesajınızı yazın.' : 'Önce mesajını yaz.');
    gonder(yazi, taslak.ekler.length ? { ekler: taslak.ekler } : {});
    k.taslakYaz(y.id, () => ({ yazi: '', ekler: [] }));
    setUyari('');
  }

  const notlar: Not[] = [];
  if (koc && isteniyor) notlar.push({ etiket: gorusmeYazisi(ayar, y, simdi), yazi: GORUSME_KOC, dugme: 'Ara', sec: () => setAcik({ tur: 'ara', id: y.id }) });
  if (rol === 'ogrenci' && y.konus) {
    const soz = aramaSozu(ayar, y.konus);
    notlar.push({ yazi: y.ulasilamadi ? 'Koçun aradı, ulaşamadı. Yeniden arayacak.' : soz < simdi ? 'Arama gecikti. Koçuna hatırlattık.' : `Koçuna haber verdik. En geç ${gunYazisi(soz, simdi)} ${saate(saatYazisi(soz))} kadar arayacak.` });
  }
  if (k.gitmiyor) notlar.push({ yazi: siz ? 'İnternet yok. Yazdıklarınız bağlanınca gidecek.' : 'İnternet yok. Yazdıkların bağlanınca gidecek.' });
  if (rol === 'ogrenci' && y.gorusme) notlar.push({ yazi: `Bugün ${y.gorusme} görüşmen var. Bunu orada da sorabilirsin.` });
  if (v!.duyuru && siz)
    notlar.push({ etiket: 'Duyuru · velilere', yazi: v!.duyuru, dugme: 'Bu duyuru hakkında yazın', sec: () => k.taslakYaz(y.id, (t) => (t.yazi.startsWith('Duyuru hakkında:') ? {} : { yazi: 'Duyuru hakkında: ' + t.yazi })) });
  else if (v!.duyuru && !koc) notlar.push({ yazi: 'Duyuru: ' + v!.duyuru });
  const [sabit, ...diger] = notlar;

  const aranan = ara === null ? '' : kucuk(ara);
  const gorunen = y.mesajlar.map((m, i) => ({ m, i })).filter(({ m }) => !aranan || (!m.geri && kucuk(m.yazi).includes(aranan)));
  const sonYanit = y.mesajlar.findLast((m) => m.kim === 'koc' && !m.geri && !m.gidiyor);
  const gizlilik = koc ? null : GIZLILIK[siz ? 'veli' : 'ogrenci'];

  return (
    <div className={`yazisma ${koc ? (y.veli ? 'veliyle' : 'ogrenciyle') : ''}`}>
      <header>
        <div>
          {ust}
          <div className="iki-uc">
            <div>
              {geri && <Bag className="kucuk duz geri" onClick={geri}><span aria-hidden="true">‹ </span>Geri</Bag>}
              <h1>{koc ? kisi(y) : siz ? 'Mesajlar' : 'Koçunla mesajların'}</h1>
            </div>
            <button type="button" className="ara" aria-label="Mesajlarda ara" aria-expanded={ara !== null} onClick={() => setAra(ara === null ? '' : null)}>
              <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d="M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM15.5 15.5L20 20" /></svg>
            </button>
          </div>
          {koc ? (
            <p><strong>{y.sinif} · {isteniyor ? (y.konus ? 'İsteği: ' + anYazisi(y.konus, simdi) : 'Bugün görüşeceksin') : son ? kalanYazisi(son, simdi) : 'Yanıt bekleyen mesaj yok'}</strong></p>
          ) : (
            <>
              {siz && <p><strong>{y.ogrenci} hakkında yazıyorsunuz</strong></p>}
              <p><strong>{v!.koc}{sonYanit && ` · Son yanıtı: ${anYazisi(sonYanit.an, simdi)}`}</strong></p>
              <p className="soz">Hafta içi {saatSinir(ayar.acilis)}-{saatSinir(ayar.kapanis)}, 24 saat içinde yanıtlar. Hafta sonu ve tatil sayılmaz.</p>
            </>
          )}
          {ara !== null && <input type="search" autoFocus autoComplete="off" aria-label="Mesajlarda ara" placeholder="Mesajlarda ara" value={ara} onChange={(e) => setAra(e.target.value)} />}
          {ara === null && !(koc && (y.veli || isteniyor)) && (
            <div className="yazisma-isleri">
              {rol === 'ogrenci' && <Dugme bos onClick={() => setAcik({ tur: 'konus', bitti: !!y.konus })}>Koçumla konuşmak istiyorum</Dugme>}
              {koc ? <Dugme bos onClick={() => setAcik({ tur: 'gorus' })}>Bugün görüşeceğim</Dugme> : <Dugme bos onClick={randevu}>{siz ? 'Randevu alın' : 'Görüşme al'}</Dugme>}
            </div>
          )}
        </div>
      </header>

      {sabit && ara === null && <div className="sabit"><NotYazisi not={sabit} /></div>}
      <div className="akis" ref={akis}>
        <div>
          {ara === null && diger.map((n) => <section className="kutu" key={n.yazi}><NotYazisi not={n} /></section>)}
          {!sayi && <h2>{koc ? 'Henüz mesaj yok.' : siz ? 'Henüz mesaj yok. Aklınıza takılanı yazın.' : 'Henüz mesaj yok. Aklına takılanı yaz.'}</h2>}
          {sayi > 0 && !gorunen.length && <p>Bu kelimeyle mesaj bulunamadı.</p>}
          {gorunen.map(({ m, i }, sira) => (
            <MesajSatiri
              key={m.id}
              rol={rol}
              y={y}
              sira={i}
              gun={!sira || !ayniGun(gorunen[sira - 1].m.an, m.an) ? gunBasligi(m.an, simdi) : ''}
              ac={setAcik}
              oncekiler={oncekiler}
              setOncekiler={setOncekiler}
              randevu={randevu}
              gorusYanit={(yazi) => gonder(yazi, { gorusme: true })}
              vazgec={() => {
                const is = k.kuyruk.find((x) => x.tur === 'gonder' && x.id === m.id);
                if (is) vazgec(k, is, bildir);
              }}
            />
          ))}
          {gizlilik && ara === null && (
            <section className="gizlilik">
              <p>{gizlilik.yazi}</p>
              <Bag className="kucuk" aria-expanded={kim} onClick={() => setKim(!kim)}>{kim ? 'Kapat' : gizlilik.dugme}</Bag>
              {kim && <p>{gizlilik.ek}</p>}
            </section>
          )}
        </div>
      </div>

      {ara === null && (
        <footer>
          {!koc && (
            <div className="acil"><p>{siz ? ACIL_VELI : ACIL_OGRENCI} {!siz && <Bag className="kucuk" onClick={() => setAcik({ tur: 'yalniz' })}>Yalnızım</Bag>}</p></div>
          )}
          <Gidenler bildir={bildir} />
          <form noValidate onSubmit={(e) => { e.preventDefault(); gonderTaslak(); }}>
            {rol === 'ogrenci' && !sayi && !taslak.yazi && !taslak.ekler.length && (
              <div className="cipler">{BASLANGICLAR.map(([ad, yazi]) => <button type="button" key={ad} onClick={() => k.taslakYaz(y.id, () => ({ yazi }))}>{ad}</button>)}</div>
            )}
            {koc && (
              <>
                <p><strong>Alıcı: {kisi(y)}</strong></p>
                <p className="soluk">{y.veli ? 'Öğrencinin sana söylediğini ona sormadan taşıma.' : 'Bu yazıyı veli görmez.'}</p>
                <div className="yazi-araclari">
                  <Bag className="kucuk" onClick={() => setAcik({ tur: 'sablon' })}>Şablon</Bag>
                  <Bag className="kucuk" onClick={() => setAcik({ tur: 'ek' })}>Dosya ekle</Bag>
                </div>
              </>
            )}
            {taslak.ekler.map((e) => (
              <div className="ek iki-uc" key={e.id}>
                <span>{e.ad} · {boyut(e.boyut)}</span>
                <Bag className="kucuk" onClick={() => k.taslakYaz(y.id, (t) => ({ ekler: t.ekler.filter((x) => x.id !== e.id) }))}>Kaldır</Bag>
              </div>
            ))}
            <div className="yazi-alani">
              {!koc && (
                <button type="button" aria-label="Dosya ekle" onClick={() => setAcik({ tur: 'ek' })}>
                  <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 11.5l-8 8a5 5 0 0 1-7-7l8.5-8.5a3.4 3.4 0 0 1 4.8 4.8L10 17a1.7 1.7 0 0 1-2.4-2.4l7.4-7.4" /></svg>
                </button>
              )}
              <textarea
                rows={koc ? 2 : 1}
                maxLength={2000}
                aria-label={siz ? 'Mesajınızı yazın' : 'Mesajını yaz'}
                placeholder={siz ? 'Mesajınızı yazın' : 'Mesajını yaz'}
                value={taslak.yazi}
                onChange={(e) => { const yazi = e.target.value; setUyari(''); k.taslakYaz(y.id, () => ({ yazi })); }}
              />
              {!koc && <Dugme type="submit">Gönder</Dugme>}
            </div>
            <p role="status" className="dikkat" hidden={!uyari}>{uyari}</p>
            {koc && (
              <div className="yan-yana koc-gonder">
                {!!son && <Dugme bos onClick={() => yaz({ tur: 'gerekmez', yazisma: y.id, idler: bekleyenler(y).map((m) => m.id) }, true)}>Yanıt gerekmiyor</Dugme>}
                <Dugme type="submit">{y.veli ? 'Veliye' : yonelme(y.ogrenci)} gönder</Dugme>
              </div>
            )}
          </form>
        </footer>
      )}

      {acik ? <MesajPenceresi key={acik.tur} acik={acik} rol={rol} y={y} gonder={gonder} kapat={() => setAcik(null)} setAcik={setAcik} gec={gec} bildir={bildir} bildirim={bildirim} /> : bildirim}
    </div>
  );
}

const saatSinir = (s: number) => String(s).padStart(2, '0') + '.00';
export const boyut = (b: number) => (b < 100_000 ? `${Math.max(1, Math.round(b / 1000))} KB` : `${(b / 1_000_000).toFixed(1).replace('.', ',')} MB`);

const NotYazisi = ({ not: n }: { not: Not }) => (
  <div>
    <p>{n.etiket && <strong>{n.etiket}</strong>}{n.yazi}</p>
    {n.dugme && <Bag className="kucuk" onClick={n.sec}>{n.dugme}</Bag>}
  </div>
);

const SAAT_YANITLARI = ['Şimdi ara', 'Saat seç', 'Yüz yüze konuşalım'];

function MesajSatiri({ rol, y, sira, gun, ac, oncekiler, setOncekiler, randevu, gorusYanit, vazgec }: {
  rol: Rol;
  y: Kayit;
  sira: number;
  gun: string;
  ac: (a: MesajAcik) => void;
  /** Koç, son mesajından öncekileri de geri çekebilir. */
  oncekiler: boolean;
  setOncekiler: (a: boolean) => void;
  randevu: () => void;
  gorusYanit: (yazi: string) => void;
  vazgec: () => void;
}) {
  const { veri: v, ben, simdi, gitmiyor } = useMesajlar();
  const { ayar } = v!;
  const [ilk, setIlk] = useState(false);
  const m = y.mesajlar[sira];
  const koc = rol === 'koc';
  const benim = m.kim === ben;
  const benimSon = y.mesajlar.findLast((x) => x.kim === ben && !x.geri && !x.gidiyor);

  let durum: { metin: string; gecikti?: boolean } = { metin: '' };
  const isler: [string, () => void][] = [];
  if (m.gidiyor) {
    if (gitmiyor) {
      durum = { metin: 'Gönderilmedi, bağlanınca gidecek', gecikti: true };
      isler.push(['Göndermekten vazgeç', vazgec]);
    }
  } else if (!m.geri) {
    if (benim && !koc) durum = durumYazisi(ayar, y, m, simdi, v!.koc);
    else if (benim && m === benimSon) durum = { metin: m.okundu ? `Okundu, ${ayniGun(m.okundu, simdi) ? saatYazisi(m.okundu) : anYazisi(m.okundu, simdi)}` : 'Okunmadı' };
    const gorusme: [string, () => void] = [rol === 'veli' ? 'Randevu alın' : 'Görüşme al', randevu];
    const sorum = koc ? 'yok' : sorumHali(y, sira);
    if (durum.gecikti || sorum === 'gorusme') isler.push(gorusme);
    if (sorum === 'sor') isler.push(['Sorum yanıtlanmadı', () => ac({ tur: 'sorum', id: m.id })]);
    if (benim && duzeltilir(ayar, m, simdi)) isler.push(['Düzelt', () => ac({ tur: 'duzelt', mesaj: m })]);
    if (m.ilk) isler.push([ilk ? 'İlk hâlini gizle' : 'İlk hâlini gör', () => setIlk(!ilk)]);
    if (koc && benim && (m === benimSon || oncekiler)) isler.push(['Yanlış kişiye gitti', () => ac({ tur: 'yanlis', mesaj: m })]);
    if (koc && m === benimSon && y.mesajlar.some((x) => x.kim === 'koc' && x !== m && !x.geri && !x.gidiyor)) isler.push([oncekiler ? 'Öncekileri gizle' : 'Önceki bir mesaj', () => setOncekiler(!oncekiler)]);
  }
  const cagri = rol === 'ogrenci' && m.gorusme && !benim && !m.geri && y.gorus && !y.gorusYanit;

  return (
    <div className={benim ? 'mesaj-satiri benim' : 'mesaj-satiri'}>
      {gun && <p className="gun-basligi">{gun}</p>}
      <div className={m.geri ? 'balon geri-cekildi' : 'balon'}>
        {m.sorum && <p className="ust">Sorum yanıtlanmadı</p>}
        {!m.geri && m.ekler?.map((e) => <Ek key={e.id} ek={e} />)}
        {(m.geri || m.yazi) && <p>{m.geri ? 'Bu mesaj geri çekildi.' : m.yazi}</p>}
        <p className="saat">{saatYazisi(m.an)}{m.ilk && !m.geri && ' · düzenlendi'}</p>
        {ilk && !m.geri && <p className="ilk"><strong>İlk hâli:</strong> {m.ilk}</p>}
      </div>
      {durum.metin && <p className={durum.gecikti ? 'dikkat' : 'soluk'}>{durum.metin}</p>}
      {cagri && <div className="cagri">{SAAT_YANITLARI.map((ad) => <Dugme bos key={ad} onClick={() => (ad === 'Saat seç' ? ac({ tur: 'saat' }) : gorusYanit(ad + '.'))}>{ad}</Dugme>)}</div>}
      {isler.length > 0 && <div className="mesaj-isleri">{isler.map(([ad, sec]) => <Bag className="kucuk" key={ad} onClick={sec}>{ad}</Bag>)}</div>}
    </div>
  );
}

function Ek({ ek: e }: { ek: MesajEki }) {
  const { hesap } = useMesajlar();
  const [adres, setAdres] = useState<string | null>();
  const [deneme, setDeneme] = useState(0);
  const { id } = e;
  useEffect(() => {
    let acik = true;
    servis.mesajEkiAc(hesap, id).then((a) => acik && setAdres(a), () => acik && setAdres(undefined));
    return () => { acik = false; };
  }, [hesap, id, deneme]);
  const yazi = `${e.ad} · ${boyut(e.boyut)}`;
  if (DENEME) return <div className="mesaj-eki">{e.foto && <OrnekFoto />}<p>{yazi}</p></div>;
  if (adres === null) return <div className="mesaj-eki"><p>{e.ad} · Dosya artık yok</p></div>;
  return (
    <div className="mesaj-eki">
      {adres ? (
        <a href={adres} target="_blank" rel="noreferrer">
          {e.foto && <img src={adres} alt="Fotoğraf" loading="lazy" onError={() => setAdres(undefined)} />}
          {yazi}
        </a>
      ) : <Bag className="kucuk" onClick={() => setDeneme(deneme + 1)}>{yazi} · Aç</Bag>}
    </div>
  );
}

/** Deneme sürümünde dosyanın içi yoktur, yerine örnek resim çizilir. */
const OrnekFoto = () => (
  <svg role="img" aria-label="Fotoğraf" viewBox="0 0 190 112">
    <rect width="190" height="112" fill="#b9a78c" /><path d="M14 10L178 4 184 112H10z" fill="#fff" />
    <path d="M28 24L166 19M28 35L168 30M28 46L120 43" stroke="#7b8d93" strokeWidth="4" strokeLinecap="round" />
    <path d="M44 64L128 61M44 78L140 75M44 92L112 90" stroke="#a9b7bb" strokeWidth="4" strokeLinecap="round" />
  </svg>
);
