import { useEffect, useState } from 'react';
import { netYaz, toplamNet } from '../ortak/net';
import { oturumDeposu, type Oturum } from '../ortak/oturum';
import { Bag, Dugme } from '../ortak/parcalar';
import { Pencere } from '../ortak/Pencere';
import { git, yerineGit } from '../ortak/yol';
import type { DenemelerBilgisi, Sinav } from '../servis';
import { Bas, Govde, listeye, veliCumlesi, type P } from './Denemelerim';
import { dersi, kacan, kacanYazisi, konuAcilisi, konuDersi, konuNedeni } from './mantik';

const altYazi = (v: DenemelerBilgisi, x: Sinav) => `${x.ad} · ${netYaz(toplamNet(v, x.dersler))} net`;

/** Karnesiz denemede yanlış ya da boş bırakılan konular elle işaretlenir. */
export function Konular({ v, b, bildir, x }: P & { x: Sinav }) {
  const [isaret, setIsaret] = useState(x.isaret);
  const [bilinmeyen, setBilinmeyen] = useState(x.bilinmeyen);
  const [acik, setAcik] = useState<Record<string, boolean>>({});
  const [diger, setDiger] = useState<Record<string, boolean>>({});
  const degis = (l: string[], k: string) => (l.includes(k) ? l.filter((y) => y !== k) : [...l, k]);
  const dersler = v.dersler
    .filter((d) => kacan(x.dersler, d.ad))
    .sort((p, q) => kacan(x.dersler, q.ad) - kacan(x.dersler, p.ad) || q.katsayi - p.katsayi);
  const sakla = () => b.yaz({ tur: 'konular', id: x.id, isaret, bilinmeyen });
  const ileri = () => {
    if (!isaret.length && !bilinmeyen.length) return bildir('Bir konuya dokun ya da “Sonra seç” de.');
    sakla();
    git(`denemelerim/${x.id}/oneri`);
  };
  return (
    <Govde
      alt={
        <>
          <Dugme onClick={ileri}>Devam</Dugme>
          {!x.secili && <Bag onClick={() => { sakla(); listeye(); bildir('Netlerin kaydedildi. Konuları sonra seçebilirsin.'); }}>Sonra seç</Bag>}
        </>
      }
    >
      <Bas geri={listeye} baslik={x.secili ? 'Konularını değiştir' : 'Netlerin kaydedildi.'} alt={altYazi(v, x)} />
      <p>Yanlış ya da boş bıraktığın konulara dokun.</p>
      {dersler.map((d, i) => {
        const acikMi = acik[d.ad] ?? (i < 3 || isaret.some((k) => d.konular.includes(k)));
        const islenen = d.konular.filter((k) => v.biten.includes(k));
        const kalan = d.konular.filter((k) => !v.biten.includes(k));
        const bil = bilinmeyen.includes(d.ad);
        return (
          <section className="kutu bolum" key={d.ad}>
            <button type="button" className="test-satiri" aria-expanded={acikMi} onClick={() => setAcik({ ...acik, [d.ad]: !acikMi })}>
              <span><strong>{d.ad}</strong><small>{kacanYazisi(x.dersler[d.ad])}</small></span>
              {!acikMi && <span className="one">Aç</span>}
            </button>
            {acikMi && (
              <>
                <div className="cipler">
                  {[...islenen, ...kalan.filter((k) => diger[d.ad] || isaret.includes(k))].map((k) => (
                    <button type="button" key={k} aria-pressed={isaret.includes(k)} onClick={() => setIsaret(degis(isaret, k))}>{k}</button>
                  ))}
                </div>
                {isaret.filter((k) => kalan.includes(k)).map((k) => (
                  <p key={k}>{k}: Bunu henüz bitirmedin. Eksik sayılmaz. <Bag className="kucuk" onClick={() => { b.yaz({ tur: 'islendi', konu: k }); bildir('Tamam. Koçuna da ilettik.'); }}>Bunu işledim</Bag></p>
                ))}
                <div className="dip-baglar">
                  {kalan.length > 0 && <Bag className="kucuk" onClick={() => setDiger({ ...diger, [d.ad]: !diger[d.ad] })}>{diger[d.ad] ? 'Diğer konuları kapat' : 'Diğer konular'}</Bag>}
                  <Bag className="kucuk" aria-pressed={bil} onClick={() => setBilinmeyen(degis(bilinmeyen, d.ad))}>{bil ? 'Konusunu bilmiyorum, geri al' : 'Konusunu bilmiyorum'}</Bag>
                </div>
                {bil && <p className="soluk">Koçun seninle bakacak.</p>}
              </>
            )}
          </section>
        );
      })}
    </Govde>
  );
}

interface Secim { id: string; oneri: string[]; secili: string[] }

