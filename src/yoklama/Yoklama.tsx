import { useState, type ReactNode } from 'react';
import { useMesajlar } from '../mesaj/MesajSaglayici';
import { Konus } from '../mesaj/Pencereler';
import { OgrenciMenusu } from '../ortak/OgrenciMenusu';
import { Bag, Dugme } from '../ortak/parcalar';
import { yonelme } from '../ortak/metin';
import { git, yerineGit } from '../ortak/yol';
import type { BugunVerisi } from '../servis';
import { hepsiGecildi, kalanYazisi, SORULAR } from './mantik';
import type { YoklamaDefteri } from './useYoklama';

const KOC = 'Deniz Hoca';

/** Yanıt beklemek istemeyen öğrenci için. */
export function KonusKarti() {
  const { veri } = useMesajlar();
  const [acik, setAcik] = useState(false);
  const y = veri?.yazismalar[0];
  return (
    <section className="randevu">
      {y?.konus
        ? <><h2>Koçuna haber verdik.</h2><p>Ne zaman arayacağını gör.</p></>
        : <p>Beklemek istemezsen koçuna haber verebilirsin.</p>}
      <Dugme bos onClick={() => (y ? setAcik(true) : git('mesajlar'))}>{y?.konus ? 'Bak' : 'Koçumla konuşmak istiyorum'}</Dugme>
      {acik && y && <Konus y={y} bitti={!!y.konus} kapat={() => setAcik(false)} />}
    </section>
  );
}

/** Bugün ekranındaki kart. */
export function YoklamaKarti({ defter: d, veri, bildir }: { defter: YoklamaDefteri; veri: BugunVerisi; bildir: (m: string) => void }) {
  if (veri.kocIzinli) {
    const bugun = veri.kocIzinli === 'bugun';
    return (
      <section className="randevu">
        <h2>{KOC} {bugun ? 'bugün' : 'bu hafta'} izinli</h2>
        <p>{veri.yoklama?.durum === 'gonderildi' ? 'Gönderdiğin yanıtlar henüz okunmadı.' : bugun ? 'Yoklama dönünce burada olur.' : 'Bu hafta yoklama yok.'}</p>
        <p>Mesajlarına şu an bakan yok. Konuşman gerekiyorsa güvendiğin bir yetişkine şimdi söyle.</p>
      </section>
    );
  }
  if (!d.durum) return null;
  const ac = () => git('yoklama');
  const gonder = async () => {
    const s = await d.gonder();
    if (s === 'gitti') bildir('Yeni yanıtın gitti.');
    else if (s === 'okundu') bildir(`${KOC} bu sırada okudu. Yanıtın değişmedi.`);
    else ac();
  };
  if (d.fark)
    return (
      <>
        <section className="randevu">
          <h2>Değişikliğin gönderilmedi.</h2>
          <p>{KOC} hâlâ önceki yanıtını görüyor.</p>
          <Dugme kapali={d.mesgul} onClick={gonder}>Yeni yanıtı gönder</Dugme>
          <Dugme bos onClick={d.vazgec}>Eski yanıtım kalsın</Dugme>
        </section>
        <KonusKarti />
      </>
    );
  if (d.durum !== 'acik') {
    const okundu = d.durum === 'okundu';
    return (
      <>
        <section className="gorusme">
          <div><strong>Haftalık yoklama</strong><span className="soluk">{okundu ? `${KOC} okudu.` : 'Gönderdin. Hemen okumayabilir.'}</span></div>
          {!okundu && <Bag className="kucuk" onClick={async () => ((await d.getir()) ? ac() : bildir('Yanıtın şu an açılamadı. Biraz sonra yeniden dene.'))}>Yanıtımı değiştir</Bag>}
        </section>
        {!okundu && <KonusKarti />}
      </>
    );
  }
  if (d.sonra)
    return (
      <>
        <section className="gorusme">
          <div><strong>Haftalık yoklama</strong><span className="soluk">{d.kapanis && kalanYazisi(d.kapanis, veri.tarih)}</span></div>
          <Dugme bos onClick={ac}>Yanıtla</Dugme>
        </section>
        <KonusKarti />
      </>
    );
  return (
    <section className="randevu">
      <h2>Haftan nasıl gidiyor?</h2>
      <p>Uyku, stres, odak, motivasyon. Yanıtlarını koçun görür, ailen görmez.</p>
      <div className="yan-yana">
        <Dugme bos onClick={ac}>4 soruyu yanıtla</Dugme>
        <Dugme bos onClick={d.ertele}>Şimdi değil</Dugme>
      </div>
    </section>
  );
}

