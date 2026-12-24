import { useState, type ReactNode } from 'react';
import { yonelme } from '../ortak/metin';
import { Bag, Dugme } from '../ortak/parcalar';
import { Pencere } from '../ortak/Pencere';
import { uzunTarih } from '../ortak/tarih';
import { DENEME, type Randevu, type RandevuIsi, type RandevuYeri } from '../servis';
import type { RandevuDefteri } from './useRandevu';

export const yeniKimlik = () => crypto.randomUUID();

export function Kart({ tur = '', ust, baslik, metin = [], children, baglar }: { tur?: '' | 'koyu' | 'sakin'; ust?: string; baslik?: string; metin?: (string | false | undefined)[]; children?: ReactNode; baglar?: ReactNode }) {
  return (
    <section className={'randevu ' + tur}>
      {ust && <p className="ust">{ust}</p>}
      {baslik && <h2>{baslik}</h2>}
      {metin.map((m) => m && <p key={m}>{m}</p>)}
      {children}
      {baglar && <div className="baglar">{baglar}</div>}
    </section>
  );
}

export function Bekleme({ defter: d, siz }: { defter: RandevuDefteri; siz?: boolean }) {
  if (d.hata)
    return (
      <section className="bilgi">
        <h2>Randevular açılmadı.</h2>
        <p>{d.cevrimdisi ? 'İnternet yok. Bağlanınca açılır.' : siz ? 'Randevularınız duruyor.' : 'Randevuların duruyor.'}</p>
        <Dugme onClick={d.yenile}>{siz ? 'Yeniden deneyin' : 'Yeniden dene'}</Dugme>
      </section>
    );
  return (
    <>
      <p role="status" className="satir"><strong>Randevular geliyor…</strong></p>
      <div aria-hidden="true" className="iskelet kart" />
      <div aria-hidden="true" className="iskelet" />
      <div aria-hidden="true" className="iskelet" />
    </>
  );
}

/** Pencerelerin ortak işi: sunucu "oldu" demeden pencere kapanmaz, "hazır" yazmaz. */
export function useRandevuIsi(d: RandevuDefteri, kapat: () => void, bildir: (m: string, geri?: () => void) => void, siz = false) {
  const [uyari, setUyari] = useState('');
  const gitmedi = d.cevrimdisi
    ? 'Bunun için internet gerekiyor. Hiçbir şey değişmedi.'
    : siz ? 'Şu an yapılamadı. Biraz sonra yeniden deneyin.' : 'Şu an yapılamadı. Biraz sonra yeniden dene.';
  const doldu = siz ? 'Bu saat az önce doldu. Başka saat seçin.' : 'Bu saat az önce doldu. Başka saat seç.';
  /** pencere: hata pencerede yazar. Değilse alttaki bildirimde. */
  const islet = async (is: RandevuIsi, tamam: string, { pencere = true, geri, kapildi = doldu, sonra }: { pencere?: boolean; geri?: () => void; kapildi?: string; sonra?: () => void } = {}) => {
    if (d.mesgul) return;
    setUyari('');
    const s = await d.yap(is);
    if (s === 'oldu') {
      kapat();
      if (tamam) bildir(tamam, geri);
      sonra?.();
    } else {
      const m = s === 'kapildi' ? kapildi : gitmedi;
      if (pencere) setUyari(m);
      else bildir(m);
    }
  };
  return { uyari, setUyari, islet, gitmedi };
}

export const Uyari = ({ children }: { children: string }) => <p role="alert" className="dikkat" hidden={!children}>{children}</p>;

/** Boş saatlerden biri seçilir. */
export function SaatSecenekleri({ yerler, alt, secim, sec }: { yerler: RandevuYeri[]; alt: string; secim: string; sec: (id: string) => void }) {
  return (
    <div role="radiogroup" aria-labelledby="pencere-baslik">
      {yerler.map((y) => (
        <label className="secim" key={y.id}>
          <input type="radio" name="saat" checked={secim === y.id} onChange={() => sec(y.id)} />
          <span><strong>{uzunTarih(y.tarih)} {y.saat}</strong><small>{alt}</small></span>
        </label>
      ))}
    </div>
  );
}

