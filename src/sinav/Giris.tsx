import { useEffect, useRef, useState } from 'react';
import { dersNeti, netYaz, toplamNet } from '../ortak/net';
import type { Oturum } from '../ortak/oturum';
import { Bag, Dugme, useIslem } from '../ortak/parcalar';
import { Pencere } from '../ortak/Pencere';
import { kisaTarih } from '../ortak/tarih';
import { git, yerineGit } from '../ortak/yol';
import { DENEME, servis, type DenemelerBilgisi, type KarneOkuma, type OkunanKarne, type Sinav } from '../servis';
import { Bas, Govde, listeye, type P } from './Denemelerim';
import { dersSorunu, kesit, okunanSayi, toplamTutuyor } from './karne';
import { adOner, ayniDeneme, birlesecek, denetle, dersi, doluMu, fazlaMi, kacanVar, kapsamDersleri, kapsamlari, karneFarki, sayilari, sirali, tamamla, tarihVeKapsam, type Giris, type Kapsam } from './mantik';
import { yeniKimlik, type Taslak } from './useSinavlar';

const EN_BUYUK = 20 * 1024 * 1024;

function yeniTaslak(v: DenemelerBilgisi): Taslak {
  const yayin = sirali(v.sinavlar).at(-1)?.yayin ?? '';
  return { id: yeniKimlik(), yayin, ad: adOner(v.sinavlar, yayin, 'tam', ''), tarih: v.tarih, kapsam: 'tam', tek: v.dersler.some((d) => d.ad === 'Matematik') ? 'Matematik' : v.dersler[0].ad, g: {} };
}

/** Elle giriş her zaman aynı boyda durur, karne herkeste yok. */
function ElleGir({ v, b }: Pick<P, 'v' | 'b'>) {
  return (
    <section className="kutu bolum">
      <p>{!v.karneKapali && <strong>Karnen yok mu?</strong>}<span>Yanlış ve boş sayılarını yaz, 1 dakika sürer.</span></p>
      <Dugme bos onClick={() => { b.taslakYaz(yeniTaslak(v)); yerineGit('denemelerim/giris'); }}>Elle gir</Dugme>
    </section>
  );
}

export function KarneYukle({ v, b, oturum }: P & { oturum: Oturum }) {
  const secici = useRef<HTMLInputElement>(null);
  const is = useIslem();
  const geldi = (dosya?: File) => {
    if (!dosya) return;
    if (!/\.pdf$/i.test(dosya.name)) return is.uyar('Yalnız PDF yükleyebilirsin. Karnen kâğıttaysa elle gir.');
    if (dosya.size > EN_BUYUK) return is.uyar('Dosya çok büyük. En çok 20 MB olabilir.');
    void is.calistir(() => servis.karneYukle(oturum, dosya, b.tur), (y) => {
      b.taslakYaz(null);
      b.al(y);
      yerineGit('denemelerim/oku');
    });
  };
  return (
    <Govde>
      <Bas geri={listeye} geriYazi="Kapat" baslik={v.tur ? `${v.tur} denemesi ekle` : 'Deneme ekle'} />
      {(is.uyari || b.cevrimdisi) && <p role="alert" className="uyari">{b.cevrimdisi ? 'Karne okumak için internet gerekiyor. Elle girebilirsin.' : is.uyari?.metin}</p>}
      {!v.karneKapali && <section className="kutu bolum">
        <h2>Karneni yükle</h2>
        <p>Sayıları ve konuları karnenden biz okuruz. Sen yalnız kontrol edersin.</p>
        <input ref={secici} type="file" hidden accept="application/pdf,.pdf" onChange={(e) => { geldi(e.target.files?.[0]); e.target.value = ''; }} />
        <Dugme kapali={is.mesgul || b.cevrimdisi} onClick={() => !is.mesgul && !b.cevrimdisi && secici.current?.click()}>{is.mesgul ? 'Okunuyor…' : 'PDF seç'}</Dugme>
        <p className="soluk">Karnen bu cihazda okunur, dosyan bize gönderilmez. TC kimlik numaranı ve sıralamanı almayız.</p>
      </section>}
      <ElleGir v={v} b={b} />
      {DENEME && <p className="soluk">Deneme sürümünde dosyan okunmaz, örnek karne gelir.</p>}
    </Govde>
  );
}

