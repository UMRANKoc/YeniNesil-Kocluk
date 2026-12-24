import { useEffect, useState } from 'react';
import { useKilit } from '../koc/Kilit';
import { KocDuzeni } from '../koc/KocDuzeni';
import { ProgramSekmeleri } from '../koc/ProgramSekmeleri';
import { sayiIyelik } from '../ortak/metin';
import type { Oturum } from '../ortak/oturum';
import { Bag, Dugme, useBildirim } from '../ortak/parcalar';
import { bugunTarihi, kisaTarih, saatYaz } from '../ortak/tarih';
import { git, yerineGit } from '../ortak/yol';
import type { KitapKonusu, KitapTesti, KocKitapIsi, KocKitapOgrencisi, KocKitapVerisi, OgrenciKitabi } from '../servis';
import { acikVar, isler, kontrolOnerisi, ondalik, ozet, sade, sahipsizKonular, siradaki, testSayisi, testSorusu, type Acik } from './mantik';
import { KocPenceresi, type KocAcik } from './KocPencereleri';
import { useKocKitaplari } from './useKocKitaplari';

type Yaz = (is: KocKitapIsi, mesaj: string, sonra?: () => void, geriAlinmaz?: boolean) => void;

/** sayfa: öğrencinin kimliği ya da "kutuphane". Telefonda tek sütun, bilgisayarda açılan iş sağda. */
export function Kitaplar({ oturum, sayfa }: { oturum: Oturum; sayfa?: string }) {
  const [bildirim, bildir] = useBildirim();
  const { veri: v, hata, mesgul, cevrimdisi, yenile, yaz } = useKocKitaplari(oturum, bildir);
  const [acik, setAcik] = useState<KocAcik | null>(null);
  const [ara, setAra] = useState('');
  const kilit = useKilit(oturum);
  useEffect(() => {
    setAcik(null);
    setAra('');
    document.querySelector('.koc main')?.scrollTo(0, 0);
  }, [sayfa]);

  if (kilit) return kilit;
  const kutuphane = sayfa === 'kutuphane';
  const o = v?.ogrenciler.find((x) => x.id === sayfa);
  const ac = (a: KocAcik) => {
    bildir('');
    setAcik(a);
  };
  const pencere = v && acik && (
    <KocPenceresi oturum={oturum} v={v} acik={acik} ac={setAcik} yaz={yaz} mesgul={mesgul} cevrimdisi={cevrimdisi} bildirim={bildirim} />
  );

  return (
    <KocDuzeni bolum="Program" pencere={pencere} bosYan="Bir teste, işe ya da düğmeye bas, burada açılsın. Kitaplar yerinde kalır." bildirim={bildirim}>
      {o ? (
        <header>
          <Bag className="kucuk duz" onClick={() => yerineGit('kitaplar')}><span aria-hidden="true">‹ </span>Kitaplar, öğrenciler</Bag>
          <h1>{o.ad} <span className="soluk">{o.sinif}{o.dershaneli ? ' · Dershaneli' : ''}</span></h1>
        </header>
      ) : (
        <>
          <header><h1>Kitaplar</h1></header>
          <ProgramSekmeleri simdi="Kitaplar" />
          <div className="cocuklar">
            <button type="button" aria-pressed={!kutuphane} onClick={() => yerineGit('kitaplar')}>Öğrenciler</button>
            <button type="button" aria-pressed={kutuphane} onClick={() => yerineGit('kitaplar/kutuphane')}>Kütüphane</button>
          </div>
        </>
      )}
      {cevrimdisi && v && <p className="uyari">İnternet yok. Son bilgiler {kisaTarih(bugunTarihi(new Date(v.alindi)))} {saatYaz(new Date(v.alindi))} itibarıyla. Bağlanınca değişiklik yapabilirsin.</p>}
      {!v && !hata && (
        <>
          <p role="status" className="satir"><strong>Kitaplar geliyor…</strong></p>
          <div aria-hidden="true" className="iskelet" />
          <div aria-hidden="true" className="iskelet" />
        </>
      )}
      {!v && hata && (
        <section className="bilgi">
          <h2>Şu{'\u00a0'}an açamadık.</h2>
          <p>{cevrimdisi ? 'İnternet yok. Bağlanınca açılır.' : 'Kayıtların duruyor.'}</p>
          <Dugme onClick={yenile}>Yeniden dene</Dugme>
        </section>
      )}
      {v && o && <Ogrenci key={o.id} v={v} o={o} ac={(a) => ac({ ...a, kisi: o.id })} yaz={yaz} kapali={mesgul || cevrimdisi} />}
      {v && kutuphane && <Kutuphane v={v} ara={ara} setAra={setAra} ac={ac} kapali={cevrimdisi} />}
      {v && !o && !kutuphane && (sayfa ? <p className="soluk">Bu öğrenci listede yok.</p> : <Ogrenciler v={v} ara={ara} setAra={setAra} />)}
    </KocDuzeni>
  );
}

