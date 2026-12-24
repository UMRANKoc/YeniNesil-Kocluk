import { useEffect, useState, type ReactNode } from 'react';
import { KocDuzeni } from '../koc/KocDuzeni';
import { useGenis } from '../koc/Cerceve';
import { ProgramSekmeleri } from '../koc/ProgramSekmeleri';
import { useKilit } from '../koc/Kilit';
import { oturumDeposu, type Oturum } from '../ortak/oturum';
import { Bag, Dugme, useBildirim } from '../ortak/parcalar';
import { bugunTarihi, kisaTarih, saatYaz } from '../ortak/tarih';
import { bulunma, kucuk } from '../ortak/metin';
import { git, yerineGit } from '../ortak/yol';
import { servis, type Kamp, type KampVerisi } from '../servis';
import { KampEkle } from './KampEkle';
import { KampSayfasi } from './KampSayfasi';
import { bosEkleme, durum, ogrencisi, sayacYazisi, suruyor, type Ekleme } from './mantik';
import { SorPenceresi } from './Pencereler';
import { useKamplar } from './useKamplar';

/** Kamptaki bir değişikliği kaydeder, bildirimden geri alınabilir. */
export type KampYaz = (yeni: Kamp, mesaj: string, giden?: string) => void;

/** sayfa: kampın kimliği ya da "ekle". Telefonda tek sütun, bilgisayarda liste solda. */
export function Kamplar({ oturum, sayfa }: { oturum: Oturum; sayfa?: string }) {
  const depo = oturumDeposu(oturum);
  const [bildirim, bildir] = useBildirim();
  const { veri: v, hata, mesgul, cevrimdisi, yenile, kaydet } = useKamplar(oturum, bildir);
  const [ara, setAra] = useState('');
  const [sorulan, setSorulan] = useState<Kamp | null>(null);
  // YouTube'a gidip bağlantıyı kopyalarken yarım kalan ekleme durur.
  const [ekleme, setEkleme] = useState(() => depo.oku<Ekleme>('kamp-ekle') ?? bosEkleme());
  const genis = useGenis();
  const kilit = useKilit(oturum);

  const eklemeYaz = (e: Ekleme) => {
    depo.yaz('kamp-ekle', e);
    setEkleme(e);
  };
  useEffect(() => void document.querySelector(genis ? '.koc aside' : '.koc main')?.scrollTo(0, 0), [sayfa, ekleme.adim]);

  if (kilit) return kilit;

  const yaz: KampYaz = (yeni, mesaj, giden) => {
    const eski = v!.kamplar.find((k) => k.id === yeni.id)!;
    // Giden mesaj geri alınmaz.
    const geriAl = () => void kaydet(() => servis.kampYaz(oturum, eski), (x) => x, () => bildir('Geri alındı.'));
    void kaydet(() => servis.kampYaz(oturum, yeni, giden), (x) => x, () => bildir(mesaj, giden ? undefined : geriAl));
  };
  const ekleAc = () => {
    eklemeYaz(ekleme.kaynak?.tur === 'kamp' ? bosEkleme() : ekleme);
    git('kamplar/ekle');
  };
  const kamp = v?.kamplar.find((k) => k.id === sayfa);
  const testAc = (k: Kamp) =>
    yaz({ ...k, soruldu: undefined, videolar: k.videolar.map((x) => (x.takildi === undefined ? x : { ...x, takildi: undefined, testAcildi: true })) }, `Testi açıldı. ${kisaTarih(durum(v!, k).ogrenci.ilkHafta)} haftasının ilk gününe girdi.`);

  let ic: ReactNode = null;
  if (v && sayfa === 'ekle')
    ic = (
      <KampEkle
        oturum={oturum}
        v={v}
        e={ekleme}
        yaz={eklemeYaz}
        mesgul={mesgul}
        cevrimdisi={cevrimdisi}
        kur={(yeni) => {
          const ad = v.ogrenciler.find((o) => o.id === yeni.ogrenciId)!.ad;
          void kaydet(() => servis.kampKur(oturum, yeni), (s) => s.veri, ({ id }) => {
            const taslak = ekleme;
            eklemeYaz(bosEkleme());
            yerineGit('kamplar/' + id);
            bildir(`Kamp kuruldu. ${ad} henüz görmüyor.`, () => void kaydet(() => servis.kampSil(oturum, id), (x) => x, () => {
              eklemeYaz(taslak);
              yerineGit('kamplar/ekle');
            }));
          });
        }}
      />
    );
  else if (v && kamp)
    ic = (
      <KampSayfasi
        key={kamp.id}
        oturum={oturum}
        v={v}
        k={kamp}
        yaz={yaz}
        sor={() => setSorulan(kamp)}
        testAc={() => testAc(kamp)}
        kapali={mesgul || cevrimdisi}
        baskasina={() => {
          eklemeYaz({ ...bosEkleme(), kaynak: { id: kamp.id, ad: kamp.ad, tur: 'kamp' } });
          git('kamplar/ekle');
        }}
      />
    );
  else if (v && sayfa) ic = <p className="soluk">Bu kamp artık yok.</p>;

  const yan = ic && (
    <div className="kamp">
      {!(sayfa === 'ekle' && ekleme.adim > 1) && <Bag className="kucuk duz geri" onClick={() => yerineGit('kamplar')}><span aria-hidden="true">‹ </span>Kamplar</Bag>}
      {ic}
    </div>
  );
  const uyari = cevrimdisi && v && <p className="uyari">İnternet yok. Son bilgiler {kisaTarih(bugunTarihi(new Date(v.alindi)))} {saatYaz(new Date(v.alindi))} itibarıyla. Bağlanınca değişiklik yapabilirsin.</p>;

  return (
    <KocDuzeni bolum="Program" pencere={genis ? yan : null} bosYan="Soldan bir kamp seç, burada açılsın." bildirim={bildirim}>
      {!genis && yan ? <>{uyari}{yan}</> : (
        <>
          <header className="iki-uc">
            <div><p>Program</p><h1>Kamplar</h1></div>
            {v && v.kamplar.length > 0 && <Dugme className="kisa" kapali={cevrimdisi} onClick={() => !cevrimdisi && ekleAc()}>Kamp ekle</Dugme>}
          </header>
          <ProgramSekmeleri simdi="Kamplar" />
          {uyari}
          {!v && hata && (
            <section className="bilgi">
              <h2>Kampları şu{'\u00a0'}an açamadık.</h2>
              <p>{cevrimdisi ? 'İnternet yok. Bağlanınca açılır.' : 'Bilgiler duruyor.'}</p>
              <Dugme onClick={yenile}>Yeniden dene</Dugme>
            </section>
          )}
          {!v && !hata && (
            <>
              <p role="status" className="satir"><strong>Kamplar geliyor…</strong></p>
              <div aria-hidden="true" className="iskelet" />
              <div aria-hidden="true" className="iskelet" />
            </>
          )}
          {v && !v.kamplar.length && (
            <section className="bilgi">
              <h2>Henüz kamp yok.</h2>
              <p>Bir YouTube listesi yapıştır; videoları seçip öğrencinin haftalarına dağıtalım.</p>
              <Dugme kapali={cevrimdisi} onClick={() => !cevrimdisi && ekleAc()}>Kamp ekle</Dugme>
            </section>
          )}
          {v && v.kamplar.length > 0 && <Liste v={v} ara={ara} setAra={setAra} sayfa={sayfa} kapali={mesgul || cevrimdisi} sor={setSorulan} testAc={testAc} />}
        </>
      )}
      {sorulan && v && (
        <SorPenceresi
          v={v}
          k={sorulan}
          kapat={() => setSorulan(null)}
          gonder={(mesaj) => {
            yaz({ ...sorulan, soruldu: v.tarih }, 'Mesajın gitti.', mesaj);
            setSorulan(null);
          }}
        />
      )}
    </KocDuzeni>
  );
}

