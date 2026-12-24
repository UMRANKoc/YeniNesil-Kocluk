import { useState, type ReactNode } from 'react';
import { Cikis } from '../ortak/Cikis';
import { OgrenciMenusu } from '../ortak/OgrenciMenusu';
import type { Oturum } from '../ortak/oturum';
import { Bag, Dugme, useBildirim } from '../ortak/parcalar';
import { haftaninGunu, haftaYazisi, kisaTarih } from '../ortak/tarih';
import { git, yerineGit } from '../ortak/yol';
import { GunListesi } from './GunListesi';
import { GunSec } from './GunSec';
import { gorevAdi, gunDegistir, haftaSinirlari, kartYazisi, KISA_GUNLER, kocunNotu, toplam } from './mantik';
import { useHafta, type HaftaDefteri } from './useHafta';

function Yukleniyor({ d, baslik }: { d: HaftaDefteri; baslik: string }) {
  return (
    <>
      <header><h1>{baslik}{!d.hata && <span role="status">Günlerin geliyor…</span>}</h1></header>
      <main>
        {d.hata ? (
          <section className="bilgi">
            <h2>Şu{'\u00a0'}an açamadık.</h2>
            <p>{d.cevrimdisi ? 'İnternet yok. Bağlanınca açılır.' : 'Günlerin duruyor.'}</p>
            <Dugme onClick={d.yenile}>Yeniden dene</Dugme>
          </section>
        ) : <div aria-hidden="true" className="iskelet hafta-iskeleti" />}
      </main>
    </>
  );
}

/** Öğrencinin haftası: gün gün görevleri, günü değiştirme. gelecek: programı gelmediyse gün seçme ekranı. */
export function Haftam({ oturum, gelecek }: { oturum: Oturum; gelecek?: boolean }) {
  const d = useHafta(oturum);
  const [bildirim, bildir] = useBildirim();
  const { veri: v } = d;
  const h = v && (gelecek ? v.gelecek : v.bu);
  const seciliyor = !!v && gelecek && !h!.gorevler;

  let ic: ReactNode;
  if (!v || !h) ic = <Yukleniyor d={d} baslik="Haftam" />;
  else if (v.ilkKez) return <IlkHafta oturum={oturum} />;
  else if (seciliyor)
    ic = (
      <>
        <header className="hafta-basligi"><Bag className="kucuk duz" onClick={() => yerineGit('')}><span aria-hidden="true">‹ </span>Bugün</Bag><h1>Gelecek haftan nasıl?<span>{haftaYazisi(h.hafta)}</span></h1></header>
        <GunSec key={h.hafta} oturum={oturum} v={v} hafta={h} cevrimdisi={d.cevrimdisi} yaz={d.yaz} bildir={bildir} bitti={() => yerineGit('')} />
      </>
    );
  else
    ic = (
      <>
        <header>
          <h1>Haftam<span>{haftaYazisi(h.hafta)}</span></h1>
          <Bag className="kucuk" onClick={() => git(gelecek ? 'haftam' : 'haftam/gelecek')}>{gelecek ? 'Bu hafta' : 'Gelecek hafta'}</Bag>
        </header>
        <main>
          {d.cevrimdisi && <p className="uyari">İnternet yok. Değiştirdiğin gün bu cihazda duruyor, bağlanınca göndereceğiz.</p>}
          {kocunNotu(h) && <p className="uyari">{kocunNotu(h)}</p>}
          <p>{h.gorevler ? 'Günün değiştiyse dokun, değiştir. Görevlerin kendiliğinden yerleşir.' : 'Programın gelince görevlerin burada görünecek.'}</p>
          <GunListesi
            key={h.hafta}
            hafta={h}
            sinir={v.sinir}
            gorevDakika={v.gorevDakika}
            bugun={gelecek ? undefined : haftaninGunu(v.tarih)}
            sec={(gun, hal) => {
              const s = gunDegistir(v.sinir, h, gun, hal);
              if (s.hafta === h) return bildir(s.mesaj);
              d.yaz({ tur: 'gun', hafta: h.hafta, gun, hal });
              bildir(s.mesaj, () => d.yaz({ tur: 'geriAl', hafta: h.hafta }));
            }}
          />
          {h.sigmayan.length > 0 && <p className="kutu"><strong>Bu haftaya sığmayan {h.sigmayan.length} görev</strong><span>{h.sigmayan.map(gorevAdi).join(', ')}. Koçun gelecek hafta bakacak, yapılmadı sayılmaz.</span></p>}
          <p className="soluk">Günlerini koçun görür, site yöneticisi de açabilir. Velin yalnız haftalık görev sayılarını görür.</p>
        </main>
      </>
    );
  return (
    <div className="sayfa bugun menulu haftam">
      {ic}
      <OgrenciMenusu bolum="Haftam" />
      {bildirim}
    </div>
  );
}