const Arama = ({ ad, ara, setAra }: { ad: string; ara: string; setAra: (s: string) => void }) => (
  <label className="yazi">{ad}<input type="search" autoComplete="off" value={ara} onChange={(e) => setAra(e.target.value)} /></label>
);

function Ogrenciler({ v, ara, setAra }: { v: KocKitapVerisi; ara: string; setAra: (s: string) => void }) {
  const uyan = v.ogrenciler
    .filter((o) => sade(o.ad).includes(sade(ara)))
    .map((o) => ({ o, isleri: isler(o, v.ayar, v.tarih).map((x) => x.kisa) }))
    .sort((a, b) => Number(!a.isleri.length) - Number(!b.isleri.length));
  const yazi = (l: string[]) => {
    const m = l.slice(0, 3).join(', ') + (l.length > 3 ? ` ve ${l.length - 3} iş` : '');
    return m ? m[0].toLocaleUpperCase('tr') + m.slice(1) : 'Bekleyen iş yok';
  };
  const kalan = v.toplam - v.ogrenciler.length;
  return (
    <>
      <Arama ad="Öğrenci ara" ara={ara} setAra={setAra} />
      {uyan.length > 0 && (
        <div className="kisiler">
          {uyan.map(({ o, isleri }) => (
            <button type="button" key={o.id} onClick={() => git('kitaplar/' + o.id)}>
              <span><strong>{o.ad}</strong> <span className="soluk">{o.sinif}</span><small>{yazi(isleri)}</small></span>
              <span className="ac">Aç</span>
            </button>
          ))}
        </div>
      )}
      <p className="soluk">{!uyan.length ? 'Bu adla öğrenci yok.' : ara.trim() ? `${uyan.length} öğrenci bulundu.` : `Önce işi olanlar.${kalan > 0 ? ` ${kalan} öğrenci daha var.` : ''}`}</p>
    </>
  );
}

function Kutuphane({ v, ara, setAra, ac, kapali }: { v: KocKitapVerisi; ara: string; setAra: (s: string) => void; ac: (a: KocAcik) => void; kapali: boolean }) {
  const onaylar = v.ogrenciler.flatMap((o) => o.onay.filter((x) => !x.konusacak).map((x) => ({ o, x })));
  const uyan = v.raf.filter((r) => sade(`${r.ad} ${r.ders}`).includes(sade(ara)));
  const Ekle = <Dugme kapali={kapali} onClick={() => !kapali && ac({ tur: 'ekle' })}>Kitap ekle</Dugme>;
  return (
    <>
      {v.raf.length > 0 && <Arama ad="Kitap ya da ders ara" ara={ara} setAra={setAra} />}
      {onaylar.length > 0 && !ara.trim() && (
        <section className="oncelikli isler">
          <h2>{onaylar.length} kitap onay bekliyor</h2>
          {onaylar.map(({ o, x }) => (
            <button type="button" key={o.id + x.ad} onClick={() => ac({ tur: 'onay', kisi: o.id, ad: x.ad })}>
              <span><strong>{x.ad}</strong><small>{o.ad} bekliyor</small></span><span>Bak</span>
            </button>
          ))}
        </section>
      )}
      {v.raf.length ? Ekle : (
        <section className="bilgi">
          <h2>Kütüphane boş.</h2>
          <p>İlk kitabı bir kez eklemen yeter. Bütün öğrencilerin kullanır.</p>
          {Ekle}
        </section>
      )}
      {uyan.length > 0 && (
        <div className="kisiler raf">
          {uyan.map((r) => (
            <div key={r.id}>
              <strong>{r.ad}</strong>
              <small>{[r.ders, r.yayin, r.yil].filter(Boolean).join(' · ')}</small>
              <small>{r.sinif} · {r.program === '2018' ? '2018 programı' : 'Maarif Modeli'} · {testSayisi(r)} test</small>
              {r.belirsiz.length > 0 && <Bag className="kucuk" onClick={() => ac({ tur: 'belirsiz', raf: r.id })}>{r.belirsiz.length} testin konusu eksik. Tamamla</Bag>}
            </div>
          ))}
        </div>
      )}
      {v.raf.length > 0 && !uyan.length && <p className="soluk">Bulunamadı. Adını değiştir ya da kitabı ekle.</p>}
    </>
  );
}

