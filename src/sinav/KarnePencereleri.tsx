import { useEffect, useState, type ReactNode } from 'react';
import { Cerceve, Uyari } from '../koc/Cerceve';
import { yonelme } from '../ortak/metin';
import { dersNeti, netYaz, toplamNet } from '../ortak/net';
import { Bag, Dugme } from '../ortak/parcalar';
import { kisaTarih } from '../ortak/tarih';
import type { DenemeNotu, KarneSayfasi, KocKarneIsi, KocKarneVerisi, OkunanSayilar, Sinav } from '../servis';
import { dersSorunu, kesit, kayitliMi, konusuzKazanimlar, okunanSayi, sayfaDersleri, sayfaDurumu, sorunluDersler, toplamTutuyor } from './karne';
import { bekleyenler, kisiAdi, veliSaati } from './Karneler';
import { dersi, sayilari } from './mantik';
import type { KarneIsleri } from './useKarneler';

export type KarneAcik = { tur: 'sayfa' | 'kazanim' | 'itiraz'; id?: string; anahtar?: string } | { tur: 'geri' | 'bitir' };
interface P {
  k: KarneIsleri;
  v: KocKarneVerisi;
  acik: KarneAcik;
  ac: (a: KarneAcik | null) => void;
  bildir: (m: string) => void;
  bildirim: ReactNode;
}

export function KarnePenceresi(p: P) {
  const { v, acik, ac } = p;
  const d = v.dosya;
  const s = acik.tur === 'sayfa' ? d?.sayfalar.find((x) => x.id === acik.id) : undefined;
  const n = acik.tur === 'itiraz' ? v.notlar.find((x) => x.id === acik.id) : undefined;
  const yok = (acik.tur === 'sayfa' && !s) || (acik.tur === 'itiraz' && !n?.itiraz);
  useEffect(() => {
    if (yok) ac(null);
  }, [yok, ac]);
  const cerceve = { ust: 'Karneler', kapat: () => ac(null), bildirim: p.bildirim };
  const kapali = p.k.mesgul || p.k.cevrimdisi;

  if (s && d) return <Sayfa key={s.id + sayfaDurumu(v, s)} {...p} s={s} />;
  if (n?.itiraz) return <Itiraz key={n.id} {...p} n={n} sinav={n.itiraz.sinav} />;
  if (acik.tur === 'kazanim') {
    const x = konusuzKazanimlar(v).find((y) => y.anahtar === acik.anahtar);
    if (!x) return null;
    const sec = (konu: string | null) => p.k.yaz({ tur: 'kazanim', anahtar: x.anahtar, konu }, () => {
      ac(null);
      p.bildir(konu ? `${x.kac} karnede bağlandı. Bir daha sormayacağız.` : 'Konuya bağlanmadı.');
    });
    return (
      <Cerceve {...cerceve} baslik="Bu kazanım hangi konudan?">
        <p className="kesit"><strong>{x.cumle}</strong></p>
        <p>{x.ders} · {x.kac} karnede var. Bir kez seçersin, sonraki denemelerde sormayız.</p>
        {dersi(v, x.ders).konular.map((konu) => <Dugme className="secenek" aria-pressed={v.baglar[x.anahtar] === konu} kapali={kapali} key={konu} onClick={() => sec(konu)}>{konu}</Dugme>)}
        <Dugme bos kapali={kapali} onClick={() => sec(null)}>Konuya bağlanmasın</Dugme>
        <Bag onClick={() => ac(null)}>Vazgeç</Bag>
      </Cerceve>
    );
  }
  if (acik.tur === 'geri' && d) {
    const son = d.kayitlar.at(-1);
    if (!son) return null;
    return (
      <Cerceve {...cerceve} baslik="Kaydı geri alalım mı?">
        <p>{d.kayitlar.length > 1 && 'Son kaydettiğin '}{son.sayfalar.length} karne öğrencilerden de kalkacak. Veliler görmeyecek.</p>
        <Dugme kapali={kapali} onClick={() => p.k.yaz({ tur: 'sonKaydiGeri' }, () => { ac(null); p.bildir('Geri alındı. Karneler burada duruyor.'); })}>Geri al</Dugme>
        <Dugme bos onClick={() => ac(null)}>Vazgeç</Dugme>
      </Cerceve>
    );
  }
  if (acik.tur === 'bitir' && d) {
    const kalan = d.sayfalar.filter((x) => !kayitliMi(d, x.id)).length;
    return (
      <Cerceve {...cerceve} baslik="Başka dosya yükleyelim mi?">
        <p>{kalan ? `${kalan} karne kaydedilmedi. Onlar silinir, yeniden yüklemen gerekir.` : 'Bu dosyadaki karnelerin hepsi kaydedildi.'}{d.kayitlar.length > 0 && ' Kaydettiklerin öğrencilerde kalır, buradan geri alınamaz.'}</p>
        <Dugme kapali={kapali} onClick={() => p.k.yaz({ tur: 'kapat' }, () => ac(null))}>Başka dosya yükle</Dugme>
        <Dugme bos onClick={() => ac(null)}>Vazgeç</Dugme>
      </Cerceve>
    );
  }
  return null;
}

