import { useState, type ReactNode } from 'react';
import { Cerceve } from '../koc/Cerceve';
import { useKilit } from '../koc/Kilit';
import { KocDuzeni } from '../koc/KocDuzeni';
import { NotPenceresi } from '../koc/Pencereler';
import { gunAdi, GUNLER } from '../hafta/mantik';
import { yonelme } from '../ortak/metin';
import { oturumDeposu, type Oturum } from '../ortak/oturum';
import { Bag, Dugme, useBildirim } from '../ortak/parcalar';
import { bugunTarihi, gunAraligi, gunFarki, haftaninGunu, kisaTarih, uzunTarih } from '../ortak/tarih';
import { yerineGit } from '../ortak/yol';
import { DENEME, type Randevu, type RandevuYeri, type SabitGorusme } from '../servis';
import { anYazisi, baslangic, dakika, doluluk, katilim, odaAdresi, onunde, saatten, sirala, surer, tasimaOnerisi, TUR_ADI, yerleriBol } from './mantik';
import { Bekleme, gorusmeyiAc, Kart, SaatSecenekleri, useRandevuIsi, Uyari, yeniKimlik } from './Parcalar';
import { useRandevu } from './useRandevu';

type Acik = { tur: 'yer' } | { tur: 'tasi' } | { tur: 'oda' } | { tur: 'sabit'; ogrenci?: string } | { tur: 'koy'; yer: RandevuYeri } | { tur: 'not' | 'islem' | 'ara' | 'yeniden' | 'saat'; id: string };

/** Randevunun koçtaki kısa açıklaması. */
const kimden = (r: Randevu) => ({ sabit: 'Sabit görüşme', ogrenci: 'Kendisi aldı', koc: 'Senin davetin', veli: r.katilan === 'veli' ? `Velisi aldı, ${r.ogrenci} katılmıyor` : `Velisi aldı, ${r.ogrenci} ile birlikte` })[r.tur];