function Ogrenci({ v, o, ac, yaz, kapali }: { v: KocKitapVerisi; o: KocKitapOgrencisi; ac: (a: Acik) => void; yaz: Yaz; kapali: boolean }) {
  const [hepsi, setHepsi] = useState(false);
  const [acikKitap, setAcikKitap] = useState('');
  const [ekKontrol, setEkKontrol] = useState(0);
  const x = ozet(o, v.ayar, v.tarih);
  const isleri = isler(o, v.ayar, v.tarih);
  const gorunen = hepsi ? isleri : isleri.slice(0, 3);
  // Bugün bakılanlar görüşme hakkından düşer, öğrenciye borç gibi görünmez.
  const bugunBakilan = o.kitaplar.flatMap((k) => k.konular.flatMap((c) => c.testler)).filter((t) => t.bakildi === v.tarih).length;
  const aday = kontrolOnerisi(o, v.tarih);
  const kontroller = aday.slice(0, Math.max(0, v.ayar.kontrol + ekKontrol - bugunBakilan));
  const sahipsiz = sahipsizKonular(o);

  const isKutusu = isleri.length > 0 && (
    <section className="oncelikli isler">
      <h2>Senden bekleyen {isleri.length} iş</h2>
      {gorunen.map((i) => (
        <button type="button" key={i.ad + i.not} onClick={() => ac(i.ac)}>
          <span><strong>{i.ad}</strong><small>{i.not}</small></span><span>Bak</span>
        </button>
      ))}
      {isleri.length > gorunen.length && <Bag className="kucuk" onClick={() => setHepsi(true)}>Diğer {isleri.length - 3} işi göster</Bag>}
    </section>
  );
  if (!o.kitaplar.length)
    return (
      <>
        {isKutusu}
        <section className="bilgi">
          <h2>{o.ad} henüz kitap eklemedi.</h2>
          <p>Kitapsız da program hazırlanır. Ders notu gelir.</p>
        </section>
      </>
    );
  return (
    <>
      {x.planli > 0 && (
        <section className="kutu plan-ozeti">
          <p className="buyuk-sayi">{x.planli} planlı testin {sayiIyelik(x.cozulen)} çözüldü</p>
          <small>{[`${x.sonuclu} sonuçlu`, `${x.once} önceden`, x.bekliyor && `${x.bekliyor} sonuç bekliyor`, x.yarim && `${x.yarim} yarım`, x.atlandi && `${x.atlandi} atlandı`].filter(Boolean).join(' · ')}</small>
          <div className="iki-uc">
            <p>
              <strong>{x.gereken === undefined ? 'Sınava az kaldı, hız yazılmıyor.' : x.son === undefined ? 'Tahmin için henüz erken.' : `Gereken: haftada ${ondalik(x.gereken)} test`}</strong>
              {x.gereken !== undefined && x.son !== undefined && <small>Son 4 haftada: haftada {ondalik(x.son)} test. Plandaki {x.konu} konuya göre tahmin.</small>}
              {sahipsiz.length > 0 && <small className="dikkat">Ana kitabı olmayan konu: {sahipsiz.join(', ')}.</small>}
            </p>
            {x.fazla > 0 && <Dugme bos className="kisa" kapali={kapali} onClick={() => !kapali && ac({ tur: 'azalt' })}>Planı azalt</Dugme>}
          </div>
        </section>
      )}
      {isKutusu}
      {x.sonuclu > 0 && (
        <section className="kutu bolum">
          <h2>{kontroller.length ? `Bu görüşmede ${kontroller.length} teste bak` : aday.length ? 'Bu görüşmenin kontrolü tamam' : 'Bakılacak yeni test yok'}</h2>
          <small>{x.sonuclu} sonuç girildi, {x.bakilan} tanesine baktın.{x.sonKontrol && ` Son: ${kisaTarih(x.sonKontrol)}`}</small>
          {kontroller.length > 0 && (
            <div className="yan-yana kontroller">
              {kontroller.map((t) => (
                <Dugme bos key={t.kitap + t.konu} onClick={() => ac({ tur: 'test', kitap: t.kitap, konu: t.konu, no: t.no })}>{t.konu}, Test {t.no}<small>{t.dogru}/{t.soru} doğru</small></Dugme>
              ))}
            </div>
          )}
          {!kontroller.length && aday.length > 0 && <Bag className="kucuk" onClick={() => setEkKontrol(bugunBakilan - v.ayar.kontrol + 1)}>Bir test daha</Bag>}
        </section>
      )}
      <section className="liste koc-kitaplari">
        <h2>Kitapları</h2>
        {o.kitaplar.map((k) => (
          <KitapKutusu
            key={k.id}
            k={k}
            acik={acikKitap === k.id}
            degis={() => setAcikKitap(acikKitap === k.id ? '' : k.id)}
            ac={ac}
            kapali={kapali}
            tur={(yeni) => {
              const mesaj = { ana: 'Ana kitap oldu. Aynı konunun eski kitabı plandan çıktı.', yedek: 'Yedek kitap oldu.', ara: 'Ara verildi. Çözdükleri duruyor.' }[yeni];
              yaz({ tur: 'kitapTuru', kisi: o.id, kitap: k.id, yeni }, mesaj + (yeni !== 'ana' && k.oto ? ' Önceki kitabın planı geri geldi.' : ''));
            }}
          />
        ))}
        <p className="soluk">9/12: 12 sorunun 9’u doğru. ✓: baktın. Kesik çizgi: planda yok.</p>
      </section>
    </>
  );
}

