import { useEffect, useState, type ReactNode } from 'react';
import { useGenis } from '../koc/Cerceve';
import { useKilit } from '../koc/Kilit';
import { KocDuzeni } from '../koc/KocDuzeni';
import { kucuk } from '../ortak/metin';
import type { Oturum } from '../ortak/oturum';
import { Bag, Dugme, useBildirim } from '../ortak/parcalar';
import { git, yerineGit } from '../ortak/yol';
import type { Yazisma as Kayit } from '../servis';
import { VeliMenusu } from '../veli/VeliMenusu';
import { anYazisi, gorusmeIster, gorusmeYazisi, isVar, kalanYazisi, kisi, okunmamisVar, sirala, sonAn } from './mantik';
import { useMesajlar } from './MesajSaglayici';
import { RANDEVU_YOK } from './metinler';
import { Ara, DuyuruPenceresi } from './Pencereler';
import { Gidenler, Yazisma } from './Yazisma';

/** Mesajlar gelene kadar ya da açılamayınca. */
function Bekleme({ siz }: { siz?: boolean }) {
  const { hata, yenile } = useMesajlar();
  if (hata)
    return (
      <section className="bilgi">
        <h2>Mesajları açamadık.</h2>
        <p>{siz ? 'Yazdıklarınız duruyor.' : 'Yazdıkların duruyor.'}</p>
        <Dugme onClick={yenile}>{siz ? 'Yeniden deneyin' : 'Yeniden dene'}</Dugme>
      </section>
    );
  return (
    <>
      <p role="status" className="satir"><strong>{siz ? 'Mesajlarınız geliyor…' : 'Mesajların geliyor…'}</strong></p>
      <div aria-hidden="true" className="iskelet" />
      <div aria-hidden="true" className="iskelet" />
      <div aria-hidden="true" className="iskelet" />
    </>
  );
}

/** Kutu açılınca beklemeden bakılır: istek az önce başka ekranda kapanmış olabilir. */
function useAcilis() {
  const k = useMesajlar();
  const { yenile } = k;
  const [vardi] = useState(!!k.veri);
  useEffect(() => { if (vardi) void yenile(); }, [vardi, yenile]);
  return k;
}

const Bos = ({ geri, children }: { geri?: ReactNode; children: ReactNode }) => (
  <main><div className="sutun"><header>{geri}<h1>Mesajlar</h1></header>{children}</div></main>
);
const GeriDon = () => <Bag className="kucuk duz geri" onClick={() => yerineGit('')}><span aria-hidden="true">‹ </span>Geri</Bag>;

export function OgrenciMesajlari() {
  const { veri } = useAcilis();
  const [bildirim, bildir] = useBildirim();
  const y = veri?.yazismalar[0];
  return (
    <div className="sayfa bugun mesajlasma">
      {y ? <Yazisma rol="ogrenci" yazisma={y} geri={() => yerineGit('')} bildir={bildir} bildirim={bildirim} /> : <Bos geri={<GeriDon />}><Bekleme /></Bos>}
    </div>
  );
}

export function VeliMesajlari({ sayfa }: { sayfa?: string }) {
  const { veri, taslak } = useAcilis();
  const [bildirim, bildir] = useBildirim();
  const l = veri?.yazismalar ?? [];
  // Çocuk seçilmediyse yeni mesajı olan açılır.
  const [ilk] = useState(() => l.find((x) => okunmamisVar(x, 'karsi'))?.id);
  const y = l.find((x) => x.id === sayfa) ?? l.find((x) => x.id === ilk) ?? l[0];
  return (
    <div className="koc veli mesajlasma">
      {y ? (
        <Yazisma
          key={y.id}
          rol="veli"
          yazisma={y}
          bildir={bildir}
          bildirim={bildirim}
          ust={l.length > 1 && (
            <div role="group" aria-label="Çocuğunuzu seçin" className="cocuklar">
              {l.map((c) => <button type="button" key={c.id} aria-pressed={c === y} onClick={() => yerineGit('mesajlar/' + c.id)}>{c.ogrenci}{c !== y && (okunmamisVar(c, 'karsi') ? ' · Yeni' : taslak(c.id).yazi.trim() ? ' · Yarım yazı' : '')}</button>)}
            </div>
          )}
        />
      ) : <Bos><Bekleme siz /></Bos>}
      <VeliMenusu bolum={2} ac={(i) => (i === 3 ? bildir(RANDEVU_YOK) : i === 1 ? git('denemeler') : i === 0 && yerineGit(''))} />
    </div>
  );
}

