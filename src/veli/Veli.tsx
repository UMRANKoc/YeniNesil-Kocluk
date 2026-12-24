import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Cikis } from '../ortak/Cikis';
import { iyelik, saatte, yonelme } from '../ortak/metin';
import { netYaz, sayimlar, toplamNet } from '../ortak/net';
import type { Oturum } from '../ortak/oturum';
import { Bag, Dugme, useBildirim, useIslem } from '../ortak/parcalar';
import { Pencere } from '../ortak/Pencere';
import { bugunTarihi, haftaYazisi, kisaTarih, saatYaz } from '../ortak/tarih';
import { git, yerineGit } from '../ortak/yol';
import type { GorevSonu, PlanDersi, VeliBilgisi } from '../servis';
import { Denemeler } from './Denemeler';
import { anYazisi, bekleyenOzet, egilimYazisi, haftaSonucu, kocYazisi, ozetAcilisi } from './mantik';
import { useVeli } from './useVeli';
import { SORULAR } from '../yoklama/mantik';
import { VeliMenusu } from './VeliMenusu';
import { KisitKarti } from './VeliHesap';

type Acik = { tur: 'plan'; hafta: string; plan: PlanDersi[] } | { tur: 'paylas' } | { tur: 'sorular' };

/** Velinin ekranı. Öğrenci hesabıyla açılınca aynısının önizlemesidir. */
export function Veli({ oturum, denemeler }: { oturum: Oturum; denemeler: boolean }) {
  const b = useVeli(oturum);
  const [bildirim, bildir] = useBildirim();
  const [acik, setAcik] = useState<Acik | null>(null);
  const islem = useIslem();
  const ana = useRef<HTMLElement>(null);
  const oniz = oturum.rol === 'ogrenci';
  const { veri: v, hal } = b;
  const bekleyen = v?.bekleyen;

  useEffect(() => void ana.current?.scrollTo(0, 0), [denemeler, b.secili]);

  const mesajAc = () => git('mesajlar' + (v && !oniz ? `/${oturum.kullaniciAdi}_${v.cocuk.id}` : ''));
  const ac = (i: number) => () => {
    if (i === 2) mesajAc();
    else if (i === 3) git('randevu');
    else if (oniz) yerineGit(i ? 'velim/denemeler' : 'velim');
    else if (i) git('denemeler');
    else yerineGit('');
  };
  const kapat = () => {
    islem.iptal();
    setAcik(null);
  };
  const paylas = () =>
    islem.calistir(() => b.paylas(bekleyen!.sinav.id), () => {
      setAcik(null);
      yerineGit('velim/denemeler');
      bildir('Paylaşıldı. Velin artık görebilir.');
    });

  return (
    <div className="koc veli">
      {oniz && (
        <div className="onizleme">
          <div>
            <Bag className="kucuk duz" onClick={() => git('')}><span aria-hidden="true">‹ </span>Geri dön</Bag>
            <strong>{v?.biten?.acilmadi && !denemeler ? `Velin bunu bugün ${saatte(v.ozetSaati)} görecek.` : 'Velin bu ekranı görüyor.'}</strong>
            <p>Günlük işaretlerin, giriş saatin ve koçunla yazışman burada yok.</p>
          </div>
        </div>
      )}

      <main ref={ana}>
        <div className="sutun">
          {bekleyen && (
            <section className="bekleyen">
              <p className="soluk">Yalnız sen ve koçun görüyorsunuz</p>
              <strong>{kisaTarih(bekleyen.sinav.tarih)} {bekleyen.tur} denemen: {netYaz(toplamNet(bekleyenin(v), bekleyen.sinav.dersler))} net</strong>
              <p>{sayimYazisi(v, bekleyen.sinav.dersler)} {buyut(anYazisi(bekleyen.acilis, v.tarih))} velinde açılacak.</p>
              <Dugme bos onClick={() => (b.cevrimdisi ? bildir('Paylaşmak için internet gerekiyor.') : setAcik({ tur: 'paylas' }))}>Şimdi paylaş</Dugme>
            </section>
          )}

          {v && v.cocuklar.length > 1 && (
            <>
              <div role="group" aria-label="Çocuğunuzu seçin" className="cocuklar">
                {v.cocuklar.map((c) => <button type="button" key={c.id} aria-pressed={c.id === v.cocuk.id} onClick={() => b.sec(c.id)}>{c.ad}</button>)}
              </div>
              {/* Hangi çocuk seçili olursa olsun bugünkü görüşme kaçmasın. */}
              {v.gorusmeler.filter((g) => g.cocuk !== v.cocuk.id).map((g) => <section key={g.cocuk}><strong>Bugün {g.saat}: {iyelik(g.ad)} {v.koc} ile görüşmesi</strong></section>)}
            </>
          )}

          <header>
            <h1>{v ? <>{v.cocuk.ad} <span>{v.cocuk.sinif}</span></> : denemeler ? 'Denemeler' : 'Haftalık özet'}</h1>
            {v && <p>{denemeler ? 'Denemeler' : v.biten ? `Biten hafta: ${haftaYazisi(v.biten.hafta)}` : 'Haftalık özet'}</p>}
          </header>

          <KisitKarti />
          {b.cevrimdisi && v && <p className="uyari">İnternet yok. En son {kisaTarih(bugunTarihi(new Date(v.alindi)))} {saatte(saatYaz(new Date(v.alindi)))} açılan bilgileri {oniz ? 'görüyorsun' : 'görüyorsunuz'}.</p>}

          {!v && hal === 'yukleniyor' && (
            <>
              <p role="status" className="satir"><strong>{denemeler ? 'Denemeler açılıyor…' : 'Özet açılıyor…'}</strong></p>
              <div aria-hidden="true" className="iskelet kart" />
              <div aria-hidden="true" className="iskelet" />
              <div aria-hidden="true" className="iskelet" />
            </>
          )}

          {!v && hal === 'hata' && (
            <section className="bilgi">
              <h2>{denemeler ? 'Denemeleri' : 'Özeti'} şu{'\u00a0'}an açamadık.</h2>
              <p>{b.cevrimdisi ? 'İnternet yok. Bağlanınca açılır.' : 'Bilgiler duruyor.'}</p>
              <Dugme onClick={b.yenile}>{oniz ? 'Yeniden dene' : 'Yeniden deneyin'}</Dugme>
            </section>
          )}

          {v && !denemeler && <Ozet v={v} denemeAc={ac(1)} planAc={(hafta, plan) => setAcik({ tur: 'plan', hafta, plan })} />}
          {v && denemeler && <Denemeler key={v.cocuk.id} v={v} />}

          {v && (
            <>
              <div className="kapilar">
                <Dugme bos kapali={oniz} onClick={() => !oniz && mesajAc()}>{yonelme(v.koc)} yazın</Dugme>
                <Dugme bos kapali={oniz} onClick={() => !oniz && git('randevu')}>Randevu alın</Dugme>
                <p className="not">{oniz ? 'Bu iki düğme yalnız velinde çalışır.' : `${v.koc} hafta içi 24 saat içinde yanıtlar.`}</p>
              </div>
              {!denemeler && <p className="not">Bu özeti site hazırladı. Günlük işaretleri, hangi gün çalışamadığını ve görevlerin neden yapılmadığını göstermiyoruz; çocuğunuz koçuna rahatça anlatabilsin.</p>}
              {!denemeler && (
                <section className="yoklama-aciklama">
                  <strong>{v.kocIzinli ? `${v.koc} ${v.kocIzinli === 'bugun' ? 'bugün' : 'bu hafta'} izinli` : 'Haftalık yoklama'}</strong>
                  <p>{v.kocIzinli ? 'Dönene kadar yoklama yok. Mesajınıza dönünce bakacak.' : 'Haftada bir uyku, stres, odak ve motivasyonunu soruyoruz. Yanıtları koçu görür, size gösterilmez; rahatça yazabilsin. Güvenliğinden endişe ederse gereken yetişkine haber verebilir.'}</p>
                  <Bag className="kucuk" onClick={() => setAcik({ tur: 'sorular' })}>Dört soruyu gör</Bag>
                  <p>Evde fark ettiğiniz bir değişiklik varsa koça yazabilirsiniz.</p>
                </section>
              )}
              {!denemeler && <p className="not">Test ayrıntısını koçu izliyor. Yeni kitap almadan koça yazabilirsiniz.</p>}
            </>
          )}

          {oniz && v && (
            <section className="yanlis">
              <strong>Yanlış bir şey mi var?</strong>
              <Dugme bos onClick={mesajAc}>Koçuma yaz</Dugme>
            </section>
          )}
          {!oniz && <div className="dip-baglar"><Bag className="kucuk duz" onClick={() => git('hesabim')}>Hesabım</Bag><Cikis oturum={oturum} siz /></div>}
        </div>
      </main>

      <VeliMenusu bolum={Number(denemeler)} oniz={oniz} ac={(i) => ac(i)()} />

      {acik?.tur === 'sorular' && (
        <Pencere ust="Son 7 gün için, 1 ile 10 arası" baslik="Çocuğunuza sorduklarımız" kapat={kapat}>
          {SORULAR.map((s) => <p key={s.ad}><strong>{s.metin}</strong></p>)}
          <p>Her soruyu geçebilir. Ne yanıtladığını sormayın.</p>
          <Bag className="duz" onClick={kapat}>Kapat</Bag>
        </Pencere>
      )}
      {acik?.tur === 'plan' && (
        <Pencere baslik={`${haftaYazisi(acik.hafta)} planı`} kapat={kapat}>
          <p>{acik.plan.length ? 'Planlanan görevler, ders ders. Günleri ve günlük işaretleri' : 'Bu hafta görev planlanmadı. Günleri ve günlük işaretleri'} burada göstermiyoruz. Dershane devamsızlığını buradan izlemiyoruz, kurumdan öğrenebilirsiniz.</p>
          {acik.plan.map((g) => (
            <div className="plan-dersi" key={g.ders}>
              <strong>{g.ders}</strong>
              {g.isler.map((x, i) => <div key={i}>{x}</div>)}
            </div>
          ))}
          <Dugme bos onClick={kapat}>Kapat</Dugme>
        </Pencere>
      )}
      {acik?.tur === 'paylas' && bekleyen && (
        <Pencere baslik="Velin bu denemeyi şimdi görecek." kapat={kapat}>
          <p>{kisaTarih(bekleyen.sinav.tarih)} {bekleyen.tur} denemen, {netYaz(toplamNet(bekleyenin(v), bekleyen.sinav.dersler))} net. Paylaşınca geri alınamaz.</p>
          {islem.uyari && <p role="alert" className="uyari">{islem.uyari.metin}</p>}
          <Dugme kapali={islem.mesgul} onClick={paylas}>{islem.mesgul ? 'Paylaşılıyor…' : 'Paylaş'}</Dugme>
          <Dugme bos onClick={kapat}>Vazgeç</Dugme>
        </Pencere>
      )}
      {!acik && bildirim}
    </div>
  );
}