export function KocRandevu({ oturum }: { oturum: Oturum }) {
  const d = useRandevu(oturum);
  const { veri: v, simdi } = d;
  const kilit = useKilit(oturum);
  const [bildirim, bildir] = useBildirim();
  const [acik, setAcik] = useState<Acik | null>(null);
  const [gun, setGun] = useState('');
  const [girilen, setGirilen] = useState<string[]>([]);
  // Yarım notlar koçun Bugün ekranıyla ortaktır.
  const depo = oturumDeposu(oturum);
  const [taslak, setTaslak] = useState<Record<string, string | undefined>>(() => depo.oku('taslak') ?? {});
  const kapat = () => setAcik(null);
  const is = useRandevuIsi(d, kapat, bildir);
  if (kilit) return kilit;

  const ac = (a: Acik) => {
    if (d.cevrimdisi && a.tur !== 'not' && a.tur !== 'ara' && a.tur !== 'islem') return bildir('Bunun için internet gerekiyor.');
    is.setUyari('');
    setAcik(a);
  };
  const taslakYaz = (id: string, m?: string) =>
    setTaslak((t) => {
      const yeni = { ...t, [id]: m };
      depo.yaz('taslak', yeni);
      return yeni;
    });
  const sakla = (r: Randevu) => `${r.ogrenci} · ${r.sinif} · ${anYazisi(r, simdi)}`;

  const icerik = () => {
    if (!v) return <Bekleme defter={d} />;
    const { ayar, randevular: l } = v;
    const gunler = v.gunler ?? [];
    const secili = gunler.includes(gun) ? gun : gunler.find((g) => v.yerler.some((y) => y.kime === 'koc' && y.tarih === g) && gunFarki(v.tarih, g) > 1) ?? gunler[0];
    const geriAl = (r: Randevu) => <Bag className="kucuk" onClick={() => void is.islet({ tur: 'geriAl', id: r.id }, 'Geri alındı.', { pencere: false, kapildi: 'Geri alınamadı, eski saat dolmuş.' })}>Geri al</Bag>;
    const geriAlinir = (r: Randevu) => !!r.bildirim && r.bildirim > simdi;

    // Bugünden taşınan görüşme de geri alınabildiği sürece burada durur.
    const bugun = sirala(l.filter((r) => (r.tarih === v.tarih && ['var', 'kocIptal', 'olmadi', 'iptal'].includes(r.durum)) || (r.onceki?.tarih === v.tarih && geriAlinir(r))).map((r) => ({ r, tarih: v.tarih, saat: r.tarih === v.tarih ? r.saat : r.onceki!.saat })));
    const bugunSatiri = ({ r, saat }: (typeof bugun)[number]) => {
      const tasindi = r.tarih !== v.tarih;
      if (tasindi || r.durum !== 'var') {
        const sonuc = tasindi ? `Yeni saat: ${anYazisi(r, simdi)}.` : { olmadi: `Görüşemediniz. ${r.tur === 'veli' ? 'Velisi' : r.ogrenci} yeni saat seçecek.`, kocIptal: `İptal ettin. ${r.tur === 'veli' ? 'Velisi' : r.ogrenci} yeni saat seçecek.`, iptal: 'İptal etti.' }[r.durum as 'olmadi'];
        return (
          <div key={r.id}>
            <strong>{saat}</strong>
            <span><strong>{r.ogrenci} · {r.sinif}</strong><small>{sonuc}{geriAlinir(r) && ' Bildirim 1 dakika sonra gider.'}</small>{geriAlinir(r) && geriAl(r)}</span>
            {r.durum === 'olmadi' && <Dugme bos onClick={() => ac({ tur: 'ara', id: r.id })}>Ara</Dugme>}
          </div>
        );
      }
      const hal = katilim(ayar, r, simdi);
      const son = sirala(l.filter((x) => x.ogrenciId === r.ogrenciId && x.not && x.tarih < v.tarih)).at(-1)?.not?.odev;
      const girdi = girilen.includes(r.id);
      const yardim = r.yardim && { ara: 'Bağlanamadı, aramanı bekliyor.', rahat: 'Şu an rahat konuşamıyor. Ailesine söyleme.', yedek: 'Yedek bağlantıda.' }[r.yardim];
      const alt = r.not ? 'Not kaydedildi' : r.goruntulu ? (son && r.katilan !== 'veli' ? 'Görüntülü. Geçen sefer: ' + son : 'Görüntülü') : `Yüz yüze${baslangic(r) <= simdi ? '. Notu eksik' : ''}`;
      const notDugmesi = <Dugme bos={!!r.not || !r.goruntulu} onClick={() => ac({ tur: 'not', id: r.id })}>{r.not ? 'Notu aç' : 'Notu yaz'}</Dugme>;
      return (
        <div key={r.id} className={r.yardim ? 'yardim' : undefined}>
          <strong>{saat}</strong>
          <span>
            <strong>{r.ogrenci} · {r.sinif}</strong>
            {r.tur === 'veli' && <small>{kimden(r)}</small>}
            {yardim ? <small className="dikkat">{yardim}</small> : <small>{alt}</small>}
            {r.konu && <small>Konu: {r.konu}</small>}
            {hal === 'erken' && r.goruntulu && !r.not && <small>Katılma {saatten(dakika(r.saat) - ayar.onceAc)} itibarıyla açılır.</small>}
            {girdi && hal === 'acik' && !r.not && r.yardim !== 'ara'
              ? <Bag className="kucuk" onClick={() => ac({ tur: 'yeniden', id: r.id })}>Görüşmeyi yeniden aç</Bag>
              : <Bag className="kucuk" onClick={() => ac({ tur: 'islem', id: r.id })}>Diğer işlemler</Bag>}
          </span>
          {r.not ? notDugmesi
            : r.yardim === 'ara' ? <Dugme onClick={() => ac({ tur: 'ara', id: r.id })}>Ara</Dugme>
            : r.gorusuldu || (girdi && r.yardim !== 'yedek') || hal === 'bitti' || (!r.goruntulu && baslangic(r) <= simdi) ? notDugmesi
            : r.goruntulu && hal === 'acik' && <Dugme onClick={() => { gorusmeyiAc(r, r.yardim === 'yedek', bildir); setGirilen((x) => [...x, r.id]); if (r.yardim === 'yedek') void d.yap({ tur: 'yardim', id: r.id, ne: undefined }); }}>{r.yardim === 'yedek' ? 'Yedek bağlantıyı aç' : 'Görüşmeye katıl'}</Dugme>}
        </div>
      );
    };

    // Yanıtlar: koçun bakıp kapatacağı satırlar.
    const yanit = l.filter((r) => r.yeni && (r.durum === 'reddedildi' || r.veliYanit === 'uymuyor'));
    const tasinacak = sirala(l.filter((r) => r.tur === 'sabit' && r.tarih === v.tatil && surer(r)));
    const oneri = l.filter((r) => !!v.tatil && r.onceki?.tarih === v.tatil);
    const bekleyen = oneri.filter((r) => r.durum === 'davet').length;

    const adli = l.filter((r) => r.tarih === secili && surer(r));
    const digerDolu = (v.dolu ?? []).filter((x) => x.tarih === secili);
    const satirlar = sirala<{ tarih: string; saat: string; r?: Randevu; y?: RandevuYeri }>([...adli.map((r) => ({ tarih: r.tarih, saat: r.saat, r })), ...v.yerler.filter((y) => y.tarih === secili).map((y) => ({ tarih: y.tarih, saat: y.saat, y }))]);
    const say = (t: Randevu['tur']) => digerDolu.filter((x) => x.tur === t).length;
    const sabitler = (v.sabitler ?? []).filter((s) => s.saat).sort((a, b) => a.gun! - b.gun! || a.saat!.localeCompare(b.saat!));
    const D = gunler.length ? doluluk(v) : null;

    return (
      <>
        {!v.oda && (
          <Kart baslik="Görüşme adresin yok" metin={['Görüntülü görüşmede “Katıl” düğmesi bu adresi açar.']}>
            <Dugme bos onClick={() => ac({ tur: 'oda' })}>Adresini yaz</Dugme>
          </Kart>
        )}
        <section className="liste">
          <h2>Bugün</h2>
          <div className="gorusmeler">{bugun.length ? bugun.map(bugunSatiri) : <p>Bugün görüşme yok.</p>}</div>
        </section>

        {yanit.length > 0 && (
          <section className="liste">
            <h2>Yanıtlar</h2>
            {yanit.map((r) => (
              <div className="serit" key={r.id}>
                <span><strong>{r.ogrenci}</strong> <span className="soluk">{r.sinif}</span><small>{r.durum === 'reddedildi' ? `${anYazisi(r.onceki ?? r, simdi)} davetini şimdi istemedi.` : `Velisinin aldığı saat uymuyor: ${anYazisi(r, simdi)}.`}</small></span>
                <Bag className="kucuk" onClick={() => void is.islet({ tur: 'gordum', id: r.id }, '', { pencere: false })}>Tamam</Bag>
              </div>
            ))}
          </section>
        )}

        {v.tatil && tasinacak.length > 0 && (
          <Kart baslik={`${kisaTarih(v.tatil)} tatil`} metin={[`${tasinacak.length} sabit görüşmeye başka saat gerekiyor.`, oneri.length > 0 && `${oneri.length} öneri gitti, ${bekleyen} yanıt bekleniyor.`]}>
            <Dugme bos onClick={() => ac({ tur: 'tasi' })}>Yeni saat öner</Dugme>
          </Kart>
        )}
        {v.tatil && !tasinacak.length && oneri.length > 0 && (
          <Kart tur="sakin" baslik={`${kisaTarih(v.tatil)}: ${oneri.length} öneri gitti`} metin={[bekleyen ? `${bekleyen} yanıt bekleniyor. Uymayan başka saat seçer.` : 'Hepsi yanıtladı.']} />
        )}

        <section className="liste">
          <div className="iki-uc"><h2>Önündeki günler</h2><Bag className="kucuk" onClick={() => ac({ tur: 'yer' })}>Yer aç</Bag></div>
          <div role="group" aria-label="Gün seç" className="gun-sec">
            {gunler.map((g) => <button type="button" key={g} aria-pressed={g === secili} aria-label={uzunTarih(g)} onClick={() => setGun(g)}><span>{GUN_KISA[haftaninGunu(g)]}</span><strong>{Number(g.slice(8))}</strong></button>)}
          </div>
          <div className="gorusmeler">
            <p><strong>{secili && uzunTarih(secili)}</strong>{digerDolu.length > 0 && <small>{digerDolu.length} dolu yer daha: {say('sabit')} sabit, {digerDolu.length - say('sabit')} randevu</small>}</p>
            {satirlar.map(({ r, y, saat }) => (r ? (
              <div key={r.id}>
                <strong>{saat}</strong>
                <span>
                  <strong>{r.ogrenci} · {r.sinif}</strong>
                  <small>{r.durum === 'davet' ? 'Davet gitti, yanıtı bekleniyor' : r.onceki && r.bildirim ? `${uzunTarih(r.onceki.tarih)} yerine` : kimden(r)}</small>
                  {r.konu && <small>Konu: {r.konu}</small>}
                  {geriAlinir(r) ? geriAl(r)
                    : r.durum === 'davet' ? <Bag className="kucuk" onClick={() => void is.islet({ tur: 'iptal', id: r.id }, 'Davet geri alındı.', { pencere: false })}>Daveti geri al</Bag>
                    : <Bag className="kucuk" onClick={() => ac({ tur: 'islem', id: r.id })}>Diğer işlemler</Bag>}
                </span>
              </div>
            ) : y && (
              <div key={y.id}>
                <strong>{saat}</strong>
                <span><strong>Boş</strong><small>{{ koc: 'Senin koyacağın yer', ogrenci: 'Öğrenciye açık', veli: 'Veliye açık' }[y.kime]}</small></span>
                {y.kime === 'koc' && <Dugme bos onClick={() => ac({ tur: 'koy', yer: y })}>Görüşme koy</Dugme>}
              </div>
            )))}
            {!satirlar.length && <p>Bu gün boş yer yok.</p>}
          </div>
        </section>

        <section className="liste">
          <div className="iki-uc"><h2>Sabit görüşmeler</h2><Bag className="kucuk" onClick={() => ac({ tur: 'sabit' })}>Ekle</Bag></div>
          <div className="gorusmeler">
            {sabitler.map((s) => (
              <div key={s.id}>
                <strong>{s.saat}</strong>
                <span><strong>{s.ad} · {s.sinif}</strong><small>{sabitYazisi(s)}</small><Bag className="kucuk" onClick={() => ac({ tur: 'sabit', ogrenci: s.id })}>Değiştir</Bag></span>
              </div>
            ))}
            {!sabitler.length && <p>Sabit görüşmen yok. Kurarsan randevular iki hafta öncesinden kendiliğinden yazılır.</p>}
          </div>
        </section>

        {v.oda && (
          <div className="iki-uc"><span className="soluk">Görüşme adresin: {new URL(v.oda.baglanti).hostname}{v.oda.yedek ? '' : ', yedeği yok'}</span><Bag className="kucuk" onClick={() => ac({ tur: 'oda' })}>Değiştir</Bag></div>
        )}

        {D && (
          <Kart baslik={`${gunAraligi(D.bas, D.son)}: ${D.hepsi} yerin ${D.dolu} tanesi dolu`}>
            {D.satirlar.map((s) => (
              <div className="doluluk" key={s.ad}>
                <div className="iki-uc"><span>{s.ad}</span><strong>{s.dolu} / {s.hepsi}</strong></div>
                <progress aria-hidden="true" value={s.dolu} max={s.hepsi || 1} />
              </div>
            ))}
          </Kart>
        )}
      </>
    );
  };

  const pencere = () => {
    if (!acik || !v) return null;
    const { ayar, randevular } = v;
    const ortak = { kapat, bildirim };
    const vazgec = (ad = 'Vazgeç') => <Bag className="duz" onClick={kapat}>{ad}</Bag>;
    if (acik.tur === 'yer') return <YerAcPenceresi defter={d} is={is} gun={gun} setGun={setGun} {...ortak} />;
    if (acik.tur === 'oda') return <OdaPenceresi defter={d} is={is} {...ortak} />;
    if (acik.tur === 'sabit') return <SabitPenceresi key={acik.ogrenci} defter={d} is={is} kim={acik.ogrenci} {...ortak} />;
    if (acik.tur === 'koy') return <KoyPenceresi key={acik.yer.id} defter={d} is={is} yer={acik.yer} {...ortak} />;
    if (acik.tur === 'tasi') {
      const tasinan = sirala(randevular.filter((r) => r.tur === 'sabit' && r.tarih === v.tatil && surer(r)));
      const { oneriler, acikta } = tasimaOnerisi(v.yerler, tasinan);
      return (
        <Cerceve {...ortak} ust={`${kisaTarih(v.tatil!)} tatil`} baslik={oneriler.length ? 'Bu saatleri önerelim mi?' : 'Önce yer açman gerekiyor.'}>
          {oneriler.length > 0 && <p>Senin koyacağın yerlerden seçildi. Uymayan öğrenci başka saat seçer.</p>}
          <dl className="gorusme-notu">{oneriler.map(({ r, yer }) => <div key={r.id}><dt>{r.ogrenci}</dt><dd>{uzunTarih(yer.tarih)} {yer.saat}</dd></div>)}</dl>
          {acikta.length > 0 && oneriler.length > 0 && <p>{acikta.map((r) => r.ogrenci).join(', ')} için yer aç.</p>}
          <Uyari>{is.uyari}</Uyari>
          {oneriler.length
            ? <Dugme kapali={d.mesgul} onClick={() => void is.islet({ tur: 'tasi', oneriler: oneriler.map(({ r, yer }) => ({ id: r.id, yer: yer.id })) }, `${oneriler.length} öneri gitti.`)}>{oneriler.length} öneriyi gönder</Dugme>
            : <Dugme onClick={() => ac({ tur: 'yer' })}>Yer aç</Dugme>}
          {vazgec()}
        </Cerceve>
      );
    }
    const r = randevular.find((x) => x.id === acik.id);
    if (!r) return null;
    if (acik.tur === 'not') {
      const sonraki = sirala(randevular.filter((x) => x.ogrenciId === r.ogrenciId && x.id !== r.id && x.durum === 'var' && x.tarih > r.tarih && x.tur !== 'veli'))[0];
      return (
        <NotPenceresi
          {...ortak}
          key={r.id}
          ust={sakla(r)}
          ad={r.ogrenci}
          notlar={r.not ? [r.not.karar, r.not.odev, r.not.sonraki] : ['', '', sonraki ? `${uzunTarih(sonraki.tarih)} ${sonraki.saat}` : '']}
          taslak={taslak[r.id]}
          taslakYaz={(m) => { taslakYaz(r.id, m); is.setUyari(''); }}
          hata={is.uyari && `${is.gitmedi} Yazdığın duruyor.`}
          kaydet={([karar, odev, son]) => void is.islet({ tur: 'not', id: r.id, not: { karar, odev, sonraki: son } }, `Not kaydedildi. ${r.ogrenci} görebilir.`, { sonra: () => taslakYaz(r.id) })}
        />
      );
    }
    if (acik.tur === 'ara') return <AraPenceresi key={r.id} r={r} ust={sakla(r)} mesgul={d.mesgul} uyari={is.uyari} bildir={bildir} {...ortak} gorustum={() => void is.islet({ tur: 'gorustum', id: r.id }, 'Görüştünüz. Bitince notu yaz.')} />;
    if (acik.tur === 'yeniden')
      return (
        <Cerceve {...ortak} ust={sakla(r)} baslik="Hangi bağlantı açılsın?">
          <Dugme onClick={() => { gorusmeyiAc(r, false, bildir); kapat(); }}>Görüşmeyi yeniden aç</Dugme>
          <Dugme bos onClick={() => { gorusmeyiAc(r, true, bildir); kapat(); }}>Yedek bağlantıyı aç</Dugme>
          <Dugme bos onClick={() => ac({ tur: 'ara', id: r.id })}>Telefonla ara</Dugme>
          <Dugme bos onClick={() => ac({ tur: 'islem', id: r.id })}>Diğer işlemler</Dugme>
          {vazgec('Kapat')}
        </Cerceve>
      );
    if (acik.tur === 'saat') return <SaatDegistir r={r} ust={sakla(r)} defter={d} is={is} yerAc={() => ac({ tur: 'yer' })} {...ortak} />;
    const basladi = baslangic(r) <= simdi;
    return (
      <Cerceve {...ortak} ust={sakla(r)} baslik="Ne yapmak istiyorsun?">
        {!r.not && <p>{r.tur === 'veli' ? 'Saat değişirse velisi yeni saati görür.' : `Saat değişirse ${r.ogrenci} ve velisi yeni saati görür.`}</p>}
        <Uyari>{is.uyari}</Uyari>
        <Dugme onClick={() => ac({ tur: 'ara', id: r.id })}>Telefonla ara</Dugme>
        {!r.not && (onunde(ayar, r, simdi) || !basladi) && (
          <>
            <Dugme bos onClick={() => ac({ tur: 'saat', id: r.id })}>Saati değiştir</Dugme>
            <Dugme bos kapali={d.mesgul} onClick={() => void is.islet({ tur: 'iptal', id: r.id }, `İptal ettin. ${yonelme(r.ogrenci)} 1 dakika sonra bildirilir.`)}>İptal et, yeni saat seçsin</Dugme>
          </>
        )}
        {!r.not && basladi && (
          <>
            <Dugme bos kapali={d.mesgul} onClick={() => void is.islet({ tur: 'gorusemedik', id: r.id }, 'Görüşemedik yazıldı. 1 dakika içinde geri alabilirsin.')}>Görüşemedik</Dugme>
            <p>Görüşemedik demeden önce telefonla ara.</p>
          </>
        )}
        {vazgec('Kapat')}
      </Cerceve>
    );
  };

  return (
    <KocDuzeni bolum="Bugün" pencere={pencere()} bosYan="Bir düğmeye bas, işin burada açılsın. Liste yerinde kalır." bildirim={bildirim}>
      <header>
        <Bag className="kucuk duz" onClick={() => yerineGit('')}><span aria-hidden="true">‹ </span>Bugün</Bag>
        <h1>Randevular</h1>
        <p>{uzunTarih(bugunTarihi(new Date(simdi)))}</p>
      </header>
      {d.cevrimdisi && v && <p className="uyari">İnternet yok. Liste en son açıldığı gibi. Şu an değişiklik yapamazsın.</p>}
      {icerik()}
    </KocDuzeni>
  );
}