function Liste({ v, ara, setAra, sayfa, kapali, sor, testAc }: { v: KampVerisi; ara: string; setAra: (s: string) => void; sayfa?: string; kapali: boolean; sor: (k: Kamp) => void; testAc: (k: Kamp) => void }) {
  const uyan = v.kamplar.filter((k) => kucuk(ogrencisi(v, k).ad).includes(kucuk(ara.trim())));
  const takilanlar = v.kamplar.filter((k) => k.videolar.some((x) => x.takildi !== undefined));
  const acilmayan = v.kamplar.filter((k) => suruyor(k) && k.videolar.some((x) => x.acilmiyor));
  const beklenen = takilanlar.length + acilmayan.length;
  const bolumler: [string, Kamp[]][] = [['Süren kamplar', uyan.filter(suruyor)], ['Biten ve durdurulan', uyan.filter((k) => !suruyor(k))]];
  return (
    <>
      <label className="yazi">Öğrenci ara<input type="search" autoComplete="off" value={ara} onChange={(e) => setAra(e.target.value)} /></label>
      {beklenen > 0 && !ara.trim() && (
        <section className="oncelikli beklenen">
          <h2>Senden beklenen: {beklenen}</h2>
          {takilanlar.map((k) => {
            const { takilan, ogrenci } = durum(v, k);
            return (
              <div key={'t' + k.id}>
                <h3>{ogrenci.ad}</h3>
                <p>{takilan!.konu} {takilan!.no}. videoda takıldı. {bekleyisYazisi(k, takilan!.takildi!, v.tarih)}</p>
                <TakilmaDugmeleri k={k} kapali={kapali} sor={() => sor(k)} testAc={() => testAc(k)} />
              </div>
            );
          })}
          {acilmayan.map((k) => (
            <div key={'a' + k.id}>
              <h3>{ogrencisi(v, k).ad}</h3>
              <p>{k.videolar.filter((x) => x.acilmiyor).length} video açılmıyor, yerine karar ver.</p>
              <Dugme bos onClick={() => git('kamplar/' + k.id)}>Bak</Dugme>
            </div>
          ))}
        </section>
      )}
      {bolumler.map(([ad, l]) => l.length > 0 && (
        <section className="liste" key={ad}>
          <h2>{ad}: {l.length}</h2>
          <div className="kisiler">
            {l.map((k) => {
              const d = durum(v, k);
              return (
                <button type="button" key={k.id} className="kamp-satiri" aria-current={k.id === sayfa || undefined} onClick={() => git('kamplar/' + k.id)}>
                  <span className="iki-uc"><span><strong>{d.ogrenci.ad}</strong> <span className="soluk">{d.ogrenci.sinif}</span></span><span className="ac">Aç</span></span>
                  <span>{k.ad}</span>
                  <Cubuk k={k} />
                  <small>{sayacYazisi(k)}</small>
                  <small>{k.durdu ? 'Durduruldu' : k.bitti ? `${kisaTarih(k.bitti)} günü bitti` : `Tahmini bitiş ${kisaTarih(d.hesap.bitis)}${d.takilan ? ' · koç yanıtı bekleniyor' : ''}`}</small>
                </button>
              );
            })}
          </div>
        </section>
      ))}
      {!uyan.length && <p className="soluk">Bu adla kamp yok.</p>}
    </>
  );
}