export function SaatPenceresi({ ust, baslik, metin, yerler, alt, dugme, ilk = '', uyari = '', mesgul, sec, kapat, siz, altYazi, children }: {
  ust?: string;
  baslik: string;
  metin?: string;
  yerler: RandevuYeri[];
  alt: string;
  dugme: string;
  ilk?: string;
  uyari?: string;
  mesgul?: boolean;
  sec: (id: string) => void;
  kapat: () => void;
  siz?: boolean;
  altYazi?: ReactNode;
  children?: ReactNode;
}) {
  const [secim, setSecim] = useState(ilk);
  const [soru, setSoru] = useState('');
  // Saat bu sırada dolduysa seçim de düşer.
  const gecerli = yerler.some((y) => y.id === secim) ? secim : '';
  return (
    <Pencere ust={ust} baslik={baslik} kapat={kapat} gonder={() => (gecerli ? sec(gecerli) : setSoru(siz ? 'Önce bir saat seçin.' : 'Önce bir saat seç.'))}>
      {metin && <p>{metin}</p>}
      <SaatSecenekleri yerler={yerler} alt={alt} secim={gecerli} sec={(id) => { setSecim(id); setSoru(''); }} />
      <Uyari>{soru || uyari}</Uyari>
      <Dugme type="submit" kapali={mesgul}>{dugme}</Dugme>
      {children}
      <div className="alt-sira">{altYazi}<Bag className="kucuk duz" onClick={kapat}>Vazgeç</Bag></div>
    </Pencere>
  );
}

/** Bağlantı yeni pencerede açılır. */
export function gorusmeyiAc(r: Randevu, yedek: boolean, bildir: (m: string) => void) {
  const adres = yedek ? r.yedekBaglanti : r.baglanti;
  if (adres) window.open(adres, '_blank', 'noopener');
  else bildir(DENEME ? 'Deneme sürümünde görüşme bağlantısı yok.' : 'Bağlantı hazır değil.');
}

/** Bağlanamadım: önce yedek bağlantı, olmazsa koç arar. İnternet yoksa "ilettik" yazmaz. */
export function BaglanamadimPenceresi({ r, koc, defter: d, siz, girdi, kapat, bildir }: { r: Randevu; koc: string; defter: RandevuDefteri; siz?: boolean; girdi: () => void; kapat: () => void; bildir: (m: string) => void }) {
  const [gitmedi, setGitmedi] = useState(d.cevrimdisi);
  const haber = async (ne: Randevu['yardim'], sonra: () => void) => {
    if (d.mesgul) return;
    if ((await d.yap({ tur: 'yardim', id: r.id, ne })) !== 'oldu') return setGitmedi(true);
    sonra();
    kapat();
  };
  const ara = () => void haber('ara', () => {});
  if (gitmedi)
    return (
      <Pencere baslik={d.cevrimdisi ? `İnternet yok. ${yonelme(koc)} ulaşmadı.` : `${yonelme(koc)} ulaşmadı.`} kapat={kapat}>
        <p>{siz ? `Görüşmeye giremezseniz ${koc} sizi telefonla arar.` : `Görüşmeye giremezsen ${koc} seni telefonla arar.`}</p>
        <Dugme kapali={d.mesgul} onClick={ara}>{d.mesgul ? 'Haber gidiyor…' : siz ? 'Yeniden deneyin' : 'Yeniden dene'}</Dugme>
        <Bag className="duz" onClick={kapat}>Kapat</Bag>
      </Pencere>
    );
  return (
    <Pencere baslik={siz ? 'Bağlanamadınız mı?' : 'Bağlanamadın mı?'} kapat={kapat}>
      <p>{siz ? 'Önce yedek bağlantıyı deneyin.' : 'Önce yedek bağlantıyı dene.'}</p>
      <Dugme kapali={d.mesgul} onClick={() => { gorusmeyiAc(r, true, bildir); void haber('yedek', girdi); }}>Yedek bağlantıyı aç</Dugme>
      <Dugme bos kapali={d.mesgul} onClick={ara}>Beni arasın</Dugme>
      <Bag className="duz" onClick={kapat}>Kapat</Bag>
    </Pencere>
  );
}