interface PencereOrtak {
  defter: ReturnType<typeof useRandevu>;
  is: ReturnType<typeof useRandevuIsi>;
  kapat: () => void;
  bildirim: ReactNode;
}
const Vazgec = ({ kapat, ad = 'Vazgeç' }: { kapat: () => void; ad?: string }) => <Bag className="duz" onClick={kapat}>{ad}</Bag>;

const GUN_KISA = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];
const SAATLER = Array.from({ length: 25 }, (_, i) => saatten(9 * 60 + i * 30));
const KIME: [RandevuYeri['kime'], string][] = [['koc', 'Ben koyacağım'], ['ogrenci', 'Öğrenciler'], ['veli', 'Veliler']];

function YerAcPenceresi({ defter: d, is, gun: ilk, setGun, kapat, bildirim }: PencereOrtak & { gun: string; setGun: (g: string) => void }) {
  const v = d.veri!;
  const { ayar } = v;
  const gunler = v.gunler ?? [];
  const [gun, gunSec] = useState(gunler.includes(ilk) ? ilk : gunler[Math.min(2, gunler.length - 1)]);
  const [bas, setBas] = useState('18.00');
  const [bit, setBit] = useState('19.30');
  const [kime, setKime] = useState<RandevuYeri['kime']>('veli');
  const kullanilan = [...v.randevular.filter(surer), ...v.yerler, ...(v.dolu ?? [])].filter((x) => x.tarih === gun).map((x) => x.saat);
  const { yeni, atlanan } = yerleriBol(ayar, bas, bit, kullanilan);
  const secim = (ad: string, deger: string, liste: [string, string][], sec: (x: string) => void) => (
    <label className="yazi">{ad}<select value={deger} onChange={(e) => { sec(e.target.value); is.setUyari(''); }}>{liste.map(([k, m]) => <option key={k} value={k}>{m}</option>)}</select></label>
  );
  const saatler = (l: string[]) => l.map((s): [string, string] => [s, s]);
  return (
    <Cerceve ust="Randevular" baslik="Yer aç" kapat={kapat} bildirim={bildirim} gonder={() => (yeni.length
      ? void is.islet({ tur: 'yerAc', tarih: gun, saatler: yeni, kime }, `${yeni.length} yer açıldı.`, { sonra: () => setGun(gun) })
      : is.setUyari('Daha geniş bir aralık seç.'))}>
      {secim('Gün', gun, gunler.map((g) => [g, uzunTarih(g)]), gunSec)}
      <div className="yan-yana">
        {secim('Başlangıç', bas, saatler(SAATLER.filter((s) => dakika(s) < dakika(ayar.enGec))), setBas)}
        {secim('Bitiş', bit, saatler(SAATLER.filter((s) => dakika(s) <= dakika(ayar.enGec)).slice(1)), setBit)}
      </div>
      {secim('Kimin için', kime, KIME, (x) => setKime(x as RandevuYeri['kime']))}
      <p role="status">{yeni.length ? `${yeni.length} yer açılır: ${yeni.join(', ')}.` : 'Bu aralıkta boş yer çıkmıyor.'}{atlanan.length > 0 && ` Zaten kullanılan: ${atlanan.join(', ')}.`}</p>
      <Uyari>{is.uyari}</Uyari>
      <Dugme type="submit" kapali={d.mesgul}>Yerleri aç</Dugme>
      <Vazgec kapat={kapat} />
    </Cerceve>
  );
}