/** Sorular, özet ve gönderildi. Bugün ekranının içinde durur ki yarım yanıt kaybolmasın. */
export function YoklamaEkrani({ defter: d, bildir, bildirim }: { defter: YoklamaDefteri; bildir: (m: string) => void; bildirim: ReactNode }) {
  const [yer, setYer] = useState<number | 'ozet' | 'gitti'>(d.y.length || d.durum !== 'acik' ? 'ozet' : 0);
  /** Özetten tek soru düzeltiliyor. */
  const [tek, setTek] = useState(false);
  const bugune = () => yerineGit('');
  const soru = typeof yer === 'number' ? SORULAR[yer] : null;

  const sec = (v: number | null) => {
    if (typeof yer !== 'number') return;
    d.sec(yer, v);
    setYer(tek || yer === SORULAR.length - 1 ? 'ozet' : yer + 1);
    setTek(false);
  };
  const geri = () => {
    if (typeof yer !== 'number') bugune();
    else if (tek) { setTek(false); setYer('ozet'); }
    else if (yer) setYer(yer - 1);
    else bugune();
  };
  const gonder = async () => {
    const s = await d.gonder();
    if (s === 'gitti') setYer('gitti');
    if (s === 'okundu') { bugune(); bildir(`${KOC} bu sırada okudu. Yanıtın değişmedi.`); }
  };

  return (
    <div className="sayfa bugun menulu">
      <header className="geri-baslik">
        <Bag className="kucuk duz" onClick={geri}><span aria-hidden="true">‹ </span>{soru ? 'Geri' : 'Bugün'}</Bag>
        <h1>{soru ? `Soru ${(yer as number) + 1} / ${SORULAR.length}` : yer === 'ozet' ? 'Yanıtların' : 'Haftalık yoklama'}</h1>
      </header>
      <main>
        {d.cevrimdisi && yer !== 'gitti' && <p className="uyari">İnternet yok. Yanıtlayabilirsin ama göndermek için bağlanman gerekiyor.</p>}
        {soru && (
          <>
            {yer === 0 && <p className="yoklama-soz">Yanıtlarını <strong>{KOC} görür, ailen görmez.</strong> Güvenliğinden endişe ederse bir yetişkine haber verebilir; bu kişi ailen olmak zorunda değil. Mümkünse önce sana söyler.</p>}
            <section className="randevu koyu yoklama-soru" key={soru.ad}>
              <p className="ust">Son 7 gün</p>
              <h2 id="soru-baslik">{soru.metin}</h2>
              <p>1: {soru.az}</p>
              <div role="group" aria-labelledby="soru-baslik">
                {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
                  <button type="button" key={n} aria-pressed={d.y[yer as number] === n} aria-label={n === 1 ? `1, ${soru.az}` : n === 10 ? `10, ${soru.cok}` : String(n)} onClick={() => sec(n)}>{n}</button>
                ))}
              </div>
              <p>10: {soru.cok}</p>
            </section>
            <Dugme className="secenek" onClick={() => sec(null)}>Bunu geç</Dugme>
          </>
        )}
        {yer === 'ozet' && (
          <>
            <div className="yoklama-ozeti">
              {SORULAR.map((s, i) => (
                <div key={s.ad} className="iki-uc">
                  <span><strong>{s.ad}</strong><small>{d.y[i] ? `${d.y[i]} (10 ${s.on})` : 'Geçtin'}</small></span>
                  <Bag className="kucuk" aria-label={`${s.ad}, ${d.y[i] ? 'değiştir' : 'yanıtla'}`} onClick={() => { setTek(true); setYer(i); }}>{d.y[i] ? 'Değiştir' : 'Yanıtla'}</Bag>
                </div>
              ))}
            </div>
            {hepsiGecildi(d.y) && d.durum === 'acik' ? (
              <section className="randevu">
                <p>Dört soruyu da geçtin. Bu da olur.</p>
                <Dugme onClick={() => { d.haftayiGec(); bugune(); }}>Bu hafta geçiyorum</Dugme>
              </section>
            ) : (
              <section className="randevu">
                {d.uyari ? <div role="alert"><h2>{d.uyari}</h2><p>{d.cevrimdisi ? 'Ekranı kapatırsan yanıtların silinir.' : 'Yanıtların duruyor.'}</p></div> : <p>{KOC} görür, ailen görmez.</p>}
                <Dugme kapali={d.mesgul} onClick={gonder}>{d.mesgul ? 'Gidiyor…' : d.uyari ? 'Yeniden dene' : d.durum === 'gonderildi' ? 'Yeni yanıtı gönder' : 'Gönder'}</Dugme>
              </section>
            )}
            {(d.uyari || hepsiGecildi(d.y)) && <KonusKarti />}
          </>
        )}
        {yer === 'gitti' && (
          <>
            <section className="randevu koyu">
              <h2>Yanıtların {yonelme(KOC)} gitti.</h2>
              <p>Hemen okumayabilir.</p>
              <Dugme onClick={bugune}>Bugün'e dön</Dugme>
              <div className="baglar"><Bag className="kucuk" onClick={() => setYer('ozet')}>Yanıtımı değiştir</Bag></div>
            </section>
            <KonusKarti />
          </>
        )}
      </main>
      <OgrenciMenusu bolum="Bugün" bildir={bildir} />
      {bildirim}
    </div>
  );
}
