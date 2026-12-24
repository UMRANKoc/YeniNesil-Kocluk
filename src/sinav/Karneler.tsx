import { useEffect, useRef, useState } from 'react';
import { useGenis } from '../koc/Cerceve';
import { useKilit } from '../koc/Kilit';
import { KocDuzeni } from '../koc/KocDuzeni';
import { sayiIyelik } from '../ortak/metin';
import { netYaz, toplamNet } from '../ortak/net';
import type { Oturum } from '../ortak/oturum';
import { Bag, Dugme, useBildirim } from '../ortak/parcalar';
import { bugunTarihi, gunEkle, kisaTarih } from '../ortak/tarih';
import { git } from '../ortak/yol';
import { DENEME, type KarneDosyasi, type KarneSayfasi, type KocKarneVerisi } from '../servis';
import { bilgisiEksik, dosyaBitti, kayitliMi, konusuzKazanimlar, sayfaDersleri, sayfaDurumu, sorunluDersler } from './karne';
import { KarnePenceresi, type KarneAcik } from './KarnePencereleri';
import { acilisYazisi } from './mantik';
import { useKarneler } from './useKarneler';

const EN_BUYUK = 100 * 1024 * 1024;

export const kisiAdi = (v: KocKarneVerisi, s: KarneSayfasi) => {
  const k = v.ogrenciler.find((x) => x.id === s.kisi);
  return k ? `${k.ad}, ${k.sinif}` : s.yazan.replace(' · ', ', ');
};

/** Karar bekleyen sayfalar, dosyadaki sırayla. Ayrılanlar en sonda durur. */
export const bekleyenler = (v: KocKarneVerisi, d: KarneDosyasi) =>
  d.sayfalar.filter((s) => sayfaDurumu(v, s) !== 'hazir').sort((a, b) => Number(!!a.ayrildi) - Number(!!b.ayrildi));

function bekleme(v: KocKarneVerisi, s: KarneSayfasi) {
  if (s.istendi) return 'Öğrenciden istendi, yüklemesi bekleniyor';
  const durum = sayfaDurumu(v, s);
  if (durum === 'ayrildi') return 'Sen ayırdın, kaydedilmedi';
  if (durum === 'kisi') return s.neden ?? 'Kimin olduğu belli değil';
  if (durum === 'elle') return 'Sayfa okunamadı';
  if (durum === 'iki') return 'Bu denemenin başka bir karnesi kayıtlı';
  const dersler = sorunluDersler(v, s);
  return dersler.length ? `${dersler.join(', ')} neti karneyle tutmuyor` : 'Toplam net karneyle tutmuyor';
}

/** Son Kaydet'ten sonra velinin göreceği an. */
export const veliSaati = (v: KocKarneVerisi, kayit: string) => acilisYazisi(v, { kayit }, Date.now());