const sabitYazisi = (s: Pick<SabitGorusme, 'gun' | 'siklik'>) => (s.siklik === 2 ? `İki haftada bir ${gunAdi(s.gun!)}` : `Her ${gunAdi(s.gun!)}`);

function SabitPenceresi({ defter: d, is, kim, kapat, bildirim }: PencereOrtak & { kim?: string }) {
  const v = d.veri!;
  const ogrenciler = v.sabitler ?? [];
  const [id, setId] = useState(kim ?? '');
  const o = ogrenciler.find((x) => x.id === id);
  const eski = ogrenciler.find((x) => x.id === kim);
  const [gun, setGun] = useState(eski?.gun ?? 0);
  const [saat, setSaat] = useState(eski?.saat ?? '17.00');
  const [siklik, setSiklik] = useState<1 | 2>(eski?.siklik ?? 1);
  const [kaldir, setKaldir] = useState(false);
  // Beş dakikalık adımlar; eskiden kurulmuş farklı bir saat de listede kalır.
  const saatler = [...new Set([...Array.from({ length: 12 * 12 }, (_, i) => saatten(9 * 60 + i * 5)).filter((s) => dakika(s) + v.ayar.sure <= dakika(v.ayar.enGec)), saat])].sort();
  const secim = <T extends string | number>(ad: string, deger: T, liste: [T, string][], sec: (x: string) => void) => (
    <label className="yazi">{ad}<select value={deger} onChange={(e) => { sec(e.target.value); is.setUyari(''); }}>{liste.map(([k, m]) => <option key={k} value={k}>{m}</option>)}</select></label>
  );
  if (kaldir)
    return (
      <Cerceve ust="Sabit görüşme" baslik={`${o!.ad} ile sabit görüşme kalksın mı?`} kapat={kapat} bildirim={bildirim}>
        <p>Önündeki sabit görüşmeler silinir. Geçmiş görüşmeler ve notlar durur.</p>
        <Uyari>{is.uyari}</Uyari>
        <Dugme kapali={d.mesgul} onClick={() => void is.islet({ tur: 'sabitKaldir', ogrenciId: id }, 'Sabit görüşme kalktı.')}>Kaldır</Dugme>
        <Vazgec kapat={kapat} />
      </Cerceve>
    );
  return (
    <Cerceve ust="Randevular" baslik={eski ? `${eski.ad} ile sabit görüşme` : 'Sabit görüşme kur'} kapat={kapat} bildirim={bildirim} gonder={() => (o
      ? void is.islet({ tur: 'sabit', ogrenciId: id, gun, saat, siklik }, `${o.ad}: ${sabitYazisi({ gun, siklik }).toLocaleLowerCase('tr')}, ${saat}.`, { kapildi: 'Bu gün ve saatte başka sabit görüşmen var.' })
      : is.setUyari('Önce bir öğrenci seç.'))}>
      {!eski && secim('Öğrenci', id, [['', 'Seç'], ...ogrenciler.filter((x) => !x.saat).sort((a, b) => a.ad.localeCompare(b.ad, 'tr')).map((x): [string, string] => [x.id, `${x.ad} · ${x.sinif}`])], setId)}
      <div className="yan-yana">
        {secim('Gün', gun, GUNLER.map((g, i): [number, string] => [i, g]), (x) => setGun(Number(x)))}
        {secim('Saat', saat, saatler.map((s): [string, string] => [s, s]), setSaat)}
      </div>
      {secim('Ne sıklıkla', siklik, [[1, 'Her hafta'], [2, 'İki haftada bir']], (x) => setSiklik(Number(x) as 1 | 2))}
      <p>Randevular iki hafta öncesinden yazılır. O saat doluysa o hafta atlanır.{eski && ` Değişirse önündeki sabit görüşmeler yeni saate geçer, ${eski.ad} yeni saati ekranında görür.`}</p>
      <Uyari>{is.uyari}</Uyari>
      <Dugme type="submit" kapali={d.mesgul}>{eski ? 'Değiştir' : 'Kur'}</Dugme>
      {eski && <Bag className="duz" onClick={() => setKaldir(true)}>Sabit görüşmeyi kaldır</Bag>}
      <Vazgec kapat={kapat} />
    </Cerceve>
  );
}

