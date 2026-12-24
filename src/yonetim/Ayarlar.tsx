import { useState } from 'react';
import { Uyari } from '../koc/Cerceve';
import { Bag, Dugme } from '../ortak/parcalar';
import { gunYaz } from './mantik';
import { Cipler, Yazi } from './Parcalar';
import type { YonetimVerisi } from './tipler';
import type { Panel } from './usePanel';

export function Ayarlar({ v, p }: { v: YonetimVerisi; p: Panel }) {
  const [gun, setGun] = useState('');
  const [ad, setAd] = useState('');
  const yoneticiler = v.hesaplar.filter((h) => h.tur === 'yonetici' && !h.kapali && !h.davet);
  return (
    <>
      <section className="kutu ayar">
        <h2>Koç izindeyken kim sorumlu?</h2>
        <p>Koç, bakılmamış yoklama varken izne çıkarsa bu kişinin Bugün listesine düşer. Kimin beklediğini görür, yanıtları göremez.</p>
        <Cipler ad="Sorumlu" liste={[...yoneticiler.map((h) => [h.id, h.ad] as const), ['', 'Kimse'] as const]} deger={v.sorumlu ?? ''} sec={(id) => void p.islet({ tur: 'sorumluSec', id })} />
      </section>
      <section className="kutu ayar">
        <h2>Tatiller</h2>
        <p>Bu günlerde yanıt süresi işlemez, randevu yeri açılmaz, öğrencinin günü boş gelir. Resmî ve dinî bayramları her yıl gir.</p>
        {v.tatilListesi.map((t) => (
          <div className="iki-uc" key={t.gun}>
            <span><strong>{gunYaz(t.gun, v.tarih)}</strong> {t.ad}</span>
            <Bag className="kucuk" onClick={() => void p.islet({ tur: 'tatilSil', gun: t.gun })}>Kaldır</Bag>
          </div>
        ))}
        {!v.tatilListesi.length && <p className="uyari">Daha tatil girilmedi.</p>}
        <form noValidate onSubmit={(e) => { e.preventDefault(); void p.islet({ tur: 'tatilEkle', gun, ad }, () => setGun('')); }}>
          <Yazi ad="Gün" tip="date" min={v.tarih} deger={gun} yaz={(x) => { setGun(x); p.setUyari(''); }} />
          <Yazi ad="Tatilin adı" deger={ad} yaz={(x) => { setAd(x); p.setUyari(''); }} />
          <Uyari>{p.uyari}</Uyari>
          <Dugme type="submit" kapali={p.mesgul}>Tatili ekle</Dugme>
        </form>
      </section>
    </>
  );
}
