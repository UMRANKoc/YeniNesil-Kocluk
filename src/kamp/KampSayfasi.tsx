import { useState } from 'react';
import { sayiBelirtme } from '../ortak/metin';
import type { Oturum } from '../ortak/oturum';
import { Bag, Dugme } from '../ortak/parcalar';
import { kisaTarih } from '../ortak/tarih';
import { git } from '../ortak/yol';
import { gunAdi, GUNLER } from '../program/mantik';
import type { Kamp, KampVerisi, KampVideosu } from '../servis';
import { bekleyisYazisi, Cubuk, TakilmaDugmeleri, type KampYaz } from './Kamplar';
import { durum, enCokTempo, haftaSatirlari, konular, oburleri, sayacYazisi, suruyor as suruyorMu, videoIsi } from './mantik';
import { DurdurPenceresi, NedenPenceresi, TempoPenceresi, YerinePenceresi } from './Pencereler';

type Acik = 'neden' | 'tempo' | 'durdur' | { yerine: KampVideosu };

export function KampSayfasi({ oturum, v, k, yaz, sor, testAc, baskasina, kapali }: { oturum: Oturum; v: KampVerisi; k: Kamp; yaz: KampYaz; sor: () => void; testAc: () => void; baskasina: () => void; kapali: boolean }) {
  const d = durum(v, k);
  const { ogrenci: o, hesap, takilan, kayma } = d;
  const suruyor = suruyorMu(k);
  const siradaki = k.videolar.find((x) => !x.bitti);
  const [konu, setKonu] = useState(suruyor && !k.yeni ? siradaki?.konu : undefined);
  const [acik, setAcik] = useState<Acik | null>(null);
  const ac = (a: Acik) => () => !kapali && setAcik(a);
  const kapat = () => setAcik(null);
  const isaretli = k.videolar.filter((x) => x.bitti === 'isaret').length;
  const olculen = d.bitti - isaretli;
  const satirlar = haftaSatirlari(d.buHafta);

  function surdur() {
    if (kapali) return;
    const enCok = enCokTempo(v.ayar, o, oburleri(v, o.id, k.id));
    if (enCok < k.tempo) setAcik('tempo');
    else yaz({ ...k, durdu: undefined }, 'Kamp sürüyor. Bitiş tarihi yenilendi.');
  }

  return (
    <>
      <header>
        <p>{o.sinif} · {o.dershaneli ? 'Dershaneli' : 'Dershaneye gitmiyor'}</p>
        <h1>{o.ad}</h1>
        <p>{k.ad}</p>
      </header>

      {k.yeni && suruyor && <p className="kutu">{o.ad} henüz görmüyor. Videolar {kisaTarih(d.ilkHafta)} haftasının önerisine girer, haftalık programı gönderince görür.</p>}
      {k.durdu && <p className="kutu">Kamp durdu. Kalan videolar programa önerilmiyor. Bitenler kaybolmadı.</p>}
      {k.bitti && <p className="kutu">Kamp {kisaTarih(k.bitti)} günü bitti.</p>}

      {takilan && (
        <section className="oncelikli beklenen">
          <h2>{takilan.konu} {takilan.no}. videoda takıldı</h2>
          <p>{bekleyisYazisi(k, takilan.takildi!, v.tarih)} Test ve sıradaki video da bekliyor.</p>
          <TakilmaDugmeleri k={k} kapali={kapali} sor={sor} testAc={testAc} />
        </section>
      )}
      {!k.durdu && k.videolar.filter((x) => x.acilmiyor).map((x) => (
        <section className="oncelikli beklenen" key={x.id}>
          <h2>{x.konu} {x.no}. video açılmıyor</h2>
          <p>YouTube’dan silinmiş ya da gizlenmiş. Programa konmayacak.</p>
          <div className="yan-yana">
            <Dugme bos kapali={kapali} onClick={ac({ yerine: x })}>Yerine video seç</Dugme>
            <Dugme className="sessiz" kapali={kapali} onClick={() => !kapali && yaz({ ...k, videolar: k.videolar.filter((y) => y.id !== x.id) }, 'Video çıkarıldı. Bitiş tarihi yenilendi.')}>Çıkar</Dugme>
          </div>
        </section>
      ))}

      <section className="kutu">
        <h2 className="buyuk-sayi">{sayacYazisi(k)}</h2>
        <Cubuk k={k} />
        <ul className="aciklama">
          <li>{d.pekisti} pekişti</li>
          <li>{d.bitti - d.pekisti} testi bekliyor</li>
          <li>{d.kalan} kaldı</li>
        </ul>
        {d.bitti > 0 && <p className="soluk">Videosu biten {d.bitti}: {[olculen && `${sayiBelirtme(olculen)} site ölçtü`, isaretli && `${sayiBelirtme(isaretli)} öğrenci işaretledi`].filter(Boolean).join(', ')}. Pekişti: videonun testi de çözüldü.</p>}
      </section>

      {suruyor && (
        <>
          <section className="kutu">
            <p className="soluk">Tahmini bitiş</p>
            <h2 className="buyuk-sayi">{kisaTarih(hesap.bitis)} {!k.yeni && <small className={kayma > 0 ? 'dikkat' : undefined}>{kayma > 0 ? `${kayma} gün kaydı` : kayma < 0 ? `${-kayma} gün erken` : 'Zamanında'}</small>}</h2>
            <p>{kayma !== 0 && `İlk tarih ${kisaTarih(k.ilk)}. `}En geç {kisaTarih(k.enGec)}. Haftada {k.tempo} video.</p>
            {d.asti ? (
              <>
                <p className="dikkat">En geç tarih aşıldı. Yeni tarihi onaylaman gerekiyor.</p>
                <Dugme bos kapali={kapali} onClick={ac('neden')}>Yeni tarihi onayla</Dugme>
              </>
            ) : kayma > 0 && (
              <>
                <div className="iki-uc"><span>Neden: {k.neden}</span><Bag className="kucuk" onClick={ac('neden')}>Değiştir</Bag></div>
                <p className="soluk">Tarih ve neden velinin haftalık özetinde de yazar.</p>
              </>
            )}
          </section>

          <section className="kutu">
            <h2>{kisaTarih(d.ilkHafta)} haftası</h2>
            {takilan && <p>Yanıtını bekliyor. Testi açınca bu hafta dolar.</p>}
            {satirlar.map((s) => (
              <div className="hafta-satiri" key={s.i}>
                <strong>{GUNLER[s.gun]}</strong>
                <span>{s.video.konu} {s.video.no}. {s.test ? 'videonun testi' : 'video'}</span>
                <span className="soluk">{!s.test && `${videoIsi(v.ayar, s.video.dk, k.hiz)} dk`}</span>
              </div>
            ))}
            <Dugme bos onClick={() => git('program')}>Haftalık programı aç</Dugme>
          </section>

          <section className="kutu sakin">
            <h2>{o.ad} bunu görür</h2>
            <p>{takilan ? 'Koçuna iletildi. Bu sırada sıradaki görevine geç.' : k.yeni ? 'Henüz bir şey görmüyor.' : siradaki ? `Kaldığın yer: ${siradaki.konu} ${siradaki.no}. video.` : 'Videoların bitti, son testini çöz.'}</p>
            <p className="soluk">Gecikme günü, tarih ve kalan video sayısı ana ekranında yazmaz.</p>
          </section>
        </>
      )}

      <section className="kutu konu-listesi">
        {konular(k).map((ad) => {
          const l = k.videolar.filter((x) => x.konu === ad);
          const n = l.filter((x) => x.test).length;
          return (
            <div key={ad}>
              <button type="button" className="iki-uc" aria-expanded={konu === ad} onClick={() => setKonu(konu === ad ? undefined : ad)}>
                <strong>{ad}</strong>
                <span className="soluk">{n === l.length ? `Pekişti, ${n} video` : `${n}/${l.length} pekişti`} <b aria-hidden="true">{konu === ad ? '−' : '+'}</b></span>
              </button>
              {konu === ad && l.map((x) => {
                const h = d.buHafta.find((p) => p.video.id === x.id);
                return <div className="iki-uc video" key={x.id}><span>{x.no}. video<small className={x.acilmiyor || x.takildi !== undefined ? 'dikkat' : undefined}>{videoDurumu(x, h?.gun !== undefined ? `${kisaTarih(d.ilkHafta)} haftası, ${gunAdi(h.gun)}` : '')}</small></span><span className="soluk">{x.dk} dk</span></div>;
              })}
            </div>
          );
        })}
      </section>

      <div className="dugmeler">
        {suruyor && <Dugme bos kapali={kapali} onClick={ac('tempo')}>Tempoyu değiştir</Dugme>}
        {k.durdu && <Dugme kapali={kapali} onClick={surdur}>Kampı sürdür</Dugme>}
        <Dugme bos kapali={kapali} onClick={() => !kapali && baskasina()}>Başka öğrenciye ver</Dugme>
        {suruyor && <Dugme bos kapali={kapali} onClick={ac('durdur')}>Kampı durdur</Dugme>}
      </div>

      {acik === 'neden' && <NedenPenceresi v={v} k={k} yaz={yaz} kapat={kapat} />}
      {acik === 'tempo' && <TempoPenceresi v={v} k={k} yaz={yaz} kapat={kapat} />}
      {acik === 'durdur' && <DurdurPenceresi v={v} k={k} yaz={yaz} kapat={kapat} />}
      {typeof acik === 'object' && acik && <YerinePenceresi oturum={oturum} v={v} k={k} video={acik.yerine} yaz={yaz} kapat={kapat} />}
    </>
  );
}

function videoDurumu(x: KampVideosu, sira: string) {
  if (x.acilmiyor) return 'Açılmıyor';
  if (x.takildi !== undefined) return 'Takıldı, testi bekliyor';
  const nasil = x.bitti === 'isaret' ? 'öğrenci işaretledi' : 'site ölçtü';
  if (x.test) return `Pekişti · ${nasil}`;
  if (x.bitti) return `Bitti, ${nasil} · testi ${x.testAcildi ? 'açıldı' : 'bekliyor'}`;
  return sira ? `Sırada · ${sira}` : 'Sırada';
}