export function Karneler({ oturum }: { oturum: Oturum }) {
  const [bildirim, bildir] = useBildirim();
  const k = useKarneler(oturum, bildir);
  const { veri: v, yaz } = k;
  const [acik, setAcik] = useState<KarneAcik | null>(null);
  const kilit = useKilit(oturum);
  const d = v?.dosya;
  const okunuyor = !!v?.okuma;
  useEffect(() => void document.querySelector('.koc main')?.scrollTo(0, 0), [okunuyor]);
  if (kilit) return kilit;

  const ac = (a: KarneAcik) => {
    bildir('');
    setAcik(a);
  };
  const yeni = v && d && !bilgisiEksik(d) ? d.sayfalar.filter((s) => sayfaDurumu(v, s) === 'hazir' && !kayitliMi(d, s.id)).length : 0;
  const alt = yeni > 0 && (
    <Dugme kapali={k.mesgul || k.cevrimdisi} onClick={() => yaz({ tur: 'kaydet' }, () => { setAcik(null); bildir(`${yeni} karne kaydedildi.`); })}>
      {k.mesgul ? 'Kaydediliyor…' : `${yeni} karneyi kaydet`}
    </Dugme>
  );
  // Karar isteyen itiraz varsa öğrencilerden gelenler üstte durur.
  const itiraz = v?.notlar.some((n) => n.itiraz);
  const notlar = v && <Notlar v={v} ac={ac} bakti={(id) => yaz({ tur: 'not', id })} kapali={k.mesgul} />;
  return (
    <KocDuzeni
      bolum="Öğrenciler"
      pencere={v && acik && <KarnePenceresi k={k} v={v} acik={acik} ac={setAcik} bildir={bildir} bildirim={bildirim} />}
      bosYan={d ? 'Bir karneye bas, burada açılsın. Liste yerinde kalır.' : 'Yüklediğin karneler solda çıkar, kararını burada verirsin.'}
      alt={alt || undefined}
      bildirim={bildirim}
    >
      <header>
        <p>Denemeler</p>
        <h1>{v?.okuma ? 'Karneler okunuyor…' : d ? `${d.sayfalar.length} karne bulundu` : 'Karneleri yükle'}</h1>
      </header>
      {k.cevrimdisi && v && <p className="uyari">İnternet yok. Karar vermek ve kaydetmek için bağlan.</p>}
      {!v && !k.hata && (
        <>
          <p role="status" className="satir"><strong>Karneler geliyor…</strong></p>
          <div aria-hidden="true" className="iskelet" />
          <div aria-hidden="true" className="iskelet" />
        </>
      )}
      {!v && k.hata && (
        <section className="bilgi">
          <h2>Şu{'\u00a0'}an açamadık.</h2>
          <p>{k.cevrimdisi ? 'İnternet yok. Bağlanınca açılır.' : 'Karnelerin duruyor.'}</p>
          <Dugme onClick={k.yenile}>Yeniden dene</Dugme>
        </section>
      )}
      {v?.okuma && (
        <section role="status" className="bolum">
          <p><strong>{v.okuma.toplam} karnenin {sayiIyelik(v.okuma.okunan)} okundu.</strong></p>
          <div aria-hidden="true" className="ilerleme"><i style={{ width: `${(v.okuma.okunan / v.okuma.toplam) * 100}%` }} /></div>
          <p className="soluk">Çıkabilirsin, sonuç burada durur.</p>
        </section>
      )}
      {v && !v.okuma && (
        <>
          {itiraz && notlar}
          {d && bilgisiEksik(d) && <Bilgi v={v} s={bilgisiEksik(d)!} kapali={k.mesgul || k.cevrimdisi} yaz={(b) => yaz({ tur: 'bilgi', ...b }, () => bildir('Yazıldı.'))} />}
          {d ? <Sonuc v={v} d={d} acik={acik} ac={ac} kapat={() => ac({ tur: 'bitir' })} />
            : v.kapali ? <section className="bilgi"><h2>Karne yükleme kapalı.</h2><p>Yönetici açınca buradan yüklersin. Öğrenciler denemelerini elle girebilir.</p></section>
            : <Yukle v={v} yukle={k.yukle} mesgul={k.mesgul} kapali={k.mesgul || k.cevrimdisi} />}
          {!itiraz && notlar}
        </>
      )}
      <Bag className="kucuk duz geri" onClick={() => git('')}><span aria-hidden="true">‹ </span>Bugün</Bag>
    </KocDuzeni>
  );
}

/** Karnelerde yazmayan yayın, ad ya da tarih. Bütün dosya için bir kez sorulur. */
function Bilgi({ v, s, kapali, yaz }: { v: KocKarneVerisi; s: KarneSayfasi; kapali: boolean; yaz: (b: { yayin: string; ad: string; tarih: string }) => void }) {
  const [b, setB] = useState({ yayin: s.okunan.yayin, ad: s.okunan.ad, tarih: s.okunan.tarih });
  const tam = b.yayin.trim() && b.ad.trim() && b.tarih && b.tarih <= v.tarih;
  return (
    <form className="kutu bolum" onSubmit={(e) => { e.preventDefault(); if (tam && !kapali) yaz({ ...b, yayin: b.yayin.trim(), ad: b.ad.trim() }); }}>
      <h2>Bu hangi deneme?</h2>
      <p>Karnelerde yazmıyor. Bir kez yaz, hepsine işleriz.</p>
      <label className="yazi">Yayın ya da kurum<input autoComplete="off" maxLength={120} value={b.yayin} onChange={(e) => setB({ ...b, yayin: e.target.value })} /></label>
      <label className="yazi">Denemenin adı<input autoComplete="off" maxLength={120} value={b.ad} onChange={(e) => setB({ ...b, ad: e.target.value })} /></label>
      <label className="yazi">Tarih<input type="date" max={v.tarih} value={b.tarih} onChange={(e) => setB({ ...b, tarih: e.target.value })} /></label>
      <Dugme type="submit" kapali={kapali || !tam}>Hepsine yaz</Dugme>
    </form>
  );
}