export function bekleyisYazisi(k: Kamp, gun: number, bugun: string) {
  if (k.soruldu) return `${k.soruldu === bugun ? 'Bugün' : bulunma(kisaTarih(k.soruldu))} sordun, yanıt bekleniyor.`;
  return gun ? `${gun} iş günüdür senden yanıt bekliyor.` : 'Senden yanıt bekliyor.';
}

export const TakilmaDugmeleri = ({ k, kapali, sor, testAc }: { k: Kamp; kapali: boolean; sor: () => void; testAc: () => void }) => (
  <div className="yan-yana">
    <Dugme bos kapali={kapali} onClick={() => !kapali && sor()}>{k.soruldu ? 'Yeniden sor' : 'Takıldığı yeri sor'}</Dugme>
    <Dugme className="sessiz" kapali={kapali} onClick={() => !kapali && testAc()}>Açıkladım, testi aç</Dugme>
  </div>
);

/** Koyu: pekişti. Açık: video bitti, testi bekliyor. */
export function Cubuk({ k }: { k: Kamp }) {
  const yuzde = (f: (x: Kamp['videolar'][number]) => unknown) => `${(k.videolar.filter(f).length / k.videolar.length) * 100}%`;
  return <span aria-hidden="true" className="ilerleme"><i style={{ width: yuzde((x) => x.test) }} /><i style={{ width: yuzde((x) => x.bitti && !x.test) }} /></span>;
}