/** Dosyadaki tek karne: karar bekliyorsa sorusu, hazırsa özeti. */
function Sayfa({ k, v, s, ac, bildir, bildirim }: P & { s: KarneSayfasi }) {
  const d = v.dosya!;
  const durum = sayfaDurumu(v, s);
  const sira = bekleyenler(v, d).filter((x) => !x.ayrildi);
  const yer = sira.findIndex((x) => x.id === s.id);
  const kapali = k.mesgul || k.cevrimdisi;
  const kapat = () => ac(null);
  const cerceve = { ust: yer >= 0 ? `${yer + 1} / ${sira.length}` : 'Karneler', kapat, bildirim };
  /** Çözülünce sıradaki bekleyen açılır. */
  const coz = (is: KocKarneIsi) => k.yaz(is, (yeni) => {
    const kalan = bekleyenler(yeni, yeni.dosya!).filter((x) => !x.ayrildi && !x.istendi);
    const once = d.sayfalar.findIndex((x) => x.id === s.id);
    const sonraki = kalan.find((x) => d.sayfalar.findIndex((y) => y.id === x.id) >= once) ?? kalan[0];
    if (sonraki) return ac({ tur: 'sayfa', id: sonraki.id });
    kapat();
    bildir('Karar bekleyen karne kalmadı.');
  });
  const beklet = () => {
    const sonraki = sira.slice(yer + 1).find((x) => !x.istendi);
    ac(sonraki ? { tur: 'sayfa', id: sonraki.id } : null);
  };
  const Beklet = <Dugme bos onClick={beklet}>Şimdilik beklet</Dugme>;
  const net = s.okunan.toplam === undefined ? '' : ` · ${netYaz(s.okunan.toplam)} net`;

  if (durum === 'ayrildi')
    return (
      <Cerceve {...cerceve} baslik={kisiAdi(v, s)}>
        <p>Bu karneyi ayırdın. Öğrenci ve velisi görmüyor.</p>
        <Dugme kapali={kapali} onClick={() => k.yaz({ tur: 'geriKoy', sayfa: s.id }, () => { kapat(); bildir('Geri kondu. Kaydedince öğrenci görür.'); })}>Listeye geri koy</Dugme>
        <Dugme bos onClick={kapat}>Ayrı kalsın</Dugme>
      </Cerceve>
    );

  if (durum === 'kisi') {
    const adaylar = s.adaylar.length ? v.ogrenciler.filter((o) => s.adaylar.includes(o.id)) : v.ogrenciler;
    const dolu = (id: string) => d.sayfalar.some((x) => x.id !== s.id && x.kisi === id && !x.ayrildi);
    return (
      <Cerceve {...cerceve} baslik="Bu karne hangisinin?">
        {s.neden && <p>{s.neden}</p>}
        <p className="kesit"><small>Karnede yazan</small><strong>{s.yazan} · {s.okunan.ad}{net}</strong></p>
        {adaylar.map((o) => (
          <Dugme className="secenek" key={o.id} kapali={kapali || dolu(o.id)} onClick={() => (dolu(o.id) ? bildir(`${o.ad} için dosyada başka bir karne var.`) : coz({ tur: 'kisi', sayfa: s.id, kisi: o.id }))}>{o.ad}, {o.sinif}</Dugme>
        ))}
        {Beklet}
        {!s.adaylar.length && <Bag disabled={kapali} onClick={() => coz({ tur: 'ayir', sayfa: s.id })}>Öğrencim değil, ayır</Bag>}
      </Cerceve>
    );
  }

  if (durum === 'iki')
    return (
      <Cerceve {...cerceve} baslik={`${kisiAdi(v, s)}: bu denemenin başka bir karnesi var.`}>
        <p>Kayıtlı karnedeki sayılar farklı. Aşağıdaki, şimdi yüklediğin.</p>
        <Tablo v={v} dersler={sayfaDersleri(v, s)!} />
        <Dugme kapali={kapali} onClick={() => coz({ tur: 'yerine', sayfa: s.id })}>Bu karne geçsin</Dugme>
        <Dugme bos kapali={kapali} onClick={() => coz({ tur: 'ayir', sayfa: s.id })}>Kayıtlı olan kalsın</Dugme>
        <Bag onClick={beklet}>Şimdilik beklet</Bag>
      </Cerceve>
    );

  if (durum === 'hazir') {
    const kayitli = d.kayitlar.find((x) => x.sayfalar.includes(s.id));
    const dersler = sayfaDersleri(v, s)!;
    return (
      <Cerceve {...cerceve} baslik={kisiAdi(v, s)}>
        <p>{netYaz(toplamNet(v, dersler))} net. {kayitli ? `Öğrencisi görüyor, velisi ${veliSaati(v, kayitli.an)} görecek.` : 'Henüz kaydedilmedi.'}</p>
        <Tablo v={v} dersler={dersler} />
        <Dugme bos kapali={kapali} onClick={() => k.yaz({ tur: 'ayir', sayfa: s.id }, () => { if (!s.cozuldu) kapat(); bildir(kayitli ? 'Karne öğrenciden kaldırıldı.' : s.cozuldu ? 'Kararın kalktı.' : 'Karne ayrıldı, kaydedilmeyecek.'); })}>
          {kayitli ? 'Bu karneyi geri al' : s.cozuldu ? 'Kararımı değiştir' : 'Bu karneyi ayır'}
        </Dugme>
        <Bag onClick={kapat}>Kapat</Bag>
      </Cerceve>
    );
  }

  const elle = durum === 'elle';
  const sorunlu = elle ? v.dersler.map((x) => x.ad) : sorunluDersler(v, s);
  return (
    <SayiPenceresi
      v={v}
      cerceve={{ ...cerceve, baslik: elle ? `${kisiAdi(v, s)}: sayfa okunamadı.` : sorunlu.length ? `${kisiAdi(v, s)}: ${sorunlu.join(', ')} neti tutmuyor.` : `${kisiAdi(v, s)}: toplam net tutmuyor.` }}
      metin={!elle ? 'Yanlış okunan sayıyı düzelt.' : s.istendi ? 'Öğrenciden istedin. Yükleyince buradan kalkar. İstersen sayıları sen yaz.' : 'Karnedeki sayıları yaz ya da öğrenciden yüklemesini iste.'}
      adlar={sorunlu.length ? sorunlu : v.dersler.map((x) => x.ad)}
      karne={s.okunan.dersler}
      toplam={(l) => toplamTutuyor(v, s.okunan, l)}
      ilk={Object.fromEntries(v.dersler.flatMap((x) => { const n = okunanSayi(s.okunan.dersler[x.ad]); return n ? [[x.ad, n]] : []; }))}
      kapali={kapali}
      tamam={(dersler, boyle) => coz({ tur: 'sayi', sayfa: s.id, dersler, boyle })}
    >
      {elle && !s.istendi && <Dugme bos kapali={kapali} onClick={() => k.yaz({ tur: 'iste', sayfa: s.id }, () => { beklet(); bildir(`${yonelme(kisiAdi(v, s).split(' ')[0])} haber verdik. Karnesini kendi yükleyebilir.`); })}>Öğrenciden iste</Dugme>}
      {Beklet}
    </SayiPenceresi>
  );
}