function Yukle({ v, yukle, kapali, mesgul }: { v: KocKarneVerisi; yukle: (l: File[]) => void; kapali: boolean; mesgul: boolean }) {
  const secici = useRef<HTMLInputElement>(null);
  const [uyari, setUyari] = useState('');
  const [ustunde, setUstunde] = useState(false);
  const genis = useGenis();
  const geldi = (l: File[]) => {
    if (!l.length || kapali) return;
    if (l.some((f) => !/\.pdf$/i.test(f.name))) return setUyari('Yalnız PDF yükleyebilirsin.');
    if (l.reduce((t, f) => t + f.size, 0) > EN_BUYUK) return setUyari('Dosyalar çok büyük. Hepsi birlikte en çok 100 MB olabilir.');
    setUyari('');
    yukle(l);
  };
  return (
    <>
      {v.okunamadi && <p role="alert" className="uyari">Bu dosyada deneme sonucu bulamadık. Başka bir dosya seçmiş olabilirsin. Hiçbir şey kaydetmedik.</p>}
      {uyari && <p role="alert" className="uyari">{uyari}</p>}
      <p>Kurumun gönderdiği PDF'i seç. İçinde bütün sınıf olabilir. Karneleri öğrencilere site dağıtır.</p>
      <section
        className={ustunde ? 'kutu bolum birak ustunde' : 'kutu bolum birak'}
        onDragOver={(e) => { e.preventDefault(); setUstunde(true); }}
        onDragLeave={() => setUstunde(false)}
        onDrop={(e) => { e.preventDefault(); setUstunde(false); geldi([...e.dataTransfer.files]); }}
      >
        <p><strong>{genis ? 'Dosyaları buraya sürükle ya da seç.' : 'Birden çok dosya seçebilirsin.'}</strong></p>
        <input ref={secici} type="file" hidden multiple accept="application/pdf,.pdf" onChange={(e) => { geldi([...(e.target.files ?? [])]); e.target.value = ''; }} />
        <Dugme kapali={kapali} onClick={() => !kapali && secici.current?.click()}>{mesgul ? 'Okunuyor…' : 'PDF seç'}</Dugme>
      </section>
      <p className="soluk">Dosya bu cihazda okunur, bize gönderilmez. TC kimlik no ve sıralama alınmaz. Kaydetmediğin karneler {v.dosyaGun} günde silinir.</p>
      {DENEME && <p className="soluk">Deneme sürümünde dosyan okunmaz, 32 uydurma karne gelir.</p>}
    </>
  );
}

