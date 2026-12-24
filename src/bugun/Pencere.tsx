import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Bag, Dugme } from '../ortak/parcalar';
import type { Gorev, Isaret } from '../servis';
import { dogruSayisi } from './mantik';

/** Alttan açılan pencere. Telefonun geri tuşu da kapatır. */
export function Pencere({ ust, baslik, kapat, gonder, children }: { ust?: string; baslik: string; kapat: () => void; gonder?: () => void; children: ReactNode }) {
  const kutu = useRef<HTMLDialogElement>(null);
  const h2 = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    const d = kutu.current!;
    d.showModal();
    return () => d.close();
  }, []);
  useEffect(() => h2.current?.focus(), [baslik]);
  return (
    <dialog
      ref={kutu}
      className="pencere"
      aria-labelledby="pencere-baslik"
      onCancel={(e) => { e.preventDefault(); kapat(); }}
      // Tarayıcı pencereyi kendisi kapatırsa ekran da bunu bilir.
      onClose={(e) => e.currentTarget.isConnected && kapat()}
    >
      <form noValidate onSubmit={(e) => { e.preventDefault(); gonder?.(); }}>
        {ust && <p className="soluk">{ust}</p>}
        <h2 id="pencere-baslik" ref={h2} tabIndex={-1}>{baslik}</h2>
        {children}
      </form>
    </dialog>
  );
}

function Sayi({ ad, deger, yaz }: { ad: string; deger: string; yaz: (v: string) => void }) {
  return (
    <label>
      {ad}
      <input type="text" inputMode="numeric" autoComplete="off" value={deger} onChange={(e) => yaz(e.target.value.replace(/\D/g, '').slice(0, 3))} />
    </label>
  );
}

const Secenek = ({ ad, sec }: { ad: string; sec: () => void }) => <Dugme className="secenek" onClick={sec}>{ad}</Dugme>;
const ustYazi = (g: Gorev) => `${g.ders}: ${g.kisa}`;

interface Ortak {
  gorev: Gorev;
  kapat: () => void;
  kaydet: (i: Isaret) => void;
}

/** "Kaç yanlış, kaç boş?" Doğruyu site hesaplar, net ve yorum yazmaz. */
export function SonucPenceresi({ gorev, isaret, sonradan, kapat, kaydet, geriAl }: Ortak & { isaret: Isaret; sonradan: boolean; geriAl: () => void }) {
  const [yanlis, setYanlis] = useState(isaret.yanlis?.toString() ?? '');
  const [bos, setBos] = useState(isaret.bos?.toString() ?? '');
  const [uyari, setUyari] = useState('');
  const dogru = dogruSayisi(gorev.soru!, yanlis, bos);
  const yaz = (f: (v: string) => void) => (v: string) => { f(v); setUyari(''); };
  const not = dogru !== null ? `Doğru sayın: ${dogru}` : uyari;

  function gonder() {
    if (!yanlis || !bos) return setUyari('İki kutuyu da doldur. Yoksa 0 yaz.');
    if (dogru === null) return setUyari(`Bu test ${gorev.soru} soru. Sayılara bir daha bakar mısın?`);
    kaydet({ ...isaret, yanlis: Number(yanlis), bos: Number(bos) });
  }
  return (
    <Pencere ust={ustYazi(gorev)} baslik="Kaç yanlış, kaç boş?" kapat={kapat} gonder={gonder}>
      <div className="sayi">
        <Sayi ad="Yanlış" deger={yanlis} yaz={yaz(setYanlis)} />
        <Sayi ad="Boş" deger={bos} yaz={yaz(setBos)} />
      </div>
      <p role="status" className="not" hidden={!not}>{not}</p>
      <Dugme type="submit">Kaydet</Dugme>
      {!sonradan && <Secenek ad="Sonra girerim" sec={kapat} />}
      <Bag className="duz" onClick={sonradan ? kapat : geriAl}>{sonradan ? 'Vazgeç' : 'Yanlış bastım'}</Bag>
    </Pencere>
  );
}

export function VideoPenceresi({ gorev, isaret, sonradan, kapat, kaydet, geriAl }: Ortak & { isaret: Isaret; sonradan: boolean; geriAl: () => void }) {
  return (
    <Pencere ust={ustYazi(gorev)} baslik="Video nasıl gitti?" kapat={kapat}>
      <Dugme onClick={() => kaydet({ ...isaret, anladi: true })}>Anladım</Dugme>
      <Secenek ad="Takıldığım yer var" sec={() => kaydet({ ...isaret, takildi: true })} />
      <Bag className="duz" onClick={sonradan ? kapat : geriAl}>{sonradan ? 'Vazgeç' : 'Yanlış bastım'}</Bag>
    </Pencere>
  );
}

const NEDENLER = ['Konuyu anlamadım', 'Zaman yetmedi', 'Kitap yoktu', 'Hastaydım', 'İçimden gelmedi'];

export function OlmadiPenceresi({ gorev, dershane, kapat, kaydet }: Ortak & { dershane: boolean }) {
  const [adim, setAdim] = useState<'nasil' | 'kac' | 'neden'>('nasil');
  const [kismi, setKismi] = useState(false);
  const [kac, setKac] = useState('');
  const [uyari, setUyari] = useState('');

  if (adim === 'nasil')
    return (
      <Pencere key="olmadi" ust={ustYazi(gorev)} baslik="Ne kadarını yaptın?" kapat={kapat}>
        <Secenek ad="Bir kısmını yaptım" sec={() => { setKismi(true); setAdim(gorev.tur === 'test' ? 'kac' : 'neden'); }} />
        <Secenek ad="Hiç başlayamadım" sec={() => setAdim('neden')} />
        {dershane && <Secenek ad="Bu konu işlenmedi" sec={() => kaydet({ durum: 'islenmedi' })} />}
        <Bag className="duz" onClick={kapat}>Vazgeç</Bag>
      </Pencere>
    );

  if (adim === 'kac') {
    const enCok = gorev.soru! - 1;
    const gonder = () => (Number(kac) >= 1 && Number(kac) <= enCok ? setAdim('neden') : setUyari(`1 ile ${enCok} arasında bir sayı yaz.`));
    return (
      <Pencere key="olmadi" ust={ustYazi(gorev)} baslik="Kaç soru çözdün?" kapat={kapat} gonder={gonder}>
        <div className="sayi"><Sayi ad="Çözdüğün soru" deger={kac} yaz={(v) => { setKac(v); setUyari(''); }} /></div>
        <p role="status" className="not" hidden={!uyari}>{uyari}</p>
        <Dugme type="submit">Devam</Dugme>
        <Bag className="duz" onClick={kapat}>Vazgeç</Bag>
      </Pencere>
    );
  }

  return (
    <Pencere key="olmadi" ust={ustYazi(gorev)} baslik="Ne engel oldu?" kapat={kapat}>
      {NEDENLER.map((neden) => (
        <Secenek key={neden} ad={neden} sec={() => kaydet(kismi ? { durum: 'yarim', neden, ...(kac && { kac: Number(kac) }) } : { durum: 'yapilmadi', neden })} />
      ))}
      <Bag className="duz" onClick={kapat}>Vazgeç</Bag>
    </Pencere>
  );
}