function OdaPenceresi({ defter: d, is, kapat, bildirim }: PencereOrtak) {
  const [ana, setAna] = useState(d.veri!.oda?.baglanti ?? '');
  const [yedek, setYedek] = useState(d.veri!.oda?.yedek ?? '');
  const gonder = () => {
    const baglanti = odaAdresi(ana);
    const y = yedek.trim() && odaAdresi(yedek);
    if (!baglanti) return is.setUyari('Meet ya da Zoom adresini olduğu gibi yapıştır.');
    if (y === null) return is.setUyari('Yedek adres de Meet ya da Zoom olmalı. Yoksa boş bırak.');
    if (y === baglanti) return is.setUyari('Yedek, ilk adresten farklı olmalı.');
    void is.islet({ tur: 'oda', baglanti, yedek: y || undefined }, 'Kaydedildi. Bundan sonraki görüşmeler bu adreste.');
  };
  return (
    <Cerceve ust="Randevular" baslik="Görüşme adresin" kapat={kapat} bildirim={bildirim} gonder={gonder}>
      <p>Bütün görüşmelerin aynı adreste olur. Bekleme odasını aç ki sıradaki öğrenci içeri girmesin.</p>
      <label className="yazi">Meet ya da Zoom adresi<input inputMode="url" autoComplete="off" maxLength={500} placeholder="https://meet.google.com/…" value={ana} onChange={(e) => { setAna(e.target.value); is.setUyari(''); }} /></label>
      <label className="yazi">Yedek adres (isteğe bağlı)<input inputMode="url" autoComplete="off" maxLength={500} value={yedek} onChange={(e) => { setYedek(e.target.value); is.setUyari(''); }} /></label>
      <Uyari>{is.uyari}</Uyari>
      <Dugme type="submit" kapali={d.mesgul}>Kaydet</Dugme>
      <Vazgec kapat={kapat} />
    </Cerceve>
  );
}

