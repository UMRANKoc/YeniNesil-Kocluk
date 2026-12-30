import { useState, type ReactNode } from 'react';
import { useKilit } from '../koc/Kilit';
import { Duzen, type MenuDugmesi } from '../koc/KocDuzeni';
import { kucuk } from '../ortak/metin';
import { oturumKapat, type Oturum } from '../ortak/oturum';
import { Bag, Dugme, useBildirim } from '../ortak/parcalar';
import { gunFarki, uzunTarih } from '../ortak/tarih';
import { yerineGit } from '../ortak/yol';
import { DENEME } from '../servis';
import { AramaPenceresi } from './AramaPenceresi';
import { BaglantiPenceresi, ErisimKes, HesabiKapat, HesapEkle, HesapPenceresi, KayitYenile, KocSec, KocuAyir, Numara, OgrenciKodu, Oturumlar, Silindi, TalepPenceresi, VeriSil, YenilemeYazisi } from './HesapPencereleri';
import { Ayarlar } from './Ayarlar';
import { AYAR, bul, donusGunu, gunYaz, isler, kayitli, tekYonetici, tl, TUR_ADI, type YonetimSatiri } from './mantik';
import { CopPenceresi, KURAL_DURUMU, KuralPenceresi, SayilarPenceresi, UnitePenceresi } from './KuralPencereleri';
import { FiyatYazisi, IstekPenceresi, IstekSil, PaketPenceresi, yayinDurumu, ZiyaretciOnizleme } from './PaketPencereleri';
import { KodPenceresi, type Acik } from './Parcalar';
import type { BilgiIstegi, HesapTuru, IslemKaydi, YonetimHesabi, YonetimVerisi } from './tipler';
import { usePanel } from './usePanel';