const Tablo = ({ v, dersler }: { v: KocKarneVerisi; dersler: Sinav['dersler'] }) => (
  <table className="yanitlar">
    <thead><tr>{['Ders', 'Yanlış', 'Boş', 'Net'].map((h) => <th scope="col" key={h}>{h}</th>)}</tr></thead>
    <tbody>{Object.entries(dersler).map(([ad, n]) => <tr key={ad}><th scope="row">{ad}</th><td>{n[0]}</td><td>{n[1]}</td><td>{netYaz(dersNeti(v, ad, n))}</td></tr>)}</tbody>
  </table>
);

/** Yalnız sorulan derslerin yanlış ve boşu yazılır, geri kalanı karnedeki gibi kalır. */
function SayiPenceresi({ v, cerceve, metin, adlar, karne, toplam, ilk, kapali, tamam, children }: {
  v: KocKarneVerisi;
  cerceve: { ust: string; baslik: string; kapat: () => void; bildirim: ReactNode };
  metin: string;
  adlar: string[];
  /** Karnede okunan satırlar. Okunamadıysa boştur, karşılaştırma yapılmaz. */
  karne: Record<string, OkunanSayilar>;
  toplam: (l: Sinav['dersler']) => boolean;
  ilk: Sinav['dersler'];
  kapali: boolean;
  tamam: (l: Sinav['dersler'], boyle?: boolean) => void;
  children: ReactNode;
}) {
  const [g, setG] = useState<Record<string, [string, string]>>(() => Object.fromEntries(adlar.map((ad) => [ad, (ilk[ad] ?? ['', '']).map(String) as [string, string]])));
  const [uyar, setUyar] = useState('');
  const yaz = (ad: string, i: 0 | 1, deger: string) => {
    const y: [string, string] = [...g[ad]];
    y[i] = deger.replace(/\D/g, '').slice(0, 2);
    setUyar('');
    setG({ ...g, [ad]: y });
  };
  const dolu = adlar.every((ad) => g[ad].every(Boolean));
  const fazla = adlar.find((ad) => { const n = sayilari(g[ad]); return n && n[0] + n[1] > dersi(v, ad).soru; });
  const l: Sinav['dersler'] = { ...ilk, ...(dolu && Object.fromEntries(adlar.map((ad) => [ad, sayilari(g[ad])!]))) };
  const satir = (ad: string) => { const n = l[ad]; return { dogru: dersi(v, ad).soru - n[0] - n[1], net: dersNeti(v, ad, n) }; };
  const farkli = dolu && !fazla ? adlar.find((ad) => dersSorunu(v, ad, karne[ad], l[ad]) === 'tutmuyor') : undefined;
  const tutuyor = dolu && !fazla && !farkli && toplam(l);
  const durum = fazla ? `${fazla}: yanlış ve boş toplamı ${dersi(v, fazla).soru} soruyu geçemez.`
    : !dolu ? ''
    : farkli ? `${farkli}: bu sayılarla ${satir(farkli).dogru} doğru, ${netYaz(satir(farkli).net)} net. Karnede: ${kesit(karne[farkli])}.`
    : tutuyor ? '' : 'Toplam net karnedekinden farklı.';
  const bitir = () => {
    if (fazla) return;
    if (!dolu) return setUyar('Bütün kutuları doldur. Yoksa 0 yaz.');
    tamam(l, tutuyor ? undefined : true);
  };
  return (
    <Cerceve {...cerceve} gonder={() => !kapali && (tutuyor || !dolu) && bitir()}>
      <p>{metin}</p>
      {adlar.filter((ad) => karne[ad]).map((ad) => <p className="kesit" key={ad}><small>Karnedeki satır, {ad}</small><strong>{kesit(karne[ad])}</strong></p>)}
      <div className="ders-girisi">
        <div aria-hidden="true" className="ders-satiri baslik"><span /><span>Yanlış</span><span>Boş</span></div>
        {adlar.map((ad) => (
          <div className="ders-satiri" key={ad}>
            <span><strong>{ad}</strong> <span className="soluk">{dersi(v, ad).soru} soru</span></span>
            {([0, 1] as const).map((i) => <input key={i} type="text" inputMode="numeric" autoComplete="off" maxLength={2} aria-label={`${ad} ${i ? 'boş' : 'yanlış'}`} aria-invalid={fazla === ad || (!!uyar && !g[ad][i]) || undefined} value={g[ad][i]} onFocus={(e) => e.target.select()} onChange={(e) => yaz(ad, i, e.target.value)} />)}
          </div>
        ))}
      </div>
      {tutuyor && Object.keys(karne).length > 0 && <p role="status" className="tamam">Karneyle aynı.</p>}
      <Uyari>{uyar || durum}</Uyari>
      {!fazla && <Dugme bos={dolu && !tutuyor} kapali={kapali} onClick={bitir}>{dolu && !tutuyor ? 'Karnede böyle yazıyor' : 'Tamam'}</Dugme>}
      {children}
    </Cerceve>
  );
}