export function KocMesajlari({ oturum, sayfa }: { oturum: Oturum; sayfa?: string }) {
  const { veri } = useAcilis();
  const [bildirim, bildir] = useBildirim();
  const [acik, setAcik] = useState<{ tur: 'duyuru' } | { tur: 'ara'; id: string } | null>(null);
  const genis = useGenis();
  const kilit = useKilit(oturum);
  const y = veri?.yazismalar.find((x) => x.id === sayfa);
  const [sekme, setSekme] = useState<'ogrenci' | 'veli' | null>(null);
  if (kilit) return kilit;

  const ac = (id: string) => {
    setSekme(null);
    if (sayfa) yerineGit('mesajlar/' + id);
    else git('mesajlar/' + id);
  };
  const kapat = () => setAcik(null);
  const yazisma = y && <Yazisma key={y.id} rol="koc" yazisma={y} geri={genis ? undefined : () => yerineGit('mesajlar')} gec={ac} bildir={bildir} bildirim={acik ? null : bildirim} />;
  if (yazisma && !genis) return <div className="sayfa mesajlasma">{yazisma}</div>;
  return (
    <KocDuzeni bolum="Mesajlar" pencere={yazisma} bosYan="Soldan bir yazışma seç, burada açılsın." bildirim={yazisma ? null : bildirim}>
      <header className="iki-uc"><h1>Mesajlar</h1>{veri && <Dugme bos className="kisa" onClick={() => setAcik({ tur: 'duyuru' })}>Duyuru yaz</Dugme>}</header>
      {veri ? <Liste sekme={sekme ?? (y?.veli ? 'veli' : 'ogrenci')} setSekme={setSekme} secili={y?.id} ac={ac} ara={(id) => setAcik({ tur: 'ara', id })} bildir={bildir} /> : <Bekleme />}
      {acik?.tur === 'duyuru' && <DuyuruPenceresi kapat={kapat} />}
      {acik?.tur === 'ara' && <Ara id={acik.id} kapat={kapat} bildir={bildir} bildirim={bildirim} />}
    </KocDuzeni>
  );
}

function Liste({ sekme, setSekme, secili, ac, ara, bildir }: {
  sekme: 'ogrenci' | 'veli';
  setSekme: (s: 'ogrenci' | 'veli') => void;
  secili?: string;
  ac: (id: string) => void;
  ara: (id: string) => void;
  bildir: (m: string) => void;
}) {
  const k = useMesajlar();
  const { veri: v, simdi } = k;
  const { ayar } = v!;
  const [isim, setIsim] = useState('');
  const grup = (s: typeof sekme) => v!.yazismalar.filter((y) => !!y.veli === (s === 'veli'));
  const l = sirala(ayar, grup(sekme)).filter((y) => kucuk(kisi(y)).includes(kucuk(isim)));

  const neden = (y: Kayit) => {
    if (gorusmeIster(y)) return gorusmeYazisi(ayar, y, simdi);
    if (k.gitmiyor && y.mesajlar.some((m) => m.gidiyor)) return 'Gönderilmedi, bağlanınca gidecek';
    const son = sonAn(ayar, y);
    if (son) return kalanYazisi(son, simdi);
    const m = y.mesajlar.at(-1);
    return m ? `Son yazışma: ${anYazisi(m.an, simdi)}` : 'Henüz yazışma yok';
  };
  const sinir = (n: number) => String(n).padStart(2, '0') + '.00';
  return (
    <>
      {!secili && <Gidenler bildir={bildir} />}
      {k.gitmiyor && <p className="uyari">İnternet yok. Yazdıkların bağlanınca gidecek.</p>}
      <div role="group" aria-label="Mesaj kutusu" className="cocuklar">
        {(['ogrenci', 'veli'] as const).map((s) => <button type="button" key={s} aria-pressed={s === sekme} onClick={() => setSekme(s)}>{s === 'veli' ? 'Veliler' : 'Öğrenciler'} · {grup(s).filter(isVar).length}</button>)}
      </div>
      <label className="yazi"><input type="search" autoComplete="off" aria-label="İsimle ara" placeholder="İsimle ara" value={isim} onChange={(e) => setIsim(e.target.value)} /></label>
      {!isim && !l.some(isVar) && <section className="buyuk"><h2>Yanıt bekleyen mesaj yok.</h2></section>}
      {l.map((y) => {
        const iste = gorusmeIster(y);
        const t = k.taslak(y.id);
        return (
          <article key={y.id} className={iste ? 'yazisma-satiri iste' : 'yazisma-satiri'} aria-current={y.id === secili || undefined}>
            <button type="button" onClick={() => ac(y.id)}>
              <strong>{kisi(y)}</strong> <span>{y.sinif}</span>
              <span className={isVar(y) ? 'kalin' : undefined}>{neden(y)}</span>
              {(t.yazi.trim() || t.ekler.length > 0) && <span className="dikkat">Yarım yazın var</span>}
            </button>
            <Dugme bos className="kisa" onClick={() => (iste ? ara(y.id) : ac(y.id))}>{iste ? 'Ara' : isVar(y) ? 'Yanıtla' : 'Aç'}</Dugme>
          </article>
        );
      })}
      {!l.length && <p>Bu isimle kimse bulunamadı.</p>}
      <p className="soluk">Çalışma saatin: hafta içi {sinir(ayar.acilis)}-{sinir(ayar.kapanis)}. Yanıt süreleri buna göre yazılır.</p>
    </>
  );
}