const buyut = (s: string) => s[0].toLocaleUpperCase('tr') + s.slice(1);

/** Bekleyen denemenin sınavı: YKS'de TYT ya da AYT. */
const bekleyenin = (v: VeliBilgisi) => (v.bekleyen?.tur === 'AYT' && v.ayt ? v.ayt : v.sinav);

function sayimYazisi(v: VeliBilgisi, dersler: VeliBilgisi['sinav']['sinavlar'][number]['dersler']) {
  const s = sayimlar(bekleyenin(v), dersler);
  return `${s.dogru} doğru, ${s.yanlis} yanlış, ${s.bos} boş.`;
}

function Ozet({ v, denemeAc, planAc }: { v: VeliBilgisi; denemeAc: () => void; planAc: (hafta: string, plan: PlanDersi[]) => void }) {
  const s = haftaSonucu(v);
  const koc = kocYazisi(v);
  const bekleyen = bekleyenOzet(v);
  const { suren, gelecek, kamplar } = v;
  const planDugmesi = (ad: string, hafta: string, plan: PlanDersi[]) => <Dugme bos onClick={() => planAc(hafta, plan)}>{ad}</Dugme>;
  return (
    <>
      {bekleyen && <Kart sakin><strong>{bekleyen} özeti bugün {saatte(v.ozetSaati)} açılır. Aşağıda önceki haftanın özeti var.</strong></Kart>}
      {v.gorusmeler.filter((g) => g.cocuk === v.cocuk.id).map((g) => (
        <Kart key={g.cocuk}><strong>Bugün {g.saat}: {v.koc} ile görüşme</strong></Kart>
      ))}

      <section className="sayilar">
        {s ? (
          <>
            <h2>{s.baslik}</h2>
            <div aria-hidden="true" className="kutular">{s.kutular.map((k, i) => <Sekil key={i} son={k} />)}</div>
            <ul>{s.durumlar.map((d) => <li key={d.son}><Sekil son={d.son} /><span>{d.yazi}</span></li>)}</ul>
            {s.onceki && <p>{s.onceki}</p>}
            {s.sonucNotu && <p>Sonucu girilmedi, yapılmadı demek değildir.</p>}
          </>
        ) : (
          <><h2>İlk hafta sürüyor.</h2><p>İlk özet {ozetAcilisi(suren.hafta, v.ozetSaati)} açılır.</p></>
        )}
      </section>

      {suren.gecGun && <p className="uyari"><strong>Bu haftanın programı {suren.gecGun} gün geç gönderildi.</strong> Gecikme öğrenciden kaynaklanmadı.</p>}

      <Kart baslik={koc.baslik}><p>{koc.metin}</p>{koc.alt && <p className="soluk">{koc.alt}</p>}</Kart>
      <Kart sakin baslik="Evde"><p>Bir kez sorun: “Bu hafta sana nasıl kolaylık sağlayayım?” Sonra dinleyin.</p></Kart>
      <Kart baslik="Denemeler">{v.ayt ? <><p><strong>TYT:</strong> {egilimYazisi(v.sinav).metin}</p><p><strong>AYT:</strong> {egilimYazisi(v.ayt).metin}</p></> : <p>{egilimYazisi(v.sinav).metin}</p>}<Dugme bos onClick={denemeAc}>Denemeleri aç</Dugme></Kart>

      <Kart baslik={`${haftaYazisi(suren.hafta)} sürüyor`}>
        {suren.plan ? (
          <>
            {s && <p>Özeti {ozetAcilisi(suren.hafta, v.ozetSaati)} açılır.</p>}
            {suren.neden && <p><strong>Bu hafta neden böyle?</strong> {suren.neden}</p>}
            {planDugmesi('Haftanın planını aç', suren.hafta, suren.plan)}
          </>
        ) : (
          <p>İlk program hazırlanıyor. Gönderilince burada açılır.</p>
        )}
        {gelecek && suren.plan && (gelecek.plan
          ? planDugmesi(`${haftaYazisi(gelecek.hafta)} planını aç`, gelecek.hafta, gelecek.plan)
          : <p className="soluk">{haftaYazisi(gelecek.hafta)} programı hazırlanıyor. Gönderilince burada açılır.</p>)}
      </Kart>
      {kamplar.map((k) => (
        <Kart key={k.ad} baslik={k.ad}>
          <p>Tahmini bitiş {kisaTarih(k.bitis)}.{k.ilk && ` İlk tarih ${kisaTarih(k.ilk)} idi.`}</p>
          {k.neden && <p>Neden: {k.neden}.</p>}
        </Kart>
      ))}
    </>
  );
}