/** Öğrencinin itirazı. Koç bakana kadar net sayılmaz, veli görmez. */
function Itiraz({ k, v: hepsi, ac, bildir, bildirim, n, sinav: x }: P & { n: DenemeNotu; sinav: Sinav }) {
  const v = { ...hepsi, ...n.itiraz?.sablon };
  const [adim, setAdim] = useState<'' | 'sayi' | 'kaldir'>('');
  const kapali = k.mesgul || k.cevrimdisi;
  const kapat = () => ac(null);
  const cerceve = { ust: `${x.ad} · ${kisaTarih(x.tarih)}`, kapat, bildirim };
  const karar = (karar: 'dogru' | 'duzelt' | 'kaldir', mesaj: string, dersler?: Sinav['dersler']) => k.yaz({ tur: 'itiraz', ogrenci: n.ogrenci, sinav: x.id, karar, dersler }, () => { kapat(); bildir(mesaj); });
  if (adim === 'sayi')
    return (
      <SayiPenceresi v={v} cerceve={{ ...cerceve, baslik: `${n.ad}: doğru sayıları yaz.` }} metin="Karneye bakıp yalnız yanlış olanı değiştir." adlar={x.itiraz?.ders ? [x.itiraz.ders] : Object.keys(x.dersler)} karne={{}} toplam={() => true} ilk={x.dersler} kapali={kapali} tamam={(l) => karar('duzelt', 'Düzeltildi. Öğrenci yeni sayıyı görüyor.', l)}>
        <Dugme bos onClick={() => setAdim('')}>Geri</Dugme>
      </SayiPenceresi>
    );
  if (adim === 'kaldir')
    return (
      <Cerceve {...cerceve} baslik={`${n.ad}: bu karneyi kaldıralım mı?`}>
        <p>Öğrencinin denemelerinden çıkar, velisi görmez. Yüklediğin karneler duruyorsa ayrılanlara döner.</p>
        <Dugme kapali={kapali} onClick={() => karar('kaldir', 'Karne öğrenciden kaldırıldı.')}>Kaldır</Dugme>
        <Dugme bos onClick={() => setAdim('')}>Vazgeç</Dugme>
      </Cerceve>
    );
  return (
    <Cerceve {...cerceve} baslik={`${n.ad}: ${x.itiraz?.neden === 'benimDegil' ? '“Bu karne benim değil”' : `“Bir sayı yanlış${x.itiraz?.ders ? `: ${x.itiraz.ders}` : ''}”`}`}>
      <p>Sen bakana kadar net sayılmaz, velisi görmez.</p>
      <Tablo v={v} dersler={x.dersler} />
      <Dugme kapali={kapali} onClick={() => karar('dogru', 'Tamam. Karne yeniden geçerli.')}>Karne doğru</Dugme>
      <Dugme bos kapali={kapali} onClick={() => setAdim('sayi')}>Sayıyı düzelt</Dugme>
      <Dugme bos kapali={kapali} onClick={() => setAdim('kaldir')}>Bu karneyi kaldır</Dugme>
      <Bag onClick={kapat}>Kapat</Bag>
    </Cerceve>
  );
}