const MENU = [
  ['', 'Bugün', 'M5 12l5 5L20 7', ''],
  ['hesaplar', 'Hesaplar', 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21c0-4 3-6 7-6s7 2 7 6M16 3.5a4 4 0 0 1 0 7M18 15.5c2.5 .8 4 2.7 4 5.5', ''],
  ['paketler', 'Paketler', 'M3 12V4h8l10 10-7 7zM7.5 8h.01', ''],
  ['diger', 'Diğer', 'M5 12h.01M12 12h.01M19 12h.01', 'dar'],
  ['konular', 'Konular', 'M4 5c3-1 6-1 8 1 2-2 5-2 8-1v13c-3-1-6-1-8 1-2-2-5-2-8-1zM12 6v13', 'genis'],
  ['sablonlar', 'Sınav şablonları', 'M6 3h9l4 4v14H6zM9 12h7M9 16h7', 'genis'],
  ['ayarlar', 'Kurum ayarları', 'M4 7h10M18 7h2M4 17h2M10 17h10M16 5v4M8 15v4', 'genis'],
  ['kayit', 'İşlem kaydı', 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2', 'genis'],
  ['cop', 'Çöp kutusu', 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13', 'genis'],
] as const;
type Bolum = (typeof MENU)[number][0] | 'istekler';
const BASLIK: Record<Bolum, string> = { '': 'Bugün seni bekleyenler', hesaplar: 'Hesaplar', paketler: 'Fiyat ve paketler', istekler: 'Fiyat ve paketler', diger: 'Diğer', konular: 'Konular ve programlar', sablonlar: 'Sınav şablonları', ayarlar: 'Kurum ayarları', kayit: 'İşlem kaydı', cop: 'Çöp kutusu' };
const ALT: Bolum[] = ['konular', 'sablonlar', 'ayarlar', 'kayit', 'cop'];
const gez = (b: Bolum) => yerineGit(b);

export function Yonetim({ oturum, yol }: { oturum: Oturum; yol: string }) {
  const bolum: Bolum = yol in BASLIK ? (yol as Bolum) : '';
  const [bildirim, bildir] = useBildirim();
  const p = usePanel(oturum, bildir);
  const kilit = useKilit(oturum);
  // Başka bölüme geçince pencere kapanır.
  const [acik, setAcik] = useState<{ bolum: Bolum; a: Acik } | null>(null);
  const a = acik?.bolum === bolum ? acik.a : null;
  const v = p.veri;
  if (kilit) return kilit;

  const ac = (yeni: Acik) => {
    p.setUyari('');
    setAcik({ bolum, a: yeni });
  };
  const kapat = () => {
    p.setUyari('');
    setAcik(null);
  };
  /** Öğrenci dosyası ancak görüntüleme kaydı tutulunca açılır. */
  const kayitliAc = (h: YonetimHesabi, sonra: Acik) => {
    if (h.tur !== 'ogrenci') ac(sonra);
    else if (p.cevrimdisi) bildir('İnternet yok. Öğrenci dosyası, kaydı tutulmadan açılmaz.');
    else void p.islet({ tur: 'dosyaAc', id: h.id }, () => ac(sonra));
  };

  const pencere = (): ReactNode => {
    if (!v || !a) return null;
    const x = { p, v, ac, kapat, bildir, bildirim };
    switch (a.tur) {
      case 'silindi': return <Silindi {...x} kendi={a.kendi} />;
      case 'hesapEkle': return <HesapEkle key={a.istek} {...x} kim={a.kim} istek={a.istek} />;
      case 'paket': return <PaketPenceresi key={a.id} {...x} id={a.id} />;
      case 'ziyaretci': return <ZiyaretciOnizleme {...x} />;
      case 'istek': case 'istekSil': case 'teklif': {
        const i = v.istekler.find((y) => y.id === a.id);
        const P = { istek: IstekPenceresi, istekSil: IstekSil, teklif: FiyatYazisi }[a.tur];
        return i && <P key={a.id} {...x} i={i} />;
      }
      case 'talep': {
        const t = v.talepler.find((y) => y.id === a.id);
        return t && <TalepPenceresi key={a.id} {...x} t={t} />;
      }
      case 'unite': {
        const u = v.uniteler.find((y) => y.id === a.id);
        return u && <UnitePenceresi key={a.id} {...x} u={u} />;
      }
      case 'kural': case 'sayilar': {
        const k = v.kurallar.find((y) => y.id === a.id);
        if (!k) return null;
        return a.tur === 'sayilar' ? <SayilarPenceresi key={`${a.id}-${a.surum}`} {...x} k={k} surum={a.surum} /> : <KuralPenceresi {...x} k={k} />;
      }
      case 'cop': {
        const c = v.cop.find((y) => y.paket.id === a.id);
        return c && <CopPenceresi key={a.id} {...x} c={c} />;
      }
      default: {
        const h = bul(v, a.id);
        if (!h) return null;
        const P = { hesap: HesapPenceresi, arama: AramaPenceresi, kod: OgrenciKodu, tel: Numara, giris: BaglantiPenceresi, baglanti: BaglantiPenceresi, koc: KocSec, yenile: YenilemeYazisi, kayitYenile: KayitYenile, oturum: Oturumlar, kapat: HesabiKapat, silme: VeriSil, kes: ErisimKes, ayir: KocuAyir }[a.tur];
        return <P key={a.tur + a.id} {...x} h={h} {...(a.tur === 'giris' ? { kocGirisi: true } : {})} />;
      }
    }
  };

  const icerik = () => {
    if (!v)
      return p.hata ? (
        <section className="bilgi"><h2>Açılamadı.</h2><p>Verin duruyor. Biraz sonra yeniden dene.</p><Dugme onClick={() => void p.yenile()}>Yeniden dene</Dugme></section>
      ) : <p role="status" className="soluk">Yükleniyor…</p>;
    switch (bolum) {
      case 'hesaplar': return <Hesaplar v={v} ac={(h) => kayitliAc(h, { tur: 'hesap', id: h.id })} ekle={() => ac({ tur: 'hesapEkle' })} />;
      case 'paketler': return <Paketler v={v} ac={ac} kapat={() => void p.islet({ tur: 'fiyatlariKapat' }, kapat)} />;
      case 'istekler': return <Istekler v={v} ac={(i) => ac({ tur: 'istek', id: i.id })} />;
      case 'diger': return <Diger v={v} />;
      case 'konular': return <Konular v={v} ac={(id) => ac({ tur: 'unite', id })} />;
      case 'sablonlar':
        return (
          <>
            <Satirlar liste={v.kurallar.map((k) => ({
              id: k.id, ad: k.ad,
              alt: k.durum === 'kesin' ? `Kaynak: ${k.kaynak}${k.agirliksiz ? '. Net kuralı kesin' : ''}` : k.durum === 'taslak' ? 'Net hesaplanmaz' : `${Number(k.ad.slice(-4)) - 1} kuralıyla hesaplanıyor`,
              isaret: k.durum !== 'kesin' ? KURAL_DURUMU[k.durum] : k.agirliksiz && 'Puan ağırlıkları bekleniyor',
              sec: () => ac({ tur: 'kural', id: k.id }),
            }))} />
            <p className="soluk">Her deneme, girildiği günkü kuralla kalır.</p>
          </>
        );
      case 'ayarlar': return <Ayarlar v={v} p={p} />;
      case 'kayit': return <Kayitlar v={v} />;
      case 'cop':
        return v.cop.length
          ? <Satirlar liste={v.cop.map((c) => ({ id: c.paket.id, ad: c.paket.ad, yan: 'Paket', alt: `${AYAR.copGun - gunFarki(c.gun, v.tarih)} gün kaldı`, sec: () => ac({ tur: 'cop', id: c.paket.id }) }))} />
          : <p className="kutu">Çöp kutusu boş.</p>;
      default:
        return <Isler v={v} ac={(s) => (s.ac === 'istekler' ? gez('istekler') : s.ac === 'unite' ? ac({ tur: 'unite', id: s.id }) : s.ac === 'yenile' ? kayitliAc(bul(v, s.id)!, { tur: 'yenile', id: s.id }) : ac({ tur: s.ac, id: s.id }))} ekle={() => ac({ tur: 'hesapEkle', kim: 'yonetici' })} />;
    }
  };

  const menu: MenuDugmesi[] = MENU.map(([id, ad, ikon, sinif]) => ({ ad, ikon, sinif, simdi: bolum === id || (id === 'paketler' && bolum === 'istekler') || (id === 'diger' && ALT.includes(bolum)), ac: () => gez(id) }));
  const kod = p.kod && <KodPenceresi p={p} bildirim={bildirim} />;
  const alt = pencere();
  return (
    <Duzen menu={menu} sinif="yonetim" bildirim={bildirim} pencere={alt || kod ? <>{alt}{kod}</> : null} bosYan="Bir satır seçince ayrıntısı burada açılır.">
      <header>
        {ALT.includes(bolum) && <Bag className="kucuk duz dar" onClick={() => gez('diger')}><span aria-hidden="true">‹ </span>Diğer</Bag>}
        <p>{v ? `${uzunTarih(v.tarih)} · Yönetim` : 'Yönetim'}</p>
        <h1>{BASLIK[bolum]}</h1>
      </header>
      {p.cevrimdisi && <p role="status" className="uyari">İnternet yok. Değişiklik yapılamaz.</p>}
      {icerik()}
      {bolum === '' && <div className="alt-sira"><Bag className="kucuk duz" onClick={oturumKapat}>Çıkış yap</Bag></div>}
    </Duzen>
  );
}

interface Satir { id: string; ad: string; yan?: string; alt?: ReactNode; isaret?: string | false; sec: () => void }

function Satirlar({ baslik, liste }: { baslik?: string; liste: Satir[] }) {
  if (!liste.length) return null;
  return (
    <section className="liste">
      {baslik && <h2>{baslik}</h2>}
      <div className="kisiler">
        {liste.map((s) => (
          <button type="button" key={s.id} onClick={s.sec}>
            <span><strong>{s.ad}</strong>{s.yan && <span className="soluk"> · {s.yan}</span>}{s.alt && <small>{s.alt}</small>}{s.isaret && <small className="dikkat">{s.isaret}</small>}</span>
            <span className="ac" aria-hidden="true">Aç</span>
          </button>
        ))}
      </div>
    </section>
  );
}

function Suzgec<T extends string>({ liste, deger, sec }: { liste: readonly T[]; deger: T; sec: (v: T) => void }) {
  return <div className="suzgec" role="group" aria-label="Süz">{liste.map((s) => <button type="button" key={s} aria-pressed={s === deger} onClick={() => sec(s)}>{s}</button>)}</div>;
}
const Ara = ({ ad, deger, yaz }: { ad: string; deger: string; yaz: (v: string) => void }) => <input className="arama" type="search" aria-label={ad} placeholder={ad} value={deger} onChange={(e) => yaz(e.target.value)} />;

const ILK = 5;

function Isler({ v, ac, ekle }: { v: YonetimVerisi; ac: (s: YonetimSatiri) => void; ekle: () => void }) {
  const [hepsi, setHepsi] = useState(false);
  const [ilk, ...l] = isler(v);
  const gorunen = hepsi ? l : l.slice(0, ILK - 1);
  const kalan = l.length - gorunen.length;
  return (
    <>
      {ilk ? (
        <section className="oncelikli">
          <p>{ilk.ad}</p>
          <small>{ilk.not}</small>
          <Dugme bos onClick={() => ac(ilk)}>{ilk.dugme}</Dugme>
        </section>
      ) : <p className="kutu">Bekleyen iş yok.</p>}
      {gorunen.map((s) => (
        <div className="serit" key={s.ac + s.id}>
          <span><strong>{s.ad}</strong><small>{s.not}</small></span>
          <Bag className="kucuk" onClick={() => ac(s)}>{s.dugme}</Bag>
        </div>
      ))}
      {kalan > 0 && <div className="iki-uc kalan"><span>{kalan} iş daha</span><Bag className="kucuk" onClick={() => setHepsi(true)}>Hepsini gör</Bag></div>}
      {tekYonetici(v) && (
        <div className="serit sakin">
          <span><strong>Tek yönetici sensin</strong><small>{DENEME ? 'Telefonun kaybolursa yalnız yedek kodlarınla girersin. Onları sakla.' : 'Telefonun kaybolursa kimse girişini yenileyemez. Güvendiğin ikinci bir yönetici ekle.'}</small></span>
          <Bag className="kucuk" onClick={ekle}>Yönetici ekle</Bag>
        </div>
      )}
    </>
  );
}

const TURLER = ['Hepsi', 'Öğrenci', 'Koç', 'Veli', 'Yönetici'] as const;

function Hesaplar({ v, ac, ekle }: { v: YonetimVerisi; ac: (h: YonetimHesabi) => void; ekle: () => void }) {
  const [ara, setAra] = useState('');
  const [tur, setTur] = useState<(typeof TURLER)[number]>('Hepsi');
  const koc = (h: YonetimHesabi) => bul(v, h.kocu)?.ad ?? '';
  const l = v.hesaplar.filter((h) => (tur === 'Hepsi' || TUR_ADI[h.tur] === tur) && kucuk(`${h.ad} ${h.sinif ?? ''} ${koc(h)}`).includes(kucuk(ara)));
  const isaret = (h: YonetimHesabi) =>
    h.kapali ? 'Kapalı' : h.davet ? 'Davet bekliyor' : h.kapanacak ? `${gunYaz(h.kapanacak, v.tarih)} günü kapanacak` : h.girisBekler ? 'Giriş yapamıyor' : h.korundu ? 'Korumada' : h.arama && h.arama !== 'istemedim' ? 'Aranmayı bekliyor' : h.girisKodu === 'bekliyor' ? 'Giriş kodunu bekliyor' : h.girisIstegi ? 'Giriş isteği bekliyor' : h.gecici ? 'Koçu geçici' : '';
  const grup = (turler: HesapTuru[]) => l.filter((h) => turler.includes(h.tur)).map((h) => ({
    id: h.id, ad: h.ad, yan: h.sinif ?? (h.tur === 'veli' ? undefined : TUR_ADI[h.tur]), isaret: isaret(h), sec: () => ac(h),
    alt: h.tur === 'ogrenci' ? koc(h) + (h.kayit ? '' : ' · Paket seçilmedi') : h.tur === 'veli' ? `Öğrencisi: ${bul(v, h.ogr)?.ad}` : h.brans + (h.tur === 'yonetici' && h.koc ? ', koçluk da yapıyor' : ''),
  }));
  return (
    <>
      <Dugme bos onClick={ekle}>Hesap ekle</Dugme>
      <Ara ad="Ad, sınıf ya da koç ara" deger={ara} yaz={setAra} />
      <Suzgec liste={TURLER} deger={tur} sec={setTur} />
      <Satirlar baslik="Yönetici ve koçlar" liste={grup(['yonetici', 'koc'])} />
      <Satirlar baslik="Öğrenciler" liste={grup(['ogrenci'])} />
      <Satirlar baslik="Veliler" liste={grup(['veli'])} />
      {!l.length && <p className="kutu">{ara ? 'Bu adla hesap yok.' : 'Henüz hesap yok.'}</p>}
      {v.hesaplar.length === 1 && <p className="soluk">İlk koçu ya da öğrenciyi eklemekle başla.</p>}
    </>
  );
}

function PaketSekmesi({ v, istek }: { v: YonetimVerisi; istek?: boolean }) {
  const n = v.istekler.filter((i) => i.durum === 'Yeni').length;
  return (
    <div className="yan-yana araclar" role="group" aria-label="Bölüm">
      <Dugme bos={istek} aria-pressed={!istek} onClick={() => gez('paketler')}>Paketler</Dugme>
      <Dugme bos={!istek} aria-pressed={!!istek} onClick={() => gez('istekler')}>Bilgi isteyenler{n > 0 && ` · ${n}`}</Dugme>
    </div>
  );
}

function Paketler({ v, ac, kapat }: { v: YonetimVerisi; ac: (a: Acik) => void; kapat: () => void }) {
  const say = (gor: string) => v.paketler.filter((k) => k.yayin && k.gor === gor).length;
  const [herkes, bagli] = [say('herkes'), say('baglanti')];
  return (
    <>
      <PaketSekmesi v={v} />
      <section className="randevu">
        <h2>{!v.paketler.length ? 'Henüz paket yok' : herkes ? `${herkes} paketin fiyatı herkese açık` : 'Fiyatlar ziyaretçiye kapalı'}</h2>
        <p>{!v.paketler.length ? 'Sitede yalnız “Bilgi al” görünür.' : `${herkes ? 'Diğerlerinde' : 'Yerinde'} “Bilgi al” düğmesi duruyor.${bagli ? ` ${bagli} paketin fiyatını bağlantısı olan görüyor.` : ''}`}</p>
        <div className="baglar">
          <Bag className="kucuk" onClick={() => ac({ tur: 'ziyaretci' })}>Ziyaretçi ne görüyor?</Bag>
          {herkes + bagli > 0 && <Bag className="kucuk tehlike" onClick={kapat}>Fiyatları hemen kapat</Bag>}
        </div>
      </section>
      <Satirlar liste={v.paketler.map((k) => {
        const n = kayitli(v, k.id);
        return {
          id: k.id, ad: k.ad, yan: k.fiyat ? tl(k.fiyat) : 'Fiyat yok', sec: () => ac({ tur: 'paket', id: k.id }),
          alt: <>{[k.ay && `${k.ay} ay`, k.gorusme && `${k.gorusme} görüşme`, n ? `${n} kayıtlı öğrenci` : 'Kayıtlı öğrenci yok'].filter(Boolean).join(' · ')}<br />{yayinDurumu(k)}</>,
          isaret: k.taslak ? 'Yayınlanmamış değişiklik var' : !k.yayin && !k.iade ? 'İade koşulu eksik' : k.ileri && `${gunYaz(k.ileri.tarih, v.tarih)} günü ${tl(k.ileri.fiyat)} olacak`,
        };
      })} />
      <Dugme bos onClick={() => ac({ tur: 'paket', id: '' })}>Paket ekle</Dugme>
    </>
  );
}

function Istekler({ v, ac }: { v: YonetimVerisi; ac: (i: BilgiIstegi) => void }) {
  const [durum, setDurum] = useState<BilgiIstegi['durum']>('Yeni');
  const g = (t: string) => gunYaz(t, v.tarih);
  const l = v.istekler.filter((i) => i.durum === durum).sort((x, y) => x.geldi.localeCompare(y.geldi));
  return (
    <>
      <PaketSekmesi v={v} istek />
      <Suzgec liste={['Yeni', 'Dönüldü', 'Kapandı']} deger={durum} sec={setDurum} />
      <Satirlar liste={l.map((i) => {
        const son = donusGunu(v, i);
        return {
          id: i.id, ad: i.ad, yan: `${i.kim} · ${i.sinif}`, sec: () => ac(i),
          alt: i.teklif ? `${tl(i.teklif.fiyat)} yazıldı, ${g(i.teklif.son)} gününe kadar geçerli` : `Geldi: ${g(i.geldi)}.${durum === 'Yeni' ? ` Son dönüş: ${son === v.tarih ? 'bugün' : g(son)}.` : ''}`,
          isaret: durum === 'Yeni' && son <= v.tarih && (son < v.tarih ? 'Gecikti' : 'Bugün doluyor'),
        };
      })} />
      {!l.length && <p className="kutu">Burada istek yok.</p>}
      <p className="soluk">Ziyaretçiye “En geç {AYAR.donusIsGunu} iş günü içinde döneriz” diyoruz.</p>
    </>
  );
}

function Diger({ v }: { v: YonetimVerisi }) {
  const n = v.uniteler.filter((u) => !u.onay).length;
  return (
    <Satirlar liste={[
      { id: 'konular', ad: 'Konular ve programlar', alt: n ? `${n} ünite onay bekliyor` : 'Onay bekleyen yok', sec: () => gez('konular') },
      { id: 'sablonlar', ad: 'Sınav şablonları', alt: v.kurallar.some((k) => k.durum === 'gecici') ? 'Kılavuz bekleniyor' : 'Kurallar kesin', sec: () => gez('sablonlar') },
      { id: 'ayarlar', ad: 'Kurum ayarları', alt: 'Tatiller, koç izindeyken sorumlu', sec: () => gez('ayarlar') },
      { id: 'kayit', ad: 'İşlem kaydı', alt: 'Kim, ne zaman, ne yaptı', sec: () => gez('kayit') },
      { id: 'cop', ad: 'Çöp kutusu', alt: v.cop.length ? `${v.cop.length} kayıt, ${AYAR.copGun} gün saklanır` : 'Boş', sec: () => gez('cop') },
    ]} />
  );
}

function Konular({ v, ac }: { v: YonetimVerisi; ac: (id: string) => void }) {
  const [ara, setAra] = useState('');
  const [suz, setSuz] = useState<'Hepsi' | 'Onay bekliyor' | 'Yayında'>('Hepsi');
  const l = v.uniteler.filter((u) => (suz === 'Hepsi' || (suz === 'Yayında') === !!u.onay) && kucuk(`${u.ad} ${u.ders}`).includes(kucuk(ara)));
  return (
    <>
      <Ara ad="Konu ya da ders ara" deger={ara} yaz={setAra} />
      <Suzgec liste={['Hepsi', 'Onay bekliyor', 'Yayında']} deger={suz} sec={setSuz} />
      {[...new Set(l.map((u) => u.grup))].map((grup) => (
        <Satirlar key={grup} baslik={grup} liste={l.filter((u) => u.grup === grup).map((u) => {
          const ayri = u.konular.filter((k) => k.ayri).length;
          return {
            id: u.id, ad: u.ad, yan: u.ders, sec: () => ac(u.id), alt: `${u.konular.length - ayri} konu · ${u.onay ? `Onaylayan: ${u.onay.kim}` : 'Öğrenciye kapalı'}`,
            isaret: u.gonder ? `${u.gonder.kim}, yanıt bekleniyor` : !u.onay ? 'Onaylayan yok' : ayri > 0 && `${ayri} konu ayrıldı`,
          };
        })} />
      ))}
      {!l.length && <p className="kutu">Burada konu yok.</p>}
      <p className="soluk">Branş öğretmeni onaylamadan konu öğrenciye görünmez.</p>
    </>
  );
}

const KAYIT_TURLERI = ['Hepsi', 'Hesap', 'Fiyat', 'Konu', 'Şablon', 'Ayar'] as const;

function Kayitlar({ v }: { v: YonetimVerisi }) {
  const [ara, setAra] = useState('');
  const [tur, setTur] = useState<(typeof KAYIT_TURLERI)[number]>('Hepsi');
  const oku = (r: IslemKaydi) => (r.hesap ? `${bul(v, r.hesap)?.ad ?? 'Silinmiş hesap'}: ` : '') + r.yazi;
  const g = (t: string) => gunYaz(t, v.tarih);
  const l = v.kayit.filter((r) => (tur === 'Hepsi' || r.tur === tur) && kucuk(`${r.kim} ${oku(r)} ${g(r.gun)}`).includes(kucuk(ara)));
  return (
    <>
      <Ara ad="Kişi, gün ya da işlem ara" deger={ara} yaz={setAra} />
      <Suzgec liste={KAYIT_TURLERI} deger={tur} sec={setTur} />
      {[...new Set(l.map((r) => r.gun))].map((gun) => (
        <section className="liste" key={gun}>
          <h2>{gun === v.tarih ? 'Bugün' : g(gun)}</h2>
          <div className="gorusmeler">{l.filter((r) => r.gun === gun).map((r, i) => <div key={i}><strong>{r.saat}</strong><span>{oku(r)}<small>{r.kim}</small></span></div>)}</div>
        </section>
      ))}
      {!l.length && <p className="kutu">{v.kayit.length ? 'Uyan kayıt yok.' : 'Henüz kayıt yok.'}</p>}
      <p className="soluk">Bu kayıtları yönetici dahil kimse değiştiremez ya da silemez.</p>
    </>
  );
}
