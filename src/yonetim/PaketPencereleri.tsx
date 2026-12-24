import { useState } from 'react';
import { gunEkle } from '../ortak/tarih';
import { Bag, Dugme } from '../ortak/parcalar';
import { acikTeklifler, AYAR, donusGunu, GOREN, gunYaz, kayitli, paketAlani, paketEksigi, paketUyarisi, teklifKur, tl } from './mantik';
import { YaziGonder } from './HesapPencereleri';
import { adres, Bilgiler, Cipler, Kopyala, PanelPenceresi, Yazi, type PencereProps } from './Parcalar';
import type { BilgiIstegi, FiyatGorunurlugu, Paket, PaketAlani } from './tipler';

const BOS: PaketAlani = { ad: '', fiyat: 0, ay: 0, gorusme: 0, icerik: '', iade: '', gor: 'kapali' };
export const yayinDurumu = (k: Paket) =>
  k.yayin ? { kapali: 'Yayında, fiyatı kapalı', baglanti: 'Yayında, fiyatı bağlantısı olan görür', herkes: 'Yayında, fiyatı herkes görür' }[k.gor] : 'Taslak, ziyaretçi görmez';
const GOR_ACIKLAMA = { kapali: 'Ziyaretçi paketi görür, fiyat yerinde “Bilgi al” durur.', baglanti: 'Yalnız gönderdiğin bağlantıyı açan görür.', herkes: 'Siteye giren herkes görür. Uygulamada yine görünmez.' };

export function PaketPenceresi({ id, ...x }: PencereProps & { id: string }) {
  const { v, p } = x;
  const eski = v.paketler.find((k) => k.id === id);
  const [f, setF] = useState<PaketAlani>(() => paketAlani(eski?.taslak ?? eski ?? BOS));
  const [onizle, setOnizle] = useState(false);
  const yaz = (y: Partial<PaketAlani>) => { setF({ ...f, ...y }); p.setUyari(''); };
  const sayi = (ad: string, k: 'fiyat' | 'ay' | 'gorusme', rakam: number) => <Yazi ad={ad} rakam={rakam} deger={f[k] ? String(f[k]) : ''} yaz={(s) => yaz({ [k]: Number(s) })} />;
  const uyari = paketUyarisi(f);
  if (onizle) return <Onizleme x={x} f={f} eski={eski} don={() => { p.setUyari(''); setOnizle(false); }} />;

  const is = (tur: 'taslakSil' | 'ileriIptal' | 'paketAt') => () => p.islet({ tur, id }, x.kapat);
  const sira = v.paketler.findIndex((k) => k.id === id);
  return (
    <PanelPenceresi {...x} ust={eski && yayinDurumu(eski) + (eski.taslak ? '. Yayınlanmamış değişiklik var' : '')} baslik={eski?.ad ?? 'Paket ekle'} dip="Kaydetmek yayınlamaz. Önce önizlersin.">
      {eski?.ileri && <p className="uyari">{gunYaz(eski.ileri.tarih, v.tarih)} günü {tl(eski.ileri.fiyat)} olacak.</p>}
      <Yazi ad="Paketin adı" deger={f.ad} yaz={(ad) => yaz({ ad })} />
      <div className="ucer">{sayi('Fiyat, TL', 'fiyat', 6)}{sayi('Süre, ay', 'ay', 2)}{sayi('Görüşme', 'gorusme', 3)}</div>
      <p>Vergiler dahil tutarı yaz.</p>
      <Yazi ad="Neler dahil? Her satıra bir madde" satir={4} deger={f.icerik} yaz={(icerik) => yaz({ icerik })} />
      <Yazi ad="İptal ve iade koşulu" satir={3} deger={f.iade} yaz={(iade) => yaz({ iade })} />
      <Cipler ad="Fiyatı kim görsün?" liste={Object.entries(GOREN) as [FiyatGorunurlugu, string][]} deger={f.gor} sec={(gor) => yaz({ gor })} />
      <p>{GOR_ACIKLAMA[f.gor]} Öğrenci uygulamada fiyat görmez.</p>
      {uyari && <p className="uyari">{uyari.metin}</p>}
      <Dugme onClick={() => { const eksik = paketEksigi(f); if (eksik) p.setUyari(eksik); else { p.setUyari(''); setOnizle(true); } }}>Önizle</Dugme>
      <Dugme bos kapali={p.mesgul} onClick={() => p.islet({ tur: 'paketTaslak', id, alan: f }, x.kapat)}>Taslağı kaydet</Dugme>
      {eski && (
        <div className="islem-baglari">
          {eski.yayin && eski.gor === 'baglanti' && <Kopyala bos metin={adres('fiyat/' + eski.link)} ad="Fiyat bağlantısını kopyala" tamam="Kopyalandı. Bu bağlantıyı açan fiyatı görür." bildir={x.bildir} />}
          {eski.taslak && <Bag onClick={is('taslakSil')}>Taslağı sil</Bag>}
          {eski.ileri && <Bag onClick={is('ileriIptal')}>Tarihli fiyatı iptal et</Bag>}
          {sira > 0 && <Bag onClick={() => p.islet({ tur: 'paketSira', id, yon: -1 }, x.kapat)}>Bir üste al</Bag>}
          {sira < v.paketler.length - 1 && <Bag onClick={() => p.islet({ tur: 'paketSira', id, yon: 1 }, x.kapat)}>Bir alta al</Bag>}
          <Bag className="tehlike" onClick={is('paketAt')}>Çöp kutusuna at</Bag>
        </div>
      )}
    </PanelPenceresi>
  );
}