export const Kart = ({ baslik, sakin, children }: { baslik?: string; sakin?: boolean; children: ReactNode }) => (
  <section className={sakin ? 'sakin' : undefined}>{baslik && <h2>{baslik}</h2>}{children}</section>
);

/** Durumlar renkle değil şekille ayrılır. */
function Sekil({ son }: { son: GorevSonu }) {
  const dolu = son === 'yapildi';
  const cizgi = { yapildi: 'M6.5 12.5l4 4 7-8', sonucsuz: 'M6.5 12.5l4 4 7-8', yarim: '', yarimDevir: '', devir: 'M6.5 12h11M13 7.5l4.5 4.5-4.5 4.5', cikarildi: 'M8 8l8 8M16 8l-8 8', karar: 'M7 12h.01M12 12h.01M17 12h.01', mazeret: 'M7.5 12h9' }[son];
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" strokeLinecap="round" strokeLinejoin="round">
      <rect x="1.5" y="1.5" width="21" height="21" rx="5" fill={dolu ? '#fff' : 'none'} stroke="#fff" strokeWidth="2" />
      {cizgi ? <path d={cizgi} stroke={dolu ? '#0b5563' : '#fff'} strokeWidth="2.6" /> : <path d="M2 12h20v5.5a4.5 4.5 0 0 1-4.5 4.5h-11A4.5 4.5 0 0 1 2 17.5z" fill="#fff" />}
    </svg>
  );
}
