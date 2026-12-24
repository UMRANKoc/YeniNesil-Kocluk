import { useCallback, useEffect, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { KuralHatasi, UlasilamadiHatasi } from '../servis';

export function Dugme({ bos, kapali, className = '', ...p }: ComponentProps<'button'> & { bos?: boolean; kapali?: boolean }) {
  return <button type="button" {...p} aria-disabled={kapali || undefined} className={`dugme ${bos ? 'bos ' : ''}${className}`} />;
}

export function Bag({ className = '', ...p }: ComponentProps<'button'>) {
  return <button type="button" {...p} className={'bag ' + className} />;
}

/** Birkaç saniye görünüp kaybolan kısa bilgi. Geri alınabilen işte "Geri al" da çıkar. */
export function useBildirim() {
  const [{ metin, geriAl }, setBilgi] = useState<{ metin: string; geriAl?: () => void }>({ metin: '' });
  const zaman = useRef(0);
  useEffect(() => () => clearTimeout(zaman.current), []);
  const bildir = useCallback((m: string, geri?: () => void) => {
    clearTimeout(zaman.current);
    setBilgi({ metin: m, geriAl: geri });
    zaman.current = window.setTimeout(() => setBilgi({ metin: '' }), geri ? 7000 : 5000);
  }, []);
  const kutu = (
    <p role="status" className="bildirim" key="bildirim">
      {metin}
      {geriAl && <Bag className="kucuk" onClick={() => { bildir(''); geriAl(); }}>Geri al</Bag>}
    </p>
  );
  return [kutu, bildir] as const;
}

export interface Uyari {
  metin: string;
}

/**
 * Sunucuya giden iş. Ekran değişince yarıda kalan işin sonucu yok sayılır,
 * böylece kişi vazgeçtiği yere geri atılmaz.
 */
export function useIslem(siz = false) {
  const [mesgul, setMesgul] = useState(false);
  const [uyari, setUyari] = useState<Uyari | null>(null);
  const [tekrar, setTekrar] = useState(false);
  const sira = useRef(0);
  useEffect(() => () => void sira.current++, []);

  const uyar = useCallback((metin: string) => setUyari(metin ? { metin } : null), []);
  const temizle = useCallback(() => {
    setUyari(null);
    setTekrar(false);
  }, []);
  const iptal = useCallback(() => {
    sira.current++;
    setMesgul(false);
    temizle();
  }, [temizle]);

  async function calistir<T>(is: () => Promise<T>, sonra: (sonuc: T) => void) {
    if (mesgul) return;
    const benim = ++sira.current;
    setMesgul(true);
    temizle();
    try {
      const sonuc = await is();
      if (benim !== sira.current) return;
      setMesgul(false);
      sonra(sonuc);
    } catch (e) {
      if (benim !== sira.current) return;
      setMesgul(false);
      setTekrar(true);
      if (e instanceof UlasilamadiHatasi && e.neden === 'internet')
        uyar(siz ? 'İnternet yok. Yazdıklarınız duruyor, bağlanınca yeniden deneyin.' : 'İnternet yok. Yazdıkların duruyor, bağlanınca yeniden dene.');
      else if (e instanceof KuralHatasi) uyar(e.message);
      else {
        if (!(e instanceof UlasilamadiHatasi)) console.error(e);
        uyar(siz ? 'Şu an yapılamıyor. Sorun sizde değil, biraz sonra yeniden deneyin.' : 'Şu an yapılamıyor. Sorun sende değil, biraz sonra yeniden dene.');
      }
    }
  }
  return { mesgul, uyari, tekrar, uyar, temizle, iptal, calistir };
}

/** Petrol mavisi başlıklı ekran. Uyarı çıkınca içerik en üste kayar ki görülsün. */
export function Ekran({ adim, baslik, metin, uyari, sayim, bildirim, geri, ilerleme, ust, dip, children }: {
  adim?: string;
  baslik: string;
  metin?: string;
  uyari?: Uyari | null;
  sayim?: string;
  bildirim?: ReactNode;
  /** Verilirse site adının yerine "Geri" çıkar. */
  geri?: () => void;
  /** Kaçıncı soru, toplam kaç soru. */
  ilerleme?: [number, number];
  /** Başlığın altında, renkli alanda. */
  ust?: ReactNode;
  /** Hep görünen alt düğmeler. */
  dip?: ReactNode;
  children?: ReactNode;
}) {
  const h1 = useRef<HTMLHeadingElement>(null);
  const ana = useRef<HTMLElement>(null);
  useEffect(() => h1.current?.focus({ preventScroll: true }), []);
  useEffect(() => {
    if (uyari && ana.current) ana.current.scrollTop = 0;
  }, [uyari]);
  return (
    <div className="sayfa giris">
      <header>
        <div className="marka">
          {geri && <Bag className="kucuk duz" onClick={geri}><span aria-hidden="true">‹ </span>Geri</Bag>}
          <span hidden={!!geri}>
            <svg aria-hidden="true" width="28" height="28" viewBox="0 0 28 28" fill="none">
              <rect width="28" height="28" rx="8" fill="#fff" />
              <path d="M7.5 14.5l4.5 4.5 8.5-9.5" stroke="#0B5563" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            Yeni Nesil Koçluk
          </span>
          {adim && <span className="adim">{adim}</span>}
          {ilerleme && <span className="adim" aria-label={`${ilerleme[1]} sorudan ${ilerleme[0]}. soru`}>{ilerleme.join(' / ')}</span>}
        </div>
        {ilerleme && <progress aria-hidden="true" value={ilerleme[0]} max={ilerleme[1]} />}
        <h1 ref={h1} tabIndex={-1}>{baslik}</h1>
        {metin && <p>{metin}</p>}
        {ust}
      </header>
      <main ref={ana}>
        {uyari && (
          <div role="alert" className="uyari">
            {uyari.metin}
            {sayim && <span aria-hidden="true" className="sayim">{sayim}</span>}
          </div>
        )}
        {children}
      </main>
      {dip && <footer>{dip}</footer>}
      {bildirim}
    </div>
  );
}

export function Kutu({ baslik, children }: { baslik: string; children: ReactNode }) {
  return (
    <div className="kutu">
      <strong>{baslik}</strong>
      <span>{children}</span>
    </div>
  );
}

/** Koça WhatsApp'tan yazılacak hazır mesaj. */
export function HazirMesaj({ ust, mesaj, siz, bildir }: { ust: string; mesaj: string; siz?: boolean; bildir: (m: string) => void }) {
  return (
    <section className="mesaj">
      <p>{ust}</p>
      <q>{mesaj}</q>
      <Bag
        className="kucuk"
        onClick={() => kopyala(mesaj).then((oldu) => bildir(oldu ? 'Mesaj kopyalandı.' : `Kopyalanamadı. Mesajın üstüne basılı tutup ${siz ? 'kopyalayın' : 'kopyala'}.`))}
      >
        Mesajı kopyala
      </Bag>
    </section>
  );
}

export async function kopyala(metin: string) {
  try {
    await navigator.clipboard.writeText(metin);
    return true;
  } catch {
    return false;
  }
}