const HATALAR: Record<Exclude<KarneOkuma['durum'], 'okunuyor' | 'okundu'>, [string, string]> = {
  okunamadi: ['Karneni okuyamadık.', 'Sayfa bulanık ya da eksik. Hiçbir şey kaydetmedik.'],
  karneDegil: ['Bu dosyada deneme sonucu bulamadık.', 'Başka bir dosya seçmiş olabilirsin. Hiçbir şey kaydetmedik.'],
  taninmadi: ['Bu karne düzenini henüz tanımıyoruz.', 'Şimdilik elle girebilirsin. Hiçbir şey kaydetmedik.'],
  baskasi: ['Bu karnedeki ad seninkiyle aynı değil.', 'Kaydetmedik. Karne seninse koçun bakabilir.'],
};

const karneTaslagi = (v: DenemelerBilgisi, k: OkunanKarne): Taslak => ({
  id: yeniKimlik(), karne: true, yayin: k.yayin, ad: k.ad, adElle: true, tarih: k.tarih, kapsam: 'tam', tek: '',
  g: Object.fromEntries(v.dersler.map((d) => [d.ad, [k.dersler[d.ad]?.yanlis, k.dersler[d.ad]?.bos].map((n) => (n === undefined ? '' : String(n))) as [string, string]])),
});

/** Karnede yayın, ad ya da tarih yazmıyorsa öğrenciye sorulur. */
const bilgisiTam = (t: Taslak) => !!t.yayin.trim() && !!t.ad.trim() && !!t.tarih;

export function Okuma({ v, b }: P) {
  const is = useIslem();
  const { okuma } = v;
  const { taslak, taslakYaz } = b;
  useEffect(() => {
    if (!okuma) return yerineGit('denemelerim/ekle');
    if (okuma.durum !== 'okundu') return;
    const t = taslak?.karne ? taslak : karneTaslagi(v, okuma.karne);
    if (t !== taslak) taslakYaz(t);
    yerineGit(bilgisiTam(t) ? 'denemelerim/sayilar' : 'denemelerim/giris');
  }, [okuma, taslak, taslakYaz, v]);
  if (!okuma || okuma.durum === 'okundu') return <Govde><p role="status">Açılıyor…</p></Govde>;

  const vazgec = () => void is.calistir(b.karneSil, (y) => { b.al(y); yerineGit('denemelerim/ekle'); });
  const uyari = is.uyari && <p role="alert" className="uyari">{is.uyari.metin}</p>;
  if (okuma.durum === 'okunuyor')
    return (
      <Govde>
        <Bas geri={listeye} baslik="Karnen okunuyor…" />
        <p role="status">Çıkabilirsin. Hazır olunca Denemelerim'de görünür.</p>
        <div aria-hidden="true" className="okuma-seridi"><i /></div>
        {uyari}
        <Dugme bos kapali={is.mesgul} onClick={vazgec}>Vazgeç</Dugme>
      </Govde>
    );
  const [baslik, metin] = HATALAR[okuma.durum];
  return (
    <Govde>
      <Bas geri={listeye} baslik={baslik} alt={metin} />
      {uyari}
      <Dugme kapali={is.mesgul} onClick={vazgec}>{okuma.durum === 'okunamadi' ? 'Yeniden dene' : 'Başka dosya seç'}</Dugme>
      {okuma.durum === 'baskasi' && <Dugme bos onClick={() => git('mesajlar')}>Koçuma sor</Dugme>}
      <Dugme bos onClick={() => { void b.karneSil().then(b.al).catch(() => {}); b.taslakYaz(yeniTaslak(v)); yerineGit('denemelerim/giris'); }}>Elle gir</Dugme>
    </Govde>
  );
}

const Cipler = ({ ad, liste, secili, sec }: { ad: string; liste: [string, string][]; secili: string; sec: (d: string) => void }) => (
  <fieldset className="cipler">
    <legend>{ad}</legend>
    {liste.map(([d, yazi]) => <button type="button" key={d} aria-pressed={d === secili} onClick={() => sec(d)}>{yazi}</button>)}
  </fieldset>
);