function Sonuc({ v, d, acik, ac, kapat }: { v: KocKarneVerisi; d: KarneDosyasi; acik: KarneAcik | null; ac: (a: KarneAcik) => void; kapat: () => void }) {
  const [liste, setListe] = useState(false);
  const bekleyen = bekleyenler(v, d);
  const hazir = d.sayfalar.filter((s) => sayfaDurumu(v, s) === 'hazir');
  const kayitli = d.kayitlar.reduce((t, x) => t + x.sayfalar.length, 0);
  const son = d.kayitlar.at(-1);
  const kazanimlar = konusuzKazanimlar(v);
  const { ad, tarih } = d.sayfalar[0].okunan;
  const siniflar = [...new Set(v.ogrenciler.filter((o) => d.sayfalar.some((s) => s.kisi === o.id)).map((o) => o.sinif))].sort();
  const bitti = dosyaBitti(v, d);
  const geriOlur = son && Date.now() - Date.parse(son.an) < 86_400_000;
  return (
    <>
      <div>
        <p>{[ad, tarih && kisaTarih(tarih), siniflar.join(' ve ')].filter(Boolean).join(' · ')}. {kayitli ? (bekleyen.length ? `${bekleyen.length} karne kararını bekliyor.` : 'Bekleyen yok.') : `${sayiIyelik(hazir.length)} hazır${bekleyen.length ? `, ${sayiIyelik(bekleyen.length)} kararını bekliyor` : ''}.`}</p>
        <p className="soluk">{bitti ? 'Hepsi kaydedildi.' : `Kaydetmediklerin ${kisaTarih(gunEkle(bugunTarihi(new Date(d.yuklendi)), v.dosyaGun))} günü silinir.`}</p>
      </div>
      {son && (
        <section className="kutu bolum kaydedildi">
          <p><strong>{kayitli} karne kaydedildi.</strong></p>
          <p>Öğrenciler şimdi{d.kayitlar.length > 1 ? ' görüyor. Son kaydettiklerini' : ','} veliler {veliSaati(v, son.an)} görecek.</p>
          {geriOlur && <Bag className="kucuk" onClick={() => ac({ tur: 'geri' })}>{d.kayitlar.length > 1 ? `Son kaydı geri al (${son.sayfalar.length} karne)` : 'Geri al'}</Bag>}
        </section>
      )}
      {bekleyen.length > 0 && (
        <section className="liste">
          <h2>Kararını bekleyenler</h2>
          <div className="kisiler">
            {bekleyen.map((s) => (
              <button type="button" key={s.id} onClick={() => ac({ tur: 'sayfa', id: s.id })}>
                <span><strong>{kisiAdi(v, s)}</strong><small>{bekleme(v, s)}</small></span>
                <span className="ac">{acik?.tur === 'sayfa' && acik.id === s.id ? 'Açık' : s.ayrildi ? 'Bak' : 'Çöz'}</span>
              </button>
            ))}
          </div>
        </section>
      )}
      {kazanimlar.map((x) => {
        const bag = v.baglar[x.anahtar];
        return (
          <section className="kutu bolum" key={x.anahtar}>
            {bag === undefined
              ? <p><strong>1 kazanımın konusu belli değil.</strong> {x.kac} karnede var. Kaydı durdurmaz.</p>
              : <p>{bag ? `1 kazanımı “${bag}” konusuna bağladın.` : 'Konusu belli olmayan 1 kazanımı konuya bağlamadın.'}</p>}
            <Bag className="kucuk" onClick={() => ac({ tur: 'kazanim', anahtar: x.anahtar })}>{bag === undefined ? 'Konusunu seç' : 'Değiştir'}</Bag>
          </section>
        );
      })}
      {hazir.length > 0 && (
        <section className="kutu hazirlar">
          <button type="button" className="katlanan iki-uc" aria-expanded={liste} onClick={() => setListe(!liste)}><strong>{kayitli === hazir.length ? 'Kaydedilenler' : 'Hazır olanlar'} ({hazir.length})</strong><b>{liste ? 'Kapat' : 'Aç'}</b></button>
          {liste && [...hazir].sort((a, b) => kisiAdi(v, a).localeCompare(kisiAdi(v, b), 'tr')).map((s) => {
            const [kisi, sinif] = kisiAdi(v, s).split(', ');
            return (
              <button type="button" className="iki-uc" key={s.id} onClick={() => ac({ tur: 'sayfa', id: s.id })}>
                <span>{kisi} <span className="soluk">{sinif}{kayitliMi(d, s.id) ? '' : kayitli ? ' · Kaydedilmedi' : ''}</span></span>
                <span><b>{netYaz(toplamNet(v, sayfaDersleri(v, s)!))}</b> <span className="soluk">net ›</span></span>
              </button>
            );
          })}
        </section>
      )}
      <Dugme bos onClick={kapat}>Başka dosya yükle</Dugme>
    </>
  );
}

/** Öğrencilerin denemelerinden koça düşenler. İtiraz karar ister. */
function Notlar({ v, ac, bakti, kapali }: { v: KocKarneVerisi; ac: (a: KarneAcik) => void; bakti: (id: string) => void; kapali: boolean }) {
  if (!v.notlar.length) return null;
  const l = [...v.notlar].sort((a, b) => Number(!!b.itiraz) - Number(!!a.itiraz));
  return (
    <section className="liste">
      <h2>Öğrencilerden gelenler</h2>
      <div className="kutu notlar">
        {l.map((n) => (
          <div className="iki-uc" key={n.id}>
            <span><strong>{n.ad}</strong><small>{n.metin}</small></span>
            {n.itiraz ? <Bag className="kucuk" onClick={() => ac({ tur: 'itiraz', id: n.id })}>Karneye bak</Bag> : <Bag className="kucuk" disabled={kapali} onClick={() => bakti(n.id)}>Baktım</Bag>}
          </div>
        ))}
      </div>
    </section>
  );
}