function KoyPenceresi({ defter: d, is, yer, kapat, bildirim }: PencereOrtak & { yer: RandevuYeri }) {
  const adaylar = d.veri!.adaylar ?? [];
  const [secim, setSecim] = useState('');
  const [baska, setBaska] = useState('');
  const aday = adaylar.find((a) => a.id === (secim === 'baska' ? baska : secim));
  const sec = (id: string) => { setSecim(id); is.setUyari(''); };
  return (
    <Cerceve
      ust={`${uzunTarih(yer.tarih)} ${yer.saat}`}
      baslik="Kimi davet ediyorsun?"
      kapat={kapat}
      bildirim={bildirim}
      gonder={() => (aday
        ? void is.islet({ tur: 'davet', id: yeniKimlik(), yer: yer.id, ogrenciId: aday.id, konu: aday.konu }, `Davet gitti: ${aday.ad}.`)
        : is.setUyari('Önce bir öğrenci seç.'))}
    >
      <div role="radiogroup" aria-labelledby="pencere-baslik">
        {adaylar.filter((a) => a.neden).map((a) => <label className="secim" key={a.id}><input type="radio" name="kim" checked={secim === a.id} onChange={() => sec(a.id)} /><span><strong>{a.ad} · {a.sinif}</strong><small>{a.neden}</small></span></label>)}
        <label className="secim"><input type="radio" name="kim" checked={secim === 'baska'} onChange={() => sec('baska')} /><span><strong>Başka öğrenci</strong></span></label>
      </div>
      {secim === 'baska' && (
        <label className="yazi">Öğrenci<select value={baska} onChange={(e) => { setBaska(e.target.value); is.setUyari(''); }}><option value="">Seç</option>{adaylar.filter((a) => !a.neden).map((a) => <option key={a.id} value={a.id}>{a.ad} · {a.sinif}</option>)}</select></label>
      )}
      <p>{aday?.konu ? `Davette konu da yazar: ${aday.konu}. ` : ''}Yer {d.veri!.ayar.davetSaat} saat tutulur.</p>
      <Uyari>{is.uyari}</Uyari>
      <Dugme type="submit" kapali={d.mesgul}>Davet gönder</Dugme>
      <Vazgec kapat={kapat} />
    </Cerceve>
  );
}