/** Site önerir, öğrenci değiştirir. Son söz koçundur. */
export function Oneri({ v, b, bildir, x, oturum }: P & { x: Sinav; oturum: Oturum }) {
  const depo = oturumDeposu(oturum);
  const [{ oneri, secili }, setSecim] = useState(() => {
    const a = konuAcilisi(v, x);
    // Yarıda bırakılan seçim, öneri değişmediyse kaldığı yerden sürer.
    const kalan = depo.oku<Secim>('deneme-secimi');
    return kalan?.id === x.id && kalan.oneri.join() === a.oneri.join() ? { oneri: a.oneri, secili: kalan.secili } : a;
  });
  const [degisen, setDegisen] = useState<number | null>(null);
  const { yaz } = b;
  useEffect(() => {
    if (x.gelen) yaz({ tur: 'bakti', id: x.id });
  }, [x.gelen, x.id, yaz]);
  const sec = (l: string[]) => {
    setSecim({ oneri, secili: l });
    depo.yaz('deneme-secimi', { id: x.id, oneri, secili: l } satisfies Secim);
    setDegisen(null);
  };
  const kaydet = () => {
    yaz({ tur: 'konular', id: x.id, isaret: x.isaret, bilinmeyen: x.bilinmeyen, oneri, secili });
    depo.sil('deneme-secimi');
    listeye();
    bildir(`Kaydettik.${secili.length ? ` Sıradaki adım: ${secili[0]}.` : ''} ${veliCumlesi(v, x).split('. ')[0].replace(/\.$/, '')}.`);
  };
  const belirsiz = x.kazanimlar?.filter((k) => !k.konu).length ?? 0;
  return (
    <Govde
      alt={
        <>
          <Dugme onClick={kaydet}>{secili.length ? 'Programıma ekle' : 'Konu eklemeden bitir'}</Dugme>
          {x.kazanimlar && !x.secili && <Bag onClick={() => { listeye(); bildir('Netlerin kaydedildi. Konuları sonra seçebilirsin.'); }}>Sonra seç</Bag>}
        </>
      }
    >
      <Bas
        geri={x.kazanimlar ? listeye : () => yerineGit(`denemelerim/${x.id}/konular`)}
        geriYazi={x.kazanimlar ? 'Denemelerim' : 'Geri'}
        baslik={secili.length === 3 ? 'Önerimiz bu 3 konu. İstersen değiştir.' : secili.length ? 'Önerimiz bu. İstersen değiştir.' : 'Şimdilik önerimiz yok.'}
        alt={altYazi(v, x)}
      />
      {secili.map((k, i) => {
        const cumle = x.kazanimlar?.find((y) => y.konu === k)?.cumle;
        return (
          <section className="kutu iki-uc" key={k}>
            <div><strong>{k}</strong><p className="soluk">{konuDersi(v, k)} · {konuNedeni(v, x, k)}</p>{cumle && <p className="soluk">Karnende: {cumle}</p>}</div>
            <Bag className="kucuk" aria-label={`${k} konusunu değiştir`} onClick={() => setDegisen(i)}>Değiştir</Bag>
          </section>
        );
      })}
      {!secili.length && <p>İşaretlediklerinden bitirdiğin bir konu çıkmadı. İstersen kendin ekle, istersen böyle bırak.</p>}
      {secili.length < 3 && <Dugme bos onClick={() => setDegisen(secili.length)}>Konu ekle</Dugme>}
      {belirsiz > 0 && <p className="soluk">{belirsiz} kazanımın konusu belli değil. Koçun bakacak.</p>}
      <p className="soluk">Gelecek haftanın programına girecek. Toplam süren artmaz. Koçun gerekirse nedenini yazıp değiştirir.</p>
      {degisen !== null && <KonuSec v={v} x={x} eski={secili[degisen]} secili={secili} kapat={() => setDegisen(null)} sec={(k) => sec(k ? (degisen < secili.length ? secili.map((y, i) => (i === degisen ? k : y)) : [...secili, k]) : secili.filter((_, i) => i !== degisen))} />}
    </Govde>
  );
}

function KonuSec({ v, x, eski, secili, kapat, sec }: { v: DenemelerBilgisi; x: Sinav; eski?: string; secili: string[]; kapat: () => void; sec: (k: string | null) => void }) {
  const [tum, setTum] = useState(false);
  const hepsi = v.dersler.filter((d) => x.dersler[d.ad]).flatMap((d) => d.konular).filter((k) => !secili.includes(k));
  const liste = [...hepsi.filter((k) => x.isaret.includes(k)), ...(tum ? hepsi.filter((k) => !x.isaret.includes(k) && v.biten.includes(k)) : [])];
  return (
    <Pencere baslik={eski ? `${eski} yerine hangisi?` : 'Hangi konuyu ekleyelim?'} kapat={kapat}>
      {liste.map((k) => <Dugme className="secenek" key={k} onClick={() => sec(k)}>{k}<small>{dersi(v, konuDersi(v, k)).ad}{v.biten.includes(k) ? '' : ' · Henüz bitirmedin, önce konuyu öğreneceksin'}</small></Dugme>)}
      {!tum && <Dugme bos onClick={() => setTum(true)}>Bitirdiğim bütün konular</Dugme>}
      {eski && <Dugme bos onClick={() => sec(null)}>Bu konuyu çıkar</Dugme>}
      <Bag onClick={kapat}>Vazgeç</Bag>
    </Pencere>
  );
}