function Onizleme({ x, f, eski, don }: { x: PencereProps; f: PaketAlani; eski?: Paket; don: () => void }) {
  const { v, p } = x;
  const g = (t: string) => gunYaz(t, v.tarih);
  const yarin = gunEkle(v.tarih, 1);
  const [zaman, setZaman] = useState<'simdi' | 'tarih'>('simdi');
  const [gun, setGun] = useState(yarin);
  const yay = eski?.yayin ? eski : undefined;
  const degisti = yay && yay.fiyat !== f.fiyat;
  const ileri = degisti && zaman === 'tarih';
  const oran = degisti ? Math.round((Math.abs(f.fiyat - yay.fiyat) / yay.fiyat) * 100) : 0;
  const soz = eski ? acikTeklifler(v, eski.id) : [];
  const baska = yay && (['ad', 'ay', 'gorusme', 'icerik', 'iade', 'gor'] as const).some((k) => yay[k] !== f[k]);
  return (
    <PanelPenceresi {...x} kapat={don} kapatAdi="Düzenlemeye dön" ust="Önizleme" baslik="Ziyaretçi bunu görecek" dip={degisti && yay.ileri && `Daha önce kurduğun ${g(yay.ileri.tarih)} fiyatının yerine geçer.`}>
      <div className="paket-kutusu">
        <strong>{f.ad}</strong>
        <span>{f.ay} ay · {f.gorusme} görüşme</span>
        <span>{f.icerik.split('\n').filter((s) => s.trim()).join(', ')}</span>
        <strong>{f.gor === 'kapali' ? 'Bilgi al' : `${tl(ileri ? yay.fiyat : f.fiyat)}, vergiler dahil`}</strong>
        <small>{f.gor === 'kapali' ? 'Fiyat yazmaz.' : `${ileri && gun ? `${g(gun)} gününden sonra ${tl(f.fiyat)}. ` : ''}${f.gor === 'baglanti' ? 'Yalnız bağlantıyı açan görür.' : 'Herkes görür.'}`}</small>
      </div>
      {degisti && (
        <>
          <Bilgiler satirlar={[['Fiyat', `${tl(yay.fiyat)} → ${tl(f.fiyat)}`], [`Kayıtlı ${kayitli(v, yay.id)} öğrenci`, 'Etkilenmez'], soz.length > 0 && [`${soz.length} yazılı söz`, `Tutulur, en son ${g(soz.map((t) => t.son).sort().at(-1)!)}`]]} />
          {oran > AYAR.farkUyari && <p className="uyari">Fiyat %{oran} değişiyor. Sayıyı bir daha kontrol et.</p>}
          <Cipler ad="Ne zaman geçerli olsun?" liste={[['simdi', 'Şimdi'], ['tarih', 'İleri bir tarihte']]} deger={zaman} sec={setZaman} />
          {ileri && <Yazi ad="Başlangıç günü" tip="date" min={yarin} deger={gun} yaz={setGun} />}
          {ileri && baska && <p>Yalnız fiyat o tarihi bekler. Diğer değişiklikler hemen yayınlanır.</p>}
        </>
      )}
      <Dugme kapali={p.mesgul} onClick={() => (ileri && !gun ? p.setUyari('En erken yarını seç.') : p.islet({ tur: 'paketYayinla', id: eski?.id ?? '', alan: f, gun: ileri ? gun : undefined }, x.kapat))}>{ileri ? 'Tarihe kur' : 'Yayınla'}</Dugme>
    </PanelPenceresi>
  );
}

export function ZiyaretciOnizleme(x: PencereProps) {
  const l = x.v.paketler.filter((k) => k.yayin);
  return (
    <PanelPenceresi {...x} baslik="Siteye giren bunu görür" kapatAdi="Kapat" dip="Taslaklar görünmez.">
      {l.map((k) => (
        <div className="paket-kutusu" key={k.id}>
          <strong>{k.ad}</strong>
          <span>{k.ay} ay · {k.gorusme} görüşme</span>
          <strong>{k.gor === 'herkes' ? `${tl(k.fiyat)}, vergiler dahil` : 'Bilgi al'}</strong>
          {k.gor !== 'herkes' && <small>{k.gor === 'baglanti' ? `Bağlantıyı açan: ${tl(k.fiyat)}` : 'Fiyat yazmaz'}</small>}
        </div>
      ))}
      {!l.length && <p>Yayında paket yok. Yalnız “Bilgi al” görünür.</p>}
      <Kopyala bos metin={adres('tanitim')} ad="Sayfanın bağlantısını kopyala" tamam="Kopyalandı." bildir={x.bildir} />
    </PanelPenceresi>
  );
}