/** Hepsi dolu gelir, çoğu zaman yalnız Devam'a basılır. */
export function Hangisi({ v, b, t }: P & { t: Taslak }) {
  const [uyari, setUyari] = useState('');
  const [ayni, setAyni] = useState<Sinav | null>(null);
  const yayinlar = [...new Set(sirali(v.sinavlar).reverse().map((x) => x.yayin))];
  const yaz = (ek: Partial<Taslak>) => {
    const y = { ...t, ...ek };
    if (!y.adElle) y.ad = adOner(v.sinavlar, y.yayin, y.kapsam, y.tek);
    setUyari('');
    b.taslakYaz(y);
  };
  const dersler = kapsamDersleri(v, t.kapsam, t.tek);
  const ileri = (zorla = false) => {
    if (!t.yayin.trim()) return setUyari('Yayın ya da kurum adını yaz.');
    if (!t.ad.trim()) return setUyari('Denemeye bir ad yaz.');
    if (!t.tarih || t.tarih > v.tarih) return setUyari('Tarih bugün ya da daha önce olmalı.');
    const x = !zorla && !t.karne && ayniDeneme(v.sinavlar, t, dersler);
    if (x) return setAyni(x);
    // Kapsam değiştiyse eski derslerin sayıları kalmaz.
    b.taslakYaz({ ...t, g: Object.fromEntries(Object.entries(t.g).filter(([ad]) => dersler.includes(ad))) });
    if (t.karne) yerineGit('denemelerim/sayilar');
    else git('denemelerim/sayilar');
  };
  const geri = () => {
    if (t.karne) return yerineGit('denemelerim/sayilar');
    if (t.duzelt) return yerineGit('denemelerim/' + t.id);
    if (!Object.keys(t.g).length) b.taslakYaz(null);
    listeye();
  };
  return (
    <Govde alt={<Dugme onClick={() => ileri()}>Devam</Dugme>}>
      <Bas geri={geri} geriYazi={t.karne ? 'Geri' : t.duzelt ? 'Vazgeç' : 'Kapat'} baslik={t.duzelt || t.karne ? 'Denemeyi düzelt' : 'Hangi deneme?'} />
      {uyari && <p role="alert" className="uyari">{uyari}</p>}
      <label className="yazi">Yayın ya da kurum<input autoComplete="off" value={t.yayin} onChange={(e) => yaz({ yayin: e.target.value })} /></label>
      {yayinlar.length > 1 && <div className="cipler">{yayinlar.map((y) => <button type="button" key={y} aria-pressed={y === t.yayin} onClick={() => yaz({ yayin: y })}>{y}</button>)}</div>}
      <label className="yazi">Adı <span className="soluk">(istersen değiştir)</span><input autoComplete="off" value={t.ad} onChange={(e) => yaz({ ad: e.target.value, adElle: true })} /></label>
      <label className="yazi">Tarih<input type="date" max={v.tarih} value={t.tarih} onChange={(e) => yaz({ tarih: e.target.value })} /></label>
      {!t.duzelt && !t.karne && (
        <>
          <Cipler ad="Hangi bölümü çözdün?" liste={kapsamlari(v)} secili={t.kapsam} sec={(k) => yaz({ kapsam: k as Kapsam })} />
          {t.kapsam === 'tek' && <Cipler ad="Ders" liste={v.dersler.map((d) => [d.ad, d.ad])} secili={t.tek} sec={(tek) => yaz({ tek })} />}
        </>
      )}
      {ayni && (
        <Pencere baslik={`${kisaTarih(ayni.tarih)} günü bir denemen var. Aynısı mı?`} kapat={() => setAyni(null)}>
          <p>{ayni.ad} · {tarihVeKapsam(v, ayni).split(' · ')[1]}</p>
          <Dugme onClick={() => { b.taslakYaz(t.saklanan ?? null); yerineGit('denemelerim/' + ayni.id); }}>Onu aç</Dugme>
          <Dugme bos onClick={() => { setAyni(null); ileri(true); }}>{t.duzelt ? 'Hayır, ayrı deneme' : 'Hayır, yeni deneme'}</Dugme>
          <Bag onClick={() => setAyni(null)}>Vazgeç</Bag>
        </Pencere>
      )}
    </Govde>
  );
}

type Sor = { tur: 'bos'; ders: string } | { tur: 'tutmaz'; ders: string } | { tur: 'toplam' } | { tur: 'vazgec' };
type Yer = [ders: string, i: 0 | 1];

