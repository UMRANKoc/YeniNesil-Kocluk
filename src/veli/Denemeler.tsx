import { useState } from 'react';
import { bulunma } from '../ortak/metin';
import { dersNeti, kapsamYazisi, netYaz, sayimlar, tamMi, toplamNet } from '../ortak/net';
import { Bag } from '../ortak/parcalar';
import { kisaTarih } from '../ortak/tarih';
import type { SinavBilgisi, SinavSonucu, SinavTuru, VeliBilgisi } from '../servis';
import { egilimYazisi } from './mantik';
import { Kart } from './Veli';

/** Önce eğilim, sonra denemeler aynı boyda. Ok, kırmızı ve kıyas yoktur. */
export function Denemeler({ v }: { v: VeliBilgisi }) {
  const [hepsi, setHepsi] = useState(false);
  const [tur, setTur] = useState<SinavTuru>('TYT');
  const b = v.ayt && tur === 'AYT' ? v.ayt : v.sinav;
  const { sinavlar } = b;
  const e = egilimYazisi(b);
  return (
    <>
      {v.ayt && (
        <div role="group" aria-label="Sınavı seçin" className="cocuklar">
          {(['TYT', 'AYT'] as const).map((t) => <button type="button" key={t} aria-pressed={t === tur} onClick={() => { setTur(t); setHepsi(false); }}>{t}</button>)}
        </div>
      )}
      <section>
        <h2 className="ana-cumle">{e.metin}</h2>
        <p className="soluk">{e.not}</p>
        {(hepsi ? sinavlar : sinavlar.slice(-3)).map((x) => <VeliSinavi key={x.id} b={b} x={x} />)}
        {sinavlar.length > 0 && <p className="soluk">Çubuğun tamamı denemenin soru sayısıdır. {b.goturme} yanlış 1 doğruyu götürür.</p>}
        {sinavlar.length > 3 && <Bag className="kucuk" onClick={() => setHepsi(!hepsi)}>{hepsi ? 'Yalnız son 3 deneme' : 'Önceki denemeler'}</Bag>}
      </section>
      {v.konular && <Kart baslik="Sırada çalışılacak konular"><p>{kisaTarih(v.konular.tarih)} denemesinden: {v.konular.adlar.join(', ')}.</p></Kart>}
      <Kart sakin baslik="Evde"><p>Net konuşmasını yemeğe ve uyku öncesine taşımayın.</p></Kart>
      <p className="not"><strong>Yeni deneme ne zaman görünür?</strong>Burada yalnız siteye girilen denemeler görünür. Yeni deneme, girildikten 24 saat sonra açılır. Çocuğunuz önce kendisi anlatabilsin diye bekliyoruz. Plandaki bir deneme burada yoksa henüz açılmamıştır; girilip girilmediğini göstermiyoruz.</p>
    </>
  );
}

/** Velinin gördüğü tek deneme. Öğrencinin önizlemesi de budur. */
export function VeliSinavi({ b, x, bastan = false }: { b: Pick<SinavBilgisi, 'dersler' | 'goturme'>; x: SinavSonucu; bastan?: boolean }) {
  const [acik, setAcik] = useState(bastan);
  if (x.silindi)
    return <div className="sinav"><p className="silinen"><strong>{kisaTarih(x.tarih)}</strong><br />Bu deneme {bulunma(kisaTarih(x.silindi))} silindi.</p></div>;
  if (x.kontrolde)
    return <div className="sinav"><p className="silinen"><strong>{kisaTarih(x.tarih)}</strong><br />Karne kontrol ediliyor. Koç bakınca burada açılır.</p></div>;
  const s = sayimlar(b, x.dersler);
  const net = toplamNet(b, x.dersler);
  return (
    <div className="sinav">
      <button type="button" aria-expanded={acik} onClick={() => setAcik(!acik)}>
        <span className="iki-uc">
          <span>{kisaTarih(x.tarih)}</span>
          <strong>{netYaz(net)} net<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#0b5563" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M5 9l7 7 7-7" /></svg></strong>
        </span>
        <span aria-hidden="true" className="cubuk"><i style={{ width: `${Math.max(0, (net / s.soru) * 100)}%` }} /></span>
        <span className="soluk">{x.yayin}{!tamMi(b, x) && ` · ${kapsamYazisi(b, x)}, ${s.soru} soru`}</span>
      </button>
      {x.yukleme && <p>Karne {bulunma(kisaTarih(x.yukleme))} yüklendi.</p>}
      {x.izler?.map((i) => <p key={i.tarih + i.metin}><strong>{bulunma(kisaTarih(i.tarih))} düzeltildi.</strong> {i.metin}</p>)}
      {acik && (
        <>
          <p>{s.dogru} doğru, {s.yanlis} yanlış, {s.bos} boş</p>
          <table className="yanitlar">
            <thead><tr>{['Ders', 'Doğru', 'Yanlış', 'Boş', 'Net'].map((h) => <th scope="col" key={h}>{h}</th>)}</tr></thead>
            <tbody>
              {b.dersler.filter((d) => x.dersler[d.ad] || x.kapsam === 'tam').map((d) => {
                const n = x.dersler[d.ad];
                return (
                  <tr key={d.ad}>
                    <th scope="row">{d.ad}</th>
                    {n ? <><td>{d.soru - n[0] - n[1]}</td><td>{n[0]}</td><td>{n[1]}</td><td>{netYaz(dersNeti(b, d.ad, n))}</td></> : <td colSpan={4}>Çözülmedi</td>}
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="soluk">Ders netleri yuvarlanır, toplam çok az farklı çıkabilir.</p>
        </>
      )}
    </div>
  );
}