function SaatDegistir({ defter: d, is, r, ust, yerAc, kapat, bildirim }: PencereOrtak & { r: Randevu; ust: string; yerAc: () => void }) {
  const [secim, setSecim] = useState('');
  const yerler = d.veri!.yerler.filter((y) => y.kime === 'koc').slice(0, 5);
  if (!yerler.length)
    return <Cerceve ust={ust} baslik="Boş yerin yok." kapat={kapat} bildirim={bildirim}><Dugme onClick={yerAc}>Yer aç</Dugme><Vazgec kapat={kapat} /></Cerceve>;
  return (
    <Cerceve ust={ust} baslik="Hangi saate alalım?" kapat={kapat} bildirim={bildirim} gonder={() => (secim
      ? void is.islet({ tur: 'degistir', id: r.id, yer: secim }, 'Saat değişti. Bildirim 1 dakika sonra gider.')
      : is.setUyari('Önce bir saat seç.'))}>
      <SaatSecenekleri yerler={yerler} alt={TUR_ADI.koc + ' yer'} secim={secim} sec={(x) => { setSecim(x); is.setUyari(''); }} />
      <Uyari>{is.uyari}</Uyari>
      <Dugme type="submit" kapali={d.mesgul}>Saati değiştir</Dugme>
      <Vazgec kapat={kapat} />
    </Cerceve>
  );
}