/** İlk programı gelene dek Bugün'ün yerinde durur: önce günler, sonra bekleme. */
export function IlkHafta({ oturum }: { oturum: Oturum }) {
  const d = useHafta(oturum);
  const [bildirim, bildir] = useBildirim();
  const [degistir, setDegistir] = useState(false);
  const { veri: v } = d;
  const h = v?.bu;
  const baslik = h && h.hafta > v.tarih ? 'Gelecek haftan nasıl?' : 'Bu haftan nasıl?';
  if (!v || !h || !h.yanit || (degistir && !h.gorevler))
    return (
      <div className="sayfa bugun haftam sec">
        {!v || !h ? <Yukleniyor d={d} baslik="Bu haftan nasıl?" /> : (
          <>
            <header><h1>{baslik}<span>{haftaYazisi(h.hafta)}</span></h1></header>
            <GunSec key={h.hafta} oturum={oturum} v={v} hafta={h} cevrimdisi={d.cevrimdisi} yaz={d.yaz} bildir={bildir} bitti={() => { bildir(''); setDegistir(false); }} />
          </>
        )}
        {bildirim}
      </div>
    );
  const bos = !toplam(haftaSinirlari(v.sinir, h).filter((_, g) => g >= h.ilkGun));
  const [ust, alt] = h.gorevler ? ['Programın hazır', `${kisaTarih(h.hafta)} Pazartesi başlıyor.`]
    : d.bekleyen && (d.cevrimdisi || d.gonderilemedi) ? ['Seçimin henüz gitmedi', 'Bağlanınca koçuna göndereceğiz.']
    : bos ? [`${h.hafta > v.tarih ? 'Gelecek' : 'Bu'} hafta görevin yok`, 'Koçuna gitti. Günün açılırsa buradan değiştir.']
    : h.yanit === 'bilmiyor' ? ['Programın hazırlanıyor', 'Sorun değil. Şimdilik bu günlerle hazırlanır. Belli olunca buradan değiştir.']
    : ['Programın hazırlanıyor', 'Koçuna gitti. Hazırlanınca burada göreceksin.'];
  return (
    <div className="sayfa bugun menulu haftam">
      <header><h1>Bugün</h1></header>
      <main>
        <section className="bilgi">
          <h2>{ust}</h2>
          <p>{alt}</p>
          {h.gorevler ? <p>{h.gorevler.length} görevin var.</p> : <Dugme bos onClick={() => setDegistir(true)}>Günlerimi değiştir</Dugme>}
        </section>
        <div className="dip-baglar"><Cikis oturum={oturum} /></div>
      </main>
      <OgrenciMenusu bolum="Bugün" />
      {bildirim}
    </div>
  );
}

/** Çarşambadan pazara, Bugün ekranında: "Gelecek haftan aynı mı?" */
export function HaftaKarti({ d }: { d: HaftaDefteri }) {
  const { veri: v } = d;
  if (!v || v.ilkKez) return null;
  const { bu, gelecek } = v;
  if (!v.kart) {
    if (!gelecek.yanit || gelecek.gorevler) return null;
    const gitmedi = d.bekleyen && (d.cevrimdisi || d.gonderilemedi);
    return (
      <section className="gorusme">
        <div><strong>Gelecek haftan</strong><span className="soluk">{gitmedi ? 'Seçimin henüz gitmedi. Bağlanınca koçuna göndereceğiz.' : gelecek.yanit === 'bilmiyor' ? 'Şimdilik bu haftaki günlerinle hazırlanır. Belli olunca değiştir.' : 'Tamam, koçuna gitti.'}</span></div>
        <Dugme bos onClick={() => git('haftam/gelecek')}>Değiştir</Dugme>
      </section>
    );
  }
  const yanit = (y: 'ayni' | 'bilmiyor') => () => d.yaz({ tur: 'yanit', hafta: gelecek.hafta, yanit: y, gunler: gelecek.gunler });
  return (
    <section className="simdi hafta-karti">
      <h2>Gelecek haftan aynı mı?</h2>
      {bu.gunler.includes('dershane') && <div aria-hidden="true" className="serit-gun">{KISA_GUNLER.map((ad, g) => <span key={ad} className={bu.gunler[g] === 'dershane' ? 'dolu' : ''}>{ad}</span>)}</div>}
      <p><strong>{kartYazisi(gelecek.gunler)}</strong></p>
      <p className="neden">Yanıtlamazsan bu haftaki günlerin geçerli olur.</p>
      <div className="iki">
        <Dugme bos onClick={yanit('ayni')}>Aynı</Dugme>
        <Dugme className="sessiz" onClick={() => git('haftam/gelecek')}>Değişti</Dugme>
      </div>
      <Bag onClick={yanit('bilmiyor')}>Henüz bilmiyorum</Bag>
    </section>
  );
}