const TUR = { ana: '', yedek: 'Yedek kitap', ara: 'Ara verildi', bitti: 'Bitti' };

function KitapKutusu({ k, acik, degis, ac, tur, kapali }: { k: OgrenciKitabi; acik: boolean; degis: () => void; ac: (a: Acik) => void; tur: (t: 'ana' | 'yedek' | 'ara') => void; kapali: boolean }) {
  const testler = k.konular.flatMap((c) => c.testler);
  const planli = testler.filter((t) => t.plan);
  const ana = k.tur === 'ana';
  const cozulen = (l: KitapTesti[]) => l.filter((t) => t.durum === 'cozuldu' || t.durum === 'once').length;
  const say = (d: KitapTesti['durum'], y: string) => {
    const n = planli.filter((t) => t.durum === d).length;
    return n ? `${n} ${y}` : '';
  };
  const alt = ana ? [say('bekliyor', 'sonuç bekliyor'), say('yarim', 'yarım'), say('atlandi', 'atlandı')].filter(Boolean).join(' · ') || (cozulen(planli) ? 'Bekleyen yok' : 'Henüz başlanmadı') : `${cozulen(testler)} test çözüldü. Plana sayılmaz.`;
  const konuAlti = (c: KitapKonusu, x?: KitapTesti) => {
    if (c.gelmedi) return 'Sırası gelmedi';
    if (!ana) return TUR[k.tur];
    if (x) return x.durum === 'yarim' ? `Test ${x.no} yarım` : `Sırada Test ${x.no}`;
    return acikVar(c) ? 'Boş duran test var' : c.testler.some((t) => t.plan) ? 'Plandaki testler bitti' : 'Planda yok';
  };
  const dugmeler = ana ? [['Yedek yap', 'yedek'], ['Ara ver', 'ara']] as const : k.tur === 'bitti' ? [] : [['Ana kitap yap', 'ana']] as const;
  return (
    <div className={ana ? 'kutu' : 'kutu sakin'}>
      <button type="button" className="kitap-basligi" aria-expanded={acik} onClick={degis}>
        <span className="iki-uc"><strong>{k.ad}</strong><b>{ana ? `${cozulen(planli)} / ${planli.length}` : TUR[k.tur]}</b></span>
        {ana && planli.length > 0 && <span aria-hidden="true" className="ilerleme"><i style={{ width: `${(cozulen(planli) / planli.length) * 100}%` }} /></span>}
        <small>{alt}</small>
      </button>
      {acik && (
        <div className="kitap-ici">
          {k.konular.map((c) => {
            const x = siradaki(c);
            return (
              <div key={c.ad}>
                <p><strong>{c.ad}</strong> · {konuAlti(c, x)}</p>
                <div className="testler">
                  {c.testler.map((t) => {
                    const yazi = { cozuldu: `${t.dogru}/${testSorusu(c, t)}${t.bakildi ? ' ✓' : ''}`, once: 'önceden', bekliyor: 'sonuç?', yarim: 'yarım', atlandi: 'atlandı', bos: x?.no === t.no && ana && !c.gelmedi ? 'sırada' : '' }[t.durum];
                    return (
                      <button type="button" key={t.no} className={`${t.durum}${ana && !t.plan ? ' dis' : ''}`} aria-label={`${c.ad}, Test ${t.no}, ${yazi || 'boş'}${ana && !t.plan ? ', planda yok' : ''}`} onClick={() => ac({ tur: 'test', kitap: k.id, konu: c.ad, no: t.no })}>
                        {t.no}<small>{yazi}</small>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
          {dugmeler.length > 0 && <div className="yan-yana">{dugmeler.map(([ad, yeni]) => <Dugme bos className="kisa" key={ad} kapali={kapali} onClick={() => !kapali && tur(yeni)}>{ad}</Dugme>)}</div>}
        </div>
      )}
    </div>
  );
}