function AraPenceresi({ r, ust, uyari, mesgul, gorustum, kapat, bildir, bildirim }: { r: Randevu; ust: string; uyari: string; mesgul: boolean; gorustum: () => void; kapat: () => void; bildir: (m: string) => void; bildirim: ReactNode }) {
  const [arandi, setArandi] = useState(false);
  if (!arandi)
    return (
      <Cerceve ust={ust} baslik="Telefonla ara" kapat={kapat} bildirim={bildirim}>
        {r.yardim === 'rahat' && <p className="dikkat">Şu an rahat konuşamıyor. Ailesine söyleme.</p>}
        <Dugme
          onClick={() => {
            if (DENEME) bildir('Deneme sürümünde arama başlamaz.');
            else location.href = 'tel:' + r.telefon?.replace(/\s/g, '');
            setArandi(true);
          }}
        >
          Ara
        </Dugme>
        <Vazgec kapat={kapat} ad="Kapat" />
      </Cerceve>
    );
  return (
    <Cerceve ust={ust} baslik="Görüşebildin mi?" kapat={kapat} bildirim={bildirim}>
      <Uyari>{uyari}</Uyari>
      <Dugme kapali={mesgul} onClick={gorustum}>Görüştüm</Dugme>
      <Dugme bos onClick={() => { kapat(); bildir('Satır burada kalıyor. Yeniden arayabilirsin.'); }}>Ulaşamadım</Dugme>
      <Vazgec kapat={kapat} ad="Kapat" />
    </Cerceve>
  );
}