/** Yanlış ve boş girişi. Karneden gelince yalnız okunamayan ya da tutmayan sayı sorulur. */
export function Sayilar({ v, b, t, bildir }: P & { t: Taslak }) {
  const adlar = t.karne ? v.dersler.map((d) => d.ad) : kapsamDersleri(v, t.kapsam, t.tek);
  const karne = t.karne && v.okuma?.durum === 'okundu' ? v.okuma.karne : undefined;
  const [odak, setOdak] = useState<Yer | null>(() => (t.karne ? null : [adlar.find((a) => !t.g[a]) ?? adlar[0], 0]));
  /** Kutuya yeni girildi, ilk rakam eskisinin yerine yazılır. */
  const [taze, setTaze] = useState(true);
  const [sor, setSor] = useState<Sor | null>(null);
  const kutular = useRef<Record<string, HTMLInputElement | null>>({});
  const kayip = t.karne && !karne;
  useEffect(() => {
    if (kayip) {
      // Karne başka cihazda kaydedildi ya da süresi doldu.
      b.taslakYaz(null);
      listeye();
    }
  }, [b, kayip]);
  useEffect(() => {
    if (!odak || sor) return;
    const k = kutular.current[odak.join('-')];
    k?.focus({ preventScroll: true });
    k?.closest('.ders-satiri')?.scrollIntoView({ block: 'nearest' });
  }, [odak, sor]);
  if (kayip) return null;

  const yazG = (g: Giris) => b.taslakYaz({ ...t, g });
  const kutu = ([ad, i]: Yer) => {
    const e = t.g[ad];
    return e && e !== 'yok' ? e[i] : '';
  };
  const kutuYaz = ([ad, i]: Yer, deger: string) => {
    const e = t.g[ad];
    const y: [string, string] = e && e !== 'yok' ? [...e] : ['', ''];
    y[i] = deger.replace(/\D/g, '').slice(0, 2);
    const g = { ...t.g, [ad]: y };
    if (!y[0] && !y[1] && !t.karne) delete g[ad];
    setTaze(false);
    yazG(g);
  };
  const git_ = (yer: Yer | null) => {
    if (odak && !t.karne && odak[0] !== yer?.[0]) yazG(tamamla(t.g, odak[0]));
    setTaze(true);
    setOdak(yer);
  };
  const bas = (n: string) => {
    if (!odak) return;
    const eski = taze ? '' : kutu(odak);
    if (eski.length < 2) kutuYaz(odak, eski + n);
  };
  const eksikler = adlar.flatMap((ad) => ([0, 1] as const).filter((i) => !doluMu(t.g[ad]) && !kutu([ad, i])).map((i): Yer => [ad, i]));
  const sorun = (ad: string) => (t.karne ? dersSorunu(v, ad, karne!.dersler[ad], sayilari(t.g[ad])) : fazlaMi(v, t.g, ad) ? 'fazla' : '');
  const sorunlu = adlar.filter((ad) => ['fazla', 'tutmuyor'].includes(sorun(ad)));
  const dersler = Object.fromEntries(adlar.flatMap((ad) => { const s = sayilari(t.g[ad]); return s ? [[ad, s]] : []; })) as Sinav['dersler'];
  const net = eksikler.length || sorunlu.some((ad) => sorun(ad) === 'fazla') ? 0 : toplamNet(v, dersler);
  const toplamUyar = !!karne && !eksikler.length && toplamTutuyor(v, karne, dersler);

  const sonraki = () => {
    if (t.karne) return git_(eksikler.find(([a, i]) => a !== odak?.[0] || i !== odak?.[1]) ?? eksikler[0] ?? null);
    if (!odak) return;
    if (odak[1] === 0) return git_([odak[0], 1]);
    const n = adlar.indexOf(odak[0]) + 1;
    if (adlar[n]) git_([adlar[n], 0]);
    else yazG(tamamla(t.g, odak[0]));
  };

  const an = () => new Date().toISOString();
  const bitir = (s: Sinav['dersler'], boyle?: boolean) => {
    const ortak = { id: t.id, yayin: t.yayin.trim(), ad: t.ad.trim(), tarih: t.tarih, kapsam: t.kapsam, dersler: s };
    const eski = t.karne ? birlesecek(v.sinavlar, ortak) : undefined;
    const id = eski?.id ?? t.id;
    b.yaz({ tur: 'kaydet', an: an(), karne: t.karne, sinav: { ...ortak, ...(karne && { kazanimlar: karne.kazanimlar, boyle }) } });
    b.taslakYaz(t.saklanan ?? null);
    if (t.duzelt) {
      history.go(-2);
      return bildir('Düzeltildi.');
    }
    if (!kacanVar(s)) {
      listeye();
      return bildir('Kaydettik. Yanlışın ve boşun yok.');
    }
    yerineGit(`denemelerim/${id}/${t.karne ? 'oneri' : 'konular'}`);
    if (eski) bildir(karneFarki(eski, s));
  };
  const kaydet = (gg?: Giris) => {
    if (t.karne) {
      if (!bilgisiTam(t)) return git('denemelerim/giris');
      const fazla = adlar.find((ad) => sorun(ad) === 'fazla');
      if (fazla) return git_([fazla, 0]);
      if (eksikler.length) return git_(eksikler[0]);
      const tutmaz = adlar.find((ad) => sorun(ad) === 'tutmuyor');
      if (tutmaz) return setSor({ tur: 'tutmaz', ders: tutmaz });
      return toplamUyar ? bitir(dersler) : setSor({ tur: 'toplam' });
    }
    const g = adlar.reduce(tamamla, gg ?? t.g);
    yazG(g);
    const d = denetle(v, adlar, g);
    if (d.tur === 'hicYok') return bildir('Önce yanlış ve boş sayılarını yaz.');
    if (d.tur !== 'tamam') return d.tur === 'fazla' ? git_([d.ders, 0]) : setSor({ tur: 'bos', ders: d.ders });
    setSor(null);
    bitir(d.dersler);
  };
  const boyle = () => bitir(dersler, true);
  const bosCevap = (e: Giris[string]) => () => {
    setSor(null);
    kaydet({ ...t.g, [(sor as { ders: string }).ders]: e });
  };

  const eksikDers = [...new Set(eksikler.map(([ad]) => ad))];
  const ust = !t.karne ? null
    : eksikler.length ? [`${eksikDers[0]} ${eksikler[0][1] ? 'boşunu' : 'yanlışını'} okuyamadık. Karnende kaç yazıyor?`, 'uyari']
    : sorunlu.length ? ['Bir ders karnenle tutmuyor.', 'uyari']
    : !toplamUyar ? [`Toplam netin ${netYaz(net)}, karnende ${netYaz(karne!.toplam!)} yazıyor. Sayılara bir daha bak.`, 'uyari']
    : [`Toplam netin ${netYaz(net)}.${karne!.toplam === undefined ? ' Sayılara bir kez bak.' : ' Karnendekiyle aynı.'}`, 'tamam'];
  const hepsiDolu = !eksikler.length;

  return (
    <Govde
      alt={
        <>
          {(!t.karne || odak) && (
            <div role="group" aria-label="Rakamlar" className="tuslar">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'].map((n) => <button type="button" key={n} onClick={() => bas(n)}>{n}</button>)}
              <button type="button" className="sil" onClick={() => odak && kutuYaz(odak, taze ? '' : kutu(odak).slice(0, -1))}>Sil</button>
              <button type="button" className="ileri" onClick={sonraki}>Sonraki</button>
            </div>
          )}
          <Dugme bos={!hepsiDolu} onClick={() => kaydet()}>{t.karne && eksikler.length ? (eksikler.length > 1 ? `${eksikler.length} eksik sayıyı yaz` : 'Eksik sayıyı yaz') : 'Kaydet'}</Dugme>
        </>
      }
    >
      <Bas
        geri={() => (t.karne ? setSor({ tur: 'vazgec' }) : history.back())}
        geriYazi={t.karne ? 'Vazgeç' : 'Geri'}
        baslik={t.karne ? 'Karneni okuduk' : 'Kaç yanlış, kaç boş?'}
        alt={`${t.ad} · ${kisaTarih(t.tarih)}`}
      />
      {ust && <p role="status" className={ust[1]}>{ust[0]}</p>}
      <div className="ders-girisi">
        <div aria-hidden="true" className="ders-satiri baslik"><span /><span>Yanlış</span><span>Boş</span></div>
        {adlar.map((ad) => {
          const { soru } = dersi(v, ad);
          const s = sorun(ad);
          const e = t.g[ad];
          const n = sayilari(e);
          const okunamadi = karne && !okunanSayi(karne.dersler[ad]);
          return (
            <div className={`ders-satiri${odak?.[0] === ad ? ' burada' : ''}`} key={ad}>
              <span><strong>{ad}</strong> <span className="soluk">{soru} soru</span><small>{e === 'yok' ? 'Çözülmedi' : n && s !== 'fazla' ? `${soru - n[0] - n[1]} doğru · ${netYaz(dersNeti(v, ad, n))} net` : '\u00a0'}</small></span>
              {([0, 1] as const).map((i) => (
                <input
                  key={i}
                  ref={(k) => { kutular.current[`${ad}-${i}`] = k; }}
                  type="text"
                  inputMode="none"
                  autoComplete="off"
                  maxLength={2}
                  aria-label={`${ad} ${i ? 'boş' : 'yanlış'}`}
                  aria-invalid={s === 'fazla' || undefined}
                  value={kutu([ad, i])}
                  onFocus={(ev) => { ev.target.select(); if (odak?.[0] !== ad || odak[1] !== i) git_([ad, i]); }}
                  onChange={(ev) => kutuYaz([ad, i], ev.target.value)}
                  onKeyDown={(ev) => { if (ev.key === 'Enter') { ev.preventDefault(); sonraki(); } }}
                />
              ))}
              {s === 'fazla' && <p role="alert" className="dikkat">{ad} {soru} soru. Yanlış ve boş toplamı {soru === 20 ? "20'yi" : `${soru}'u`} geçemez.</p>}
              {s === 'tutmuyor' && <p role="alert" className="dikkat">Karnendeki satırla tutmuyor. Yanlış ve boşa bir daha bak.</p>}
              {karne && (s === 'tutmuyor' || (okunamadi && s === 'eksik')) && <p className="kesit"><small>Karnende yazan</small><strong>{kesit(karne.dersler[ad])}</strong></p>}
            </div>
          );
        })}
      </div>
      {t.karne && <Bag className="kucuk" onClick={() => git('denemelerim/giris')}>Adı ya da tarihi değiştir</Bag>}

      {sor?.tur === 'bos' && (
        <Pencere baslik={`${sor.ders} boş kaldı.`} kapat={() => setSor(null)}>
          <Dugme bos onClick={bosCevap(['0', '0'])}>Hepsi doğru</Dugme>
          <Dugme bos onClick={bosCevap('yok')}>Bu dersi çözmedim</Dugme>
          <Bag onClick={() => setSor(null)}>Vazgeç</Bag>
        </Pencere>
      )}
      {(sor?.tur === 'tutmaz' || sor?.tur === 'toplam') && (
        <Pencere baslik={sor.tur === 'toplam' ? 'Toplam karnenle tutmuyor.' : `${sor.ders} karnenle tutmuyor.`} kapat={() => setSor(null)}>
          <p>{sor.tur === 'toplam' ? `Karnende ${netYaz(karne!.toplam!)} net. Bu sayılarla ${netYaz(net)} net.` : `Karnende ${kesit(karne!.dersler[sor.ders]).split(', ').filter((_, i) => i % 3 === 0).join(', ')}. Yazdığın sayılarla ${dersi(v, sor.ders).soru - dersler[sor.ders][0] - dersler[sor.ders][1]} doğru, ${netYaz(dersNeti(v, sor.ders, dersler[sor.ders]))} net.`}</p>
          <Dugme onClick={() => { git_([sor.tur === 'tutmaz' ? sor.ders : adlar[0], 0]); setSor(null); }}>Sayılara bakayım</Dugme>
          <Dugme bos onClick={boyle}>Karnede böyle yazıyor</Dugme>
          <p className="soluk">Böyle kaydedersen koçun da bakacak.</p>
        </Pencere>
      )}
      {sor?.tur === 'vazgec' && <KarneVazgec b={b} kapat={() => setSor(null)} />}
    </Govde>
  );
}

function KarneVazgec({ b, kapat }: Pick<P, 'b'> & { kapat: () => void }) {
  const is = useIslem();
  return (
    <Pencere baslik="Bu karneden vazgeçelim mi?" kapat={kapat}>
      <p>Kaydetmedik. Karnenden okuduklarımız silinir.</p>
      {is.uyari && <p role="alert" className="uyari">{is.uyari.metin}</p>}
      <Dugme kapali={is.mesgul} onClick={() => void is.calistir(b.karneSil, (y) => { b.taslakYaz(null); b.al(y); listeye(); })}>Vazgeç, sil</Dugme>
      <Dugme bos onClick={kapat}>Kontrole dön</Dugme>
      <Bag onClick={listeye}>Sonra kontrol ederim</Bag>
    </Pencere>
  );
}