type IstekProps = PencereProps & { i: BilgiIstegi };
const istekUstu = (i: BilgiIstegi) => `${i.kim} · ${i.sinif}`;

export function IstekPenceresi({ i, ...x }: IstekProps) {
  const { v, p } = x;
  const g = (t: string) => gunYaz(t, v.tarih);
  const son = donusGunu(v, i);
  return (
    <PanelPenceresi {...x} ust={istekUstu(i)} baslik={i.ad} kapatAdi="Kapat" dip={`${g(gunEkle(i.geldi, AYAR.istekGun))} günü kendiliğinden silinir. İletişim bilgisini yalnız yönetici görür.`}>
      <Bilgiler satirlar={[
        [i.tel ? 'Telefon' : 'E-posta', i.tel ?? i.eposta], ['Geldi', g(i.geldi)], i.durum === 'Yeni' ? ['Son dönüş günü', son === v.tarih ? 'Bugün' : g(son)] : ['Durum', i.durum],
        i.teklif && ['Yazılı fiyat', `${tl(i.teklif.fiyat)}, ${g(i.teklif.son)} gününe kadar`], ['Tanıtım mesajı', i.tanitim ? 'İstedi' : 'İstemedi, gönderme'],
      ]} />
      {i.durum !== 'Kapandı' && (
        <>
          <Dugme onClick={() => (v.paketler.some((k) => k.yayin) ? x.ac({ tur: 'teklif', id: i.id }) : p.setUyari('Önce bir paket yayınla.'))}>{i.teklif ? 'Yeni fiyat yazısı' : 'Fiyat yazısı hazırla'}</Dugme>
          <Kopyala bos metin={(i.tel ?? i.eposta)!} ad={i.tel ? 'Numarayı kopyala' : 'E-postayı kopyala'} tamam="Kopyalandı." bildir={x.bildir} />
        </>
      )}
      <div className="islem-baglari">
        {i.durum === 'Yeni' && <Bag onClick={() => p.islet({ tur: 'istekDonuldu', id: i.id }, x.kapat)}>Döndüm, işaretle</Bag>}
        {i.durum !== 'Kapandı' && <Bag onClick={() => x.ac({ tur: 'hesapEkle', istek: i.id })}>Kaydoldu, hesap aç</Bag>}
        {i.durum !== 'Kapandı' && <Bag onClick={() => p.islet({ tur: 'istekKapat', id: i.id }, x.kapat)}>Vazgeçti, isteği kapat</Bag>}
        <Bag className="tehlike" onClick={() => x.ac({ tur: 'istekSil', id: i.id })}>Bilgisini şimdi sil</Bag>
      </div>
    </PanelPenceresi>
  );
}

export function IstekSil({ i, ...x }: IstekProps) {
  return (
    <PanelPenceresi {...x} baslik={`${i.ad}: bilgisi silinsin mi?`}>
      <p>Adı ve iletişim bilgisi hemen silinir, geri gelmez.</p>
      <Dugme bos className="tehlike" kapali={x.p.mesgul} onClick={() => x.p.islet({ tur: 'istekSil', id: i.id }, x.kapat)}>Sil</Dugme>
    </PanelPenceresi>
  );
}

export function FiyatYazisi({ i, ...x }: IstekProps) {
  const { v } = x;
  const l = v.paketler.filter((k) => k.yayin);
  const [paket, setPaket] = useState((l.find((k) => k.id === i.teklif?.paket) ?? l[0]).id);
  const [selam, setSelam] = useState(`Merhaba ${i.ad},`);
  const k = l.find((y) => y.id === paket)!;
  const t = teklifKur(v, i, paket);
  return (
    <PanelPenceresi {...x} ust={`${i.ad} · ${i.sinif}`} baslik="Fiyat yazısı" dip="Paket, fiyat ve tarih kilitli. Yalnız selamlamayı değiştirebilirsin.">
      <Cipler ad="Paket" liste={l.map((y) => [y.id, y.ad] as const)} deger={paket} sec={setPaket} />
      {t.korunan && <p>Önceden yazdığın daha düşük fiyat korunuyor.</p>}
      <YaziGonder x={x} selam={selam} setSelam={setSelam} kime={i.tel ? 'Mesajla' : 'E-postayla'} metin={`${k.ad}: ${k.ay} ay, ${k.gorusme} görüşme, vergiler dahil ${tl(t.fiyat)}. Bu fiyat ${gunYaz(t.son, v.tarih)} gününe kadar geçerli. ${k.iade}`} gonderdim={() => x.p.islet({ tur: 'teklif', id: i.id, paket }, x.kapat)} />
    </PanelPenceresi>
  );
}
