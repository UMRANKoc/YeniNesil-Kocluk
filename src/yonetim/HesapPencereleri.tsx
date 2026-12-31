import { useState } from 'react';
import { Bag, Dugme } from '../ortak/parcalar';
import { bul, fiyatVar, gunYaz, kapanis, koclar, ogrencileri, programAdi, seviye, silmeGunu, tekYonetici, tl, TUR_ADI, velisi, yeniKayit, yenilemeTeklifi, yetiskinOlabilir } from './mantik';
import { adres, Bilgiler, Cipler, kisaAdres, Kopyala, PanelPenceresi, Yazi, type PencereProps } from './Parcalar';
import { gecici } from '../ortak/depo';
import { yerineGit } from '../ortak/yol';
import { DENEME } from '../servis';
import type { HesapTuru, KapatmaNedeni, YeniHesap, YonetimHesabi, YonetimSonucu, YonetimVerisi } from './tipler';

/** Koç da yönetici de aynı kişiyse bağlantı kopyalamadan şifresini burada belirler. */
const BenimHesabim = ({ link, kul }: { link: string; kul?: string }) => <Dugme onClick={() => { if (kul) gecici.yaz('davet-ad', kul); yerineGit(link); }}>Bu hesap benim, şifremi belirle</Dugme>;
/** Numarası yazıldıysa WhatsApp'ı o kişiyle açar. */
const WhatsApp = ({ tel, yazi, link }: { tel?: string; yazi: string; link: string }) => (
  <Dugme bos onClick={() => window.open(`https://wa.me/${tel ? '9' + tel : ''}?text=${encodeURIComponent(`${yazi}\n${adres(link)}`)}`, '_blank', 'noopener')}>WhatsApp’tan gönder</Dugme>
);

export type HesapProps = PencereProps & { h: YonetimHesabi };
const ogrenciUstu = (h: YonetimHesabi) => [TUR_ADI[h.tur], h.sinif].filter(Boolean).join(' · ');
const telYaz = (t?: string) => t?.replace(/^(\d{4})(\d{3})(\d\d)(\d\d)$/, '$1 $2 $3 $4');

/** Kod ve arama öncesi: numara yanlış kişinin olabilir. */
function NumaraUyarisi({ h }: { h: YonetimHesabi }) {
  return (
    <>
      {h.eskiTel && <p className="uyari">Numara son 30 günde değişti. Önce eskisini de ara: <strong>{telYaz(h.eskiTel)}</strong>. Değişikliği kendisi mi istemiş, sor.</p>}
      {h.ayniTel && <p className="uyari">Aynı numara {h.ayniTel} hesabında da kayıtlı. Kiminle konuştuğundan emin ol.</p>}
    </>
  );
}

export function HesapPenceresi(x: HesapProps) {
  const { h, v, p, ac } = x;
  const g = (t: string) => gunYaz(t, v.tarih);
  const veli = velisi(v, h.id);
  const git = (tur: 'kod' | 'giris' | 'arama' | 'baglanti' | 'koc' | 'kayitYenile' | 'oturum' | 'kapat' | 'silme' | 'kes' | 'ayir' | 'tel') => () => ac({ tur, id: h.id });
  const yap = (tur: 'kapatmaIptal' | 'yenidenAc' | 'davetIptal') => () => p.islet({ tur, id: h.id }, x.kapat);
  const ortak = { ...x, ust: ogrenciUstu(h), baslik: h.ad, kapatAdi: 'Kapat' };

  if (h.tur === 'ogrenci') {
    const k = h.kayit;
    return (
      <PanelPenceresi {...ortak} dip="Bu görüntüleme kaydedildi. Koçun özel notu ve yoklama yanıtları yöneticiye kapalı.">
        {h.kapanacak && !h.kapali && <p className="uyari">{g(h.kapanacak)} günü kapanacak. Neden: {h.neden}. Öğrenciye ve veliye haber verilir.</p>}
        {h.kapali && <p className="uyari">Kapalı.{h.neden && ` Neden: ${h.neden}.`} Verileri duruyor. {g(silmeGunu(h, v.tarih))} günü silmek için sana sorulur.</p>}
        <Bilgiler satirlar={[
          ['Koçu', `${bul(v, h.kocu)?.ad ?? 'Yok'}${h.gecici ? ', geçici' : ''}`], ['Program', programAdi(h.sinif!, v.tarih)], ['Kullanıcı adı', h.kul],
          ['Velisi', veli ? `${veli.ad}, ${telYaz(veli.tel)}` : 'Eklenmedi'],
        ]} />
        {k && (
          <>
            <Bilgiler satirlar={[
              ['Paket', k.ad], ['Kayıt fiyatı', tl(k.ucret)], ['Kayıt süresi', `${g(k.bas)} - ${g(k.bit)}`],
              h.sonraki && ['Yenilendi', `${h.sonraki.ad}, ${tl(h.sonraki.ucret)}, ${g(h.sonraki.bit)} gününe kadar`],
              h.teklif && h.teklif.son >= v.tarih && ['Veliye yazılan', `${tl(h.teklif.fiyat)}, ${g(h.teklif.son)} gününe kadar`],
            ]} />
            <p>Kayıt fiyatı ve iade koşulu kilitli. Liste değişse de bu öğrencide değişmez.</p>
          </>
        )}
        {!h.kapali && h.girisKodu === 'bekliyor' && <Dugme onClick={git('kod')}>Giriş kodunu ver</Dugme>}
        {h.kapali ? <Dugme kapali={p.mesgul} onClick={yap('yenidenAc')}>Yeniden aç</Dugme> : h.kapanacak && <Dugme kapali={p.mesgul} onClick={yap('kapatmaIptal')}>Kapatmayı iptal et</Dugme>}
        <div className="islem-baglari">
          {!h.kapali && (
            <>
              <Bag onClick={git('kayitYenile')}>{k ? 'Kaydı yenile' : 'Paket seç'}</Bag>
              <Bag onClick={git('koc')}>Koçunu değiştir</Bag>
              <Bag onClick={git('baglanti')}>Yeni giriş bağlantısı</Bag>
              {h.girisKodu === 'verildi' && <Bag onClick={git('kod')}>Yeni giriş kodu</Bag>}
              {!h.kapanacak && <Bag onClick={git('kapat')}>Hesabı kapat</Bag>}
            </>
          )}
          <Bag className="tehlike" onClick={git('silme')}>Silme isteği geldi</Bag>
        </div>
      </PanelPenceresi>
    );
  }
  if (h.tur === 'veli')
    return (
      <PanelPenceresi {...ortak} dip="Veli hesabı, öğrencinin hesabıyla birlikte kapanır.">
        {h.kapali && <p className="uyari">Öğrencisinin hesabı kapalı olduğu için bu hesap da kapalı.</p>}
        <Bilgiler satirlar={[['Öğrencisi', (h.ogrler ?? [h.ogr]).flatMap((id) => bul(v, id)?.ad ?? []).join(', ')], ['Numarası', h.tel ? `${telYaz(h.tel)}, kurumda kayıtlı` : 'Eklenmedi']]} />
        <NumaraUyarisi h={h} />
        {h.korundu && <p className="uyari">Korumada. Şifresi iptal, yeni bağlantıyı sen gönder.</p>}
        {h.arama && <Dugme onClick={git('arama')}>{h.arama === 'istemedim' ? 'Şifre isteğine bak' : 'Ara ve doğrula'}</Dugme>}
        {!h.kapali && h.girisKodu === 'bekliyor' && <Dugme onClick={git('kod')}>Giriş kodunu ver</Dugme>}
        {!h.kapali && (
          <div className="islem-baglari">
            <Bag onClick={git('baglanti')}>Yeni giriş bağlantısı</Bag>
            {h.girisKodu === 'verildi' && <Bag onClick={git('kod')}>Yeni giriş kodu</Bag>}
            <Bag onClick={git('tel')}>{h.tel ? 'Numarasını değiştir' : 'Numarasını ekle'}</Bag>
          </div>
        )}
      </PanelPenceresi>
    );

  const l = ogrencileri(v, h.id);
  const ben = h.id === v.ben;
  return (
    <PanelPenceresi {...ortak}>
      {h.kapali && <p className="uyari">{g(h.kapali)} günü kapatıldı.</p>}
      {h.davet && <p className="uyari">Daha şifresini belirlemedi. Bağlantısı bittiyse ya da kaybolduysa yenisini al.</p>}
      <Bilgiler satirlar={[['Branş', h.brans], ['Öğrencileri', l.map((o) => o.ad).join(', ') || 'Yok'], ['Numara', telYaz(h.tel)]]} />
      {h.kapali ? <Dugme kapali={p.mesgul} onClick={yap('yenidenAc')}>Yeniden aç</Dugme>
        : h.davet ? (
          <>
            <Dugme onClick={git('giris')}>Yeni giriş bağlantısı</Dugme>
            <div className="islem-baglari"><Bag className="tehlike" onClick={yap('davetIptal')}>Hesabı iptal et</Bag></div>
          </>
        )
        : (
          <div className="islem-baglari">
            {!ben && <Bag onClick={git('giris')}>Girişini yenile</Bag>}
            <Bag onClick={git('oturum')}>Açık oturumlar</Bag>
            {h.tur === 'koc' && <Bag onClick={git('ayir')}>Koçu ayır</Bag>}
            {ben && <Bag onClick={() => p.setUyari(tekYonetici(v) ? 'Önce başka bir yönetici ekle. Son yönetici kapatılamaz.' : 'Kendi hesabını diğer yönetici kapatır.')}>Hesabı kapat</Bag>}
            {!ben && <Bag className="tehlike" onClick={git('kes')}>Erişimini hemen kes</Bag>}
          </div>
        )}
    </PanelPenceresi>
  );
}

/** Koçun girişini yenileme ve öğrenciye, veliye yeni bağlantı. Bağlantı yalnız burada bir kez görünür. */
export function BaglantiPenceresi({ kocGirisi, ...x }: HesapProps & { kocGirisi?: boolean }) {
  const { h, v, p } = x;
  const [link, setLink] = useState('');
  const yeni = kocGirisi && h.davet;
  const numara = telYaz(h.tur === 'ogrenci' ? velisi(v, h.id)?.tel ?? h.tel : h.tel);
  return (
    <PanelPenceresi {...x} ust={ogrenciUstu(h)} baslik={`${h.ad}: ${kocGirisi && !yeni ? 'girişini yenile' : 'yeni giriş bağlantısı'}`} kapatAdi={link ? 'Kapat' : 'Sonra'}>
      {link ? (
        <>
          <p>Bağlantı hazır. {kocGirisi ? '1 saat' : '72 saat'} geçerli, bir kez açılır.{kocGirisi && !yeni && ' Eski oturumları kapandı.'}</p>
          <Bilgiler satirlar={[['Kullanıcı adı', h.kul], ['Bağlantı', kisaAdres(link)], [h.tur === 'ogrenci' ? 'Velisinin numarası' : 'Numarası', numara ?? 'Eklenmedi']]} />
          {yeni && <BenimHesabim link={link} kul={h.kul} />}
          <Kopyala bos={yeni} metin={adres(link)} ad="Bağlantıyı kopyala" tamam="Kopyalandı. Kayıtlı numaraya gönder." bildir={x.bildir} />
          {(h.tur === 'ogrenci' || h.girisKodu) && <><p>Bağlantı tek başına yetmez. {h.tur === 'veli' ? 'Veli' : 'Öğrenci'}, senin söyleyeceğin kodu da yazar.</p><Dugme bos onClick={() => x.ac({ tur: 'kod', id: h.id })}>Giriş kodunu ver</Dugme></>}
        </>
      ) : (
        <>
          <p>{yeni ? 'Bağlantıya giren kişi şifresini kendisi belirler. Eski bağlantı geçersiz olur.' : kocGirisi ? 'Önce kayıtlı numarasından ara, gerçekten kendisi mi emin ol.' : h.girisIstegi ? `${h.girisIstegi} saat önce koçuna haber verdi, bağlantı gitmedi. Yazışmalarını burada göremezsin.` : 'Eski bağlantı geçersiz olur. Şifresini kimse göremez, yenisini kendisi belirler.'}</p>
          {kocGirisi && !yeni && <p className="telefon">{numara}</p>}
          <Dugme kapali={p.mesgul} onClick={() => p.islet({ tur: kocGirisi ? 'girisYenile' : 'baglanti', id: h.id }, (s) => setLink(s.link!))}>{kocGirisi && !yeni ? 'Aradım, bağlantı üret' : 'Bağlantı üret'}</Dugme>
        </>
      )}
    </PanelPenceresi>
  );
}

/** Koç bağlantıyı, kurum kodu verir. İkisi tek kişide buluşmaz, kimse öğrencinin adına giremez. */
export function OgrenciKodu(x: HesapProps) {
  const { h, v, p } = x;
  const [nasil, setNasil] = useState<'yuz' | 'veli'>();
  const [kod, setKod] = useState('');
  const veli = velisi(v, h.id);
  const veliye = h.tur === 'veli';
  if (kod)
    return (
      <PanelPenceresi {...x} ust={ogrenciUstu(h)} baslik={`${h.ad}: giriş kodu`} kapatAdi="Kapat" dip="Kapanınca bir daha gösterilmez, gerekirse yenisini verirsin.">
        <div className="okunacak"><span>Yalnız kendisine söyle</span><strong>{kod}</strong></div>
        <p>Yazılı gönderme, koçuna da söyleme. Koçu yeni bağlantı üretirse bu kod geçersiz olur.</p>
      </PanelPenceresi>
    );
  if (veliye)
    return (
      <PanelPenceresi {...x} ust={`${bul(v, h.ogr)?.ad ?? 'Öğrenci'}, velisi`} baslik={`${h.ad}: giriş kodu ver`} kapatAdi="Sonra" dip="Numarayı aradığın ve kod verdiğin kayda geçer.">
        <p>Bağlantı gitti. Velinin kayıtlı numarasını ara, kendisi olduğundan emin ol, kodu söyle.</p>
        {h.tel ? <p className="telefon">{telYaz(h.tel)}</p> : <p className="uyari">Numarası kayıtlı değil. Önce hesabından numarasını ekle.</p>}
        <NumaraUyarisi h={h} />
        {h.tel && <Dugme kapali={p.mesgul} onClick={() => p.islet({ tur: 'ogrenciKodu', id: h.id, nasil: 'veli' }, (s) => setKod(s.kod!))}>Aradım, kodu göster</Dugme>}
      </PanelPenceresi>
    );
  return (
    <PanelPenceresi {...x} ust={ogrenciUstu(h)} baslik={`${h.ad}: giriş kodu ver`} kapatAdi="Sonra" dip="Nasıl verdiğin kayda geçer.">
      <p>Bağlantıyı koçu gönderdi. Kodu sen verince yalnız öğrencinin kendisi girebilir.</p>
      <Cipler ad="Kodu nasıl vereceksin?" deger={nasil} sec={(n) => { setNasil(n); p.setUyari(''); }} liste={[['yuz', 'Yüz yüze ya da görüntülü'], ['veli', 'Velisinin numarasını arayarak']]} />
      {nasil === 'veli' && (veli?.tel ? <p>{veli.ad}: <strong>{telYaz(veli.tel)}</strong>. Telefona öğrencinin kendisini iste.</p> : <p className="uyari">Velisinin kayıtlı numarası yok. Kodu yüz yüze ver.</p>)}
      <Dugme kapali={p.mesgul} onClick={() => (nasil ? p.islet({ tur: 'ogrenciKodu', id: h.id, nasil }, (s) => setKod(s.kod!)) : p.setUyari('Önce nasıl vereceğini seç.'))}>Kodu göster</Dugme>
    </PanelPenceresi>
  );
}

export function Numara(x: HesapProps) {
  const { h, p } = x;
  const [tel, setTel] = useState('');
  return (
    <PanelPenceresi {...x} ust={ogrenciUstu(h)} baslik={`${h.ad}: ${h.tel ? 'numarasını değiştir' : 'numarasını ekle'}`} dip="Eski numara 30 gün daha burada görünür.">
      {h.tel && <p>Şimdiki numarası: <strong>{telYaz(h.tel)}</strong>. Değişikliği başkası istediyse önce bu numarayı ara.</p>}
      <Yazi ad="Yeni telefonu" tip="tel" rakam={11} deger={tel} yaz={(t) => { setTel(t); p.setUyari(''); }} />
      <Dugme kapali={p.mesgul} onClick={() => p.islet({ tur: 'telYaz', id: h.id, tel }, () => x.ac({ tur: 'hesap', id: h.id }))}>Numarayı kaydet</Dugme>
    </PanelPenceresi>
  );
}

export function KocSec(x: HesapProps) {
  const { h, v, p } = x;
  const [yeni, setYeni] = useState('');
  return (
    <PanelPenceresi {...x} ust={ogrenciUstu(h)} baslik={`${h.ad}: koçunu seç`} kapatAdi="Sonra" dip="Önceki koçun özel notları geçmez.">
      <Cipler ad="Yeni koçu" deger={yeni} sec={setYeni} liste={koclar(v).filter((k) => h.gecici || k.id !== h.kocu).map((k) => [k.id, `${k.ad} · ${ogrencileri(v, k.id).filter((o) => o.id !== h.id).length} öğrenci`] as const)} />
      {yeni && <p>Öğrenciye ve veliye gidecek: “Koçun artık {bul(v, yeni)!.ad}. Programın ve denemelerin aynen duruyor.”</p>}
      <Dugme kapali={p.mesgul} onClick={() => p.islet({ tur: 'kocSec', id: h.id, koc: yeni }, x.kapat)}>Koçu kaydet</Dugme>
    </PanelPenceresi>
  );
}

const yayindakiler = (x: PencereProps) => x.v.paketler.filter((k) => k.yayin).map((k) => [k.id, k.ad] as const);

/** Veliye gidecek yenileme yazısı. Fiyat ve tarih kilitli, yalnız selamlama değişir. */
export function YenilemeYazisi(x: HesapProps) {
  const { h, v, p } = x;
  const g = (t: string) => gunYaz(t, v.tarih);
  const [paket, setPaket] = useState(v.paketler.some((k) => k.yayin && k.id === h.kayit?.paket) ? h.kayit!.paket : '');
  const [selam, setSelam] = useState('Merhaba,');
  const k = v.paketler.find((y) => y.id === paket);
  const t = k && yenilemeTeklifi(v, h, paket);
  const metin = k && t && `${h.ad} için koçluk kaydı ${g(h.kayit!.bit)} günü bitiyor. Yenilemek isterseniz ${k.ad}: ${k.ay} ay, ${k.gorusme} görüşme, vergiler dahil ${tl(t.fiyat)}. Bu fiyat ${g(t.son)} gününe kadar geçerli. Yenilemezseniz ek ücret doğmaz. ${k.iade}`;
  return (
    <PanelPenceresi {...x} ust="Yalnız veliye gider" baslik={`${h.ad}: kayıt yenileme yazısı`} kapatAdi="Sonra" dip={`Numarası: ${telYaz(velisi(v, h.id)?.tel) ?? 'eklenmedi'}. Site bu yazıyı kendisi göndermez.`}>
      <Cipler ad="Önerilen paket" liste={yayindakiler(x)} deger={paket} sec={setPaket} />
      {!metin ? <p>Eski paketi artık yayında değil. Yenisini seç.</p> : (
        <YaziGonder x={x} selam={selam} setSelam={setSelam} metin={metin} kime="Veliye" gonderdim={() => p.islet({ tur: 'yenilemeYazildi', id: h.id, paket }, x.kapat)} />
      )}
    </PanelPenceresi>
  );
}

export function YaziGonder({ x, selam, setSelam, metin, kime, gonderdim }: { x: PencereProps; selam: string; setSelam: (v: string) => void; metin: string; kime: string; gonderdim: () => void }) {
  const kural = fiyatVar(selam) && 'Fiyatı selamlamaya yazma. Aynı paket herkese aynı fiyat.';
  return (
    <>
      <Yazi ad="Selamlama" satir={2} deger={selam} yaz={(m) => { setSelam(m); x.p.setUyari(''); }} />
      <p>{metin}</p>
      {kural
        ? <p className="uyari">{kural}</p>
        : <><Kopyala metin={`${selam}\n${metin}`} ad="Yazıyı kopyala" tamam={`Kopyalandı. ${kime} gönderebilirsin.`} bildir={x.bildir} /><Dugme bos kapali={x.p.mesgul} onClick={gonderdim}>Gönderdim</Dugme></>}
    </>
  );
}

export function KayitYenile(x: HesapProps) {
  const { h, v, p } = x;
  const g = (t: string) => gunYaz(t, v.tarih);
  const [paket, setPaket] = useState(v.paketler.some((k) => k.yayin && k.id === h.kayit?.paket) ? h.kayit!.paket : '');
  const y = paket ? yeniKayit(v, paket, h.teklif, (h.sonraki ?? h.kayit)?.bit) : null;
  const sozlu = y && h.teklif?.paket === paket && h.teklif.son >= v.tarih;
  return (
    <PanelPenceresi {...x} ust={ogrenciUstu(h)} baslik={`${h.ad}: ${h.kayit ? 'kaydı yenile' : 'paket seç'}`} dip="Ödeme sitede alınmaz.">
      <Cipler ad="Paket" liste={yayindakiler(x)} deger={paket} sec={setPaket} />
      {y && (
        <>
          <Bilgiler satirlar={[['Başlangıç', g(y.bas)], ['Yeni bitiş', g(y.bit)], ['Kilitlenecek fiyat', tl(y.ucret)]]} />
          {sozlu && <p>Veliye yazdığın fiyat kullanılıyor, {g(h.teklif!.son)} gününe kadar geçerli.</p>}
          <p>{y.iade}</p>
        </>
      )}
      <Dugme kapali={p.mesgul} onClick={() => p.islet({ tur: 'kayitYenile', id: h.id, paket }, () => x.ac({ tur: 'hesap', id: h.id }))}>{h.kayit ? 'Kaydı yenile' : 'Paketi kaydet'}</Dugme>
    </PanelPenceresi>
  );
}

export function Oturumlar(x: HesapProps) {
  const ben = x.h.id === x.v.ben;
  return (
    <PanelPenceresi {...x} ust={x.h.ad} baslik="Açık oturumlar" dip="Tanımadığın bir cihaz varsa hemen kapat.">
      {DENEME ? <Bilgiler satirlar={[ben && ['Bu cihaz', 'Şimdi'], ['Bilgisayar, Chrome', 'Örnek oturum, dün 21.10']]} />
        : <p>{ben ? 'Bu cihaz da dahil her yerden çıkarsın, sonra yeniden girersin.' : 'Açık olduğu bütün cihazlardan çıkar. Şifresi değişmez, yeniden girebilir.'}</p>}
      <Dugme kapali={x.p.mesgul} onClick={() => x.p.islet({ tur: 'oturumKapat', id: x.h.id }, x.kapat)}>{ben && DENEME ? 'Diğer oturumu kapat' : 'Oturumları kapat'}</Dugme>
    </PanelPenceresi>
  );
}

const NEDENLER: KapatmaNedeni[] = ['Veli istedi', 'Kayıt bitti', 'Güvenlik', 'Yanlış açıldı'];

export function HesabiKapat(x: HesapProps) {
  const { h, v, p } = x;
  const g = (t: string) => gunYaz(t, v.tarih);
  const [neden, setNeden] = useState<KapatmaNedeni>();
  const s = neden && kapanis(h, neden, v.tarih);
  const hemen = s?.gun === v.tarih;
  const bit = (h.sonraki ?? h.kayit)?.bit;
  return (
    <PanelPenceresi {...x} ust={`${h.ad} · ${h.sinif}`} baslik="Hesabı kapat">
      <p>Giriş kapanır, veriler durur. Sonra yeniden açabilirsin.</p>
      <Cipler ad="Neden?" liste={NEDENLER.map((n) => [n, n] as const)} deger={neden} sec={(n) => { setNeden(n); p.setUyari(''); }} />
      {s && (
        <>
          <Bilgiler satirlar={[['Kapanış', hemen ? 'Hemen' : g(s.gun)], ['Verileri silmek için', `${g(silmeGunu(h, v.tarih))} günü sorulur`]]} />
          {neden === 'Veli istedi' && bit && bit > s.gun && <p className="uyari">Kaydı {g(bit)} gününe kadar sürüyordu. İade koşulu: {(h.sonraki ?? h.kayit)!.iade}</p>}
          <p>Öğrenciye gidecek: “{s.yazi}” Veliye de haber gider, velinin hesabı birlikte kapanır.</p>
        </>
      )}
      <Dugme kapali={p.mesgul} onClick={() => (neden ? p.islet({ tur: 'kapat', id: h.id, neden }, x.kapat) : p.setUyari('Önce nedeni seç.'))}>{!s ? 'Hesabı kapat' : hemen ? 'Şimdi kapat' : `${g(s.gun)} günü kapat`}</Dugme>
    </PanelPenceresi>
  );
}

export function VeriSil(x: HesapProps) {
  const { h, v, p } = x;
  const [kim, setKim] = useState<'veli' | 'kendi'>('veli');
  const [dogrulandi, setDogrulandi] = useState(false);
  const [haber, setHaber] = useState(false);
  const [ad, setAd] = useState('');
  const veli = velisi(v, h.id);
  const kendi = kim === 'kendi';
  return (
    <PanelPenceresi {...x} ust={`${h.ad} · ${h.sinif}`} baslik="Bütün verinin silinmesi istendi" dip="İşlem kaydında yalnız “Silinmiş hesap” kalır.">
      {yetiskinOlabilir(h.sinif) && <Cipler ad="Kim istedi?" liste={[['veli', 'Velisi'], ['kendi', 'Kendisi, 18 yaşını doldurmuş']]} deger={kim} sec={(k) => { setKim(k); setDogrulandi(false); }} />}
      <p>Programı, denemeleri, mesajları ve hesabı silinir. Çöp kutusuna gitmez, geri gelmez.</p>
      {!kendi && !veli ? <p className="uyari">Velisi kayıtlı değil, istek doğrulanamaz. Önce velisinin hesabını ekle.</p>
        : <Bilgiler satirlar={kendi ? [['Doğrulama', 'Görüntülü görüşmede']] : [['Velisi', veli!.ad], ['Numarası', telYaz(veli!.tel)]]} />}
      <div>
        <label className="secim"><input type="checkbox" checked={dogrulandi} onChange={(e) => setDogrulandi(e.target.checked)} /><span><strong>{kendi ? 'Kendisiyle görüştüm, isteği doğruladım' : 'Kayıtlı veliyi aradım, isteği doğruladım'}</strong></span></label>
        {!kendi && <label className="secim"><input type="checkbox" checked={haber} onChange={(e) => setHaber(e.target.checked)} /><span><strong>Öğrenciye de haber verdim</strong></span></label>}
      </div>
      <Yazi ad={`Onaylamak için adını yaz: ${h.ad}`} deger={ad} yaz={setAd} />
      <Dugme bos className="tehlike" kapali={p.mesgul} onClick={() => p.islet({ tur: 'veriSil', id: h.id, kim, dogrulandi, haber, ad }, () => x.ac({ tur: 'silindi', kendi }))}>Kalıcı olarak sil</Dugme>
    </PanelPenceresi>
  );
}

/** Veli ya da öğrenci bilgisini istedi ya da sildirmek istiyor. Kanun 30 gün verir. */
export function TalepPenceresi({ t, ...x }: PencereProps & { t: YonetimVerisi['talepler'][number] }) {
  const { v, p, ac } = x;
  const silme = t.tur === 'silme';
  const ad = bul(v, t.ogr)?.ad ?? 'Öğrenci';
  return (
    <PanelPenceresi {...x} ust={ad} baslik={silme ? 'Bilgilerin silinmesi istendi' : 'Bilgilerini istiyorlar'} kapatAdi="Kapat">
      <Bilgiler satirlar={[['İsteyen', t.isteyen], ['İstediği gün', gunYaz(t.gun, v.tarih)], ['Son yanıt günü', gunYaz(t.son, v.tarih)]]} />
      <p>{silme
        ? 'Önce kayıtlı velisini arayıp isteği doğrula. Sonra hesabını aç, “Silme isteği geldi”ye bas. Silinince bu istek de kalkar. Silmeyeceksen nedenini yazılı bildir, sonra “Yanıtladım”a bas.'
        : 'Hangi bilgilerin neden tutulduğunu ve kime verildiğini yazılı bildir, isterse programının ve denemelerinin dökümünü ver. Sonra “Yanıtladım”a bas.'}</p>
      <Dugme bos kapali={p.mesgul} onClick={() => p.islet({ tur: 'dosyaAc', id: t.ogr }, () => ac({ tur: 'hesap', id: t.ogr }))}>Öğrencinin hesabını aç</Dugme>
      <Dugme kapali={p.mesgul} onClick={() => p.islet({ tur: 'talepBitir', id: t.id }, x.kapat)}>Yanıtladım</Dugme>
    </PanelPenceresi>
  );
}

export function Silindi({ kendi, ...x }: PencereProps & { kendi: boolean }) {
  const yazi = `Merhaba, isteğiniz üzerine ${kendi ? 'hesabınız' : 'öğrencinizin hesabı'}, program, deneme ve mesaj kayıtları ${gunYaz(x.v.tarih, '')} günü silindi. Yedeklerden de süresi içinde silinecek.`;
  return (
    <PanelPenceresi {...x} baslik="Silindi. Sonucu yazılı bildir" kapatAdi="Kapat">
      <p>“{yazi}”</p>
      <Kopyala metin={yazi} ad="Yazıyı kopyala" tamam="Kopyalandı." bildir={x.bildir} />
    </PanelPenceresi>
  );
}

export function ErisimKes(x: HesapProps) {
  const l = ogrencileri(x.v, x.h.id).map((o) => o.ad);
  return (
    <PanelPenceresi {...x} ust={x.h.ad} baslik="Erişimini hemen kes" dip="Özel notları kimseye açılmaz.">
      <p>Bütün oturumları şimdi kapanır. Geri alınamaz.{l.length > 0 && ` Öğrencileri (${l.join(', ')}) geçici olarak sana geçer.`}</p>
      {l.length > 0 && <p>Öğrenciye gidecek: “Koçun geçici olarak {bul(x.v, x.v.ben)!.ad}. Programın duruyor.” Ayrılma nedeni yazılmaz.</p>}
      <Dugme bos className="tehlike" kapali={x.p.mesgul} onClick={() => x.p.islet({ tur: 'kes', id: x.h.id }, x.kapat)}>Erişimi kes</Dugme>
    </PanelPenceresi>
  );
}

export function KocuAyir(x: HesapProps) {
  const { h, v, p } = x;
  const l = ogrencileri(v, h.id);
  const [yeni, setYeni] = useState<Record<string, string>>({});
  const [not, setNot] = useState('');
  const say = (koc: string, haric: string) => ogrencileri(v, koc).length + Object.entries(yeni).filter(([o, k]) => o !== haric && k === koc).length;
  return (
    <PanelPenceresi {...x} ust={h.ad} baslik={l.length ? 'Önce öğrencilerine koç seç' : 'Koçu ayır'} dip="Koçun özel notları devredilmez.">
      {l.map((o) => (
        <Cipler key={o.id} ad={`${o.ad} · ${o.sinif}`} deger={yeni[o.id]} sec={(k) => { setYeni({ ...yeni, [o.id]: k }); p.setUyari(''); }} liste={koclar(v).filter((k) => k.id !== h.id).map((k) => [k.id, `${k.ad} · ${say(k.id, o.id)} öğrenci`] as const)} />
      ))}
      {l.length > 0 && (
        <>
          <Yazi ad="Yeni koça kısa not (isteğe bağlı)" satir={3} deger={not} yaz={setNot} />
          <p>Sağlık, kaygı ya da aile bilgisi yazma. Öğrencilere ve velilere yeni koçun adı yazılır.</p>
        </>
      )}
      <Dugme kapali={p.mesgul} onClick={() => p.islet({ tur: 'ayir', id: h.id, yeni, not }, x.kapat)}>Koçu ayır</Dugme>
    </PanelPenceresi>
  );
}

const SINIFLAR = ['7', '8', '9', '10', '11', '12', 'Mezun'];

export function HesapEkle({ kim, istek, ...x }: PencereProps & { kim?: 'yonetici'; istek?: string }) {
  const { v, p } = x;
  const i = v.istekler.find((y) => y.id === istek);
  const [f, setF] = useState<Partial<YeniHesap>>(() => ({
    tur: kim ?? (i && 'ogrenci'), istek, sinif: i && seviye(i.sinif), veliAd: i?.kim === 'Veli' ? i.ad : '', veliTel: i?.kim === 'Veli' ? i.tel : '',
    paket: v.paketler.some((k) => k.yayin && k.id === i?.teklif?.paket) ? i!.teklif!.paket : undefined,
  }));
  const [s, setS] = useState<YonetimSonucu>();
  const yaz = (y: Partial<YeniHesap>) => { setF({ ...f, ...y }); p.setUyari(''); };
  const calisan = f.tur === 'koc' || f.tur === 'yonetici';
  if (s && calisan)
    return (
      <PanelPenceresi {...x} baslik={`${f.ad}: son adım şifre`} kapatAdi="Kapat" dip="Bu pencere kapanırsa hesabına girip yeni bağlantı alabilirsin.">
        <p>Şifreyi site vermez. Hesap kiminse bu bağlantıyı açar, şifresini kendisi belirler.</p>
        <Bilgiler satirlar={[['Kullanıcı adı', s.kul], ['Bağlantı', '1 saat geçerli']]} />
        <BenimHesabim link={s.link!} kul={s.kul} />
        <p>Hesap başkasınınsa bağlantıyı ona gönder, kullanıcı adını telefonda söyle.</p>
        <WhatsApp tel={f.tel} yazi="Koçluk hesabınızın bağlantısı. Açıp şifrenizi belirleyin, 1 saat geçerli." link={s.link!} />
        <Kopyala bos metin={adres(s.link!)} ad="Bağlantıyı kopyala" tamam="Kopyalandı." bildir={x.bildir} />
      </PanelPenceresi>
    );
  if (s)
    return (
      <PanelPenceresi {...x} baslik={`${f.ad}: hesabı hazır`} kapatAdi="Kapat">
        <Bilgiler satirlar={[['Kullanıcı adı', s.kul], !!s.link && ['Bağlantısı', kisaAdres(s.link)], !!s.veliLink && ['Velinin bağlantısı', kisaAdres(s.veliLink)], ['Velinin kodu', s.veliKod]]} />
        {s.veliKod && <p>Kodu veliye telefonda sen söyle. Koç bu kodu görmez, bağlantıyla birlikte gönderme.</p>}
        <p>Şifreyi site vermez. Bağlantıyı açan kişi kendisi belirler. 72 saat geçerli.</p>
        {s.veliLink && <p>Önce velisi onay verir. Öğrencinin bağlantısı ondan sonra, hesabındaki “Yeni giriş bağlantısı”ndan çıkar.</p>}
        {s.link && s.kul && <Dugme onClick={() => x.ac({ tur: 'kod', id: s.id! })}>Giriş kodunu ver</Dugme>}
        {(s.veliLink || f.tur === 'veli') && <WhatsApp tel={f.tur === 'veli' ? f.tel : f.veliTel} yazi="Koçluk hesabınızın bağlantısı. Açıp şifrenizi belirleyin, 72 saat geçerli. Kodunuzu telefonda söyleyeceğiz." link={(s.veliLink ?? s.link)!} />}
        <Kopyala metin={adres((s.link ?? s.veliLink)!)} ad={s.veliLink ? 'Velininkini kopyala' : 'Bağlantıyı kopyala'} bos={!!s.link && !!s.kul} tamam="Kopyalandı." bildir={x.bildir} />
      </PanelPenceresi>
    );
  const soz = i?.teklif && i.teklif.paket === f.paket && i.teklif.son >= v.tarih && i.teklif;
  return (
    <PanelPenceresi {...x} baslik="Hesap ekle" dip={f.tur === 'ogrenci' && 'TC kimlik no, adres ya da okul numarası istenmez. Kayıt fiyatı bugünkü hâliyle kilitlenir.'}>
      <Cipler ad="Kim için?" liste={(['ogrenci', 'veli', 'koc', 'yonetici'] as HesapTuru[]).map((t) => [t, TUR_ADI[t]] as const)} deger={f.tur} sec={(tur) => yaz({ tur })} />
      {f.tur && <Yazi ad="Adı soyadı" deger={f.ad ?? ''} yaz={(ad) => yaz({ ad })} />}
      {calisan && <Yazi ad="Branşı" deger={f.brans ?? ''} yaz={(brans) => yaz({ brans })} />}
      {f.tur && f.tur !== 'ogrenci' && <Yazi ad="Telefonu" tip="tel" rakam={11} deger={f.tel ?? ''} yaz={(tel) => yaz({ tel })} />}
      {f.tur === 'ogrenci' && (
        <>
          <Cipler ad="Sınıfı" liste={SINIFLAR.map((n) => [n, n] as const)} deger={f.sinif} sec={(sinif) => yaz({ sinif })} />
          {f.sinif && <p>Program: {programAdi(f.sinif, v.tarih)}. Kendiliğinden gelir.</p>}
          {['9', '10', '11', '12'].includes(f.sinif ?? '') && <Cipler ad="Okulu" liste={[['okul', 'Okula gidiyor'], ['acik_lise', 'Açık lise']] as const} deger={f.okul ?? 'okul'} sec={(okul) => yaz({ okul })} />}
          <Yazi ad="Velisinin adı" deger={f.veliAd ?? ''} yaz={(veliAd) => yaz({ veliAd })} />
          <Yazi ad="Velisinin telefonu" tip="tel" rakam={11} deger={f.veliTel ?? ''} yaz={(veliTel) => yaz({ veliTel })} />
          {f.sinif && yetiskinOlabilir(f.sinif) && <p>Kendisi 18 yaşını doldurduysa veli alanlarını boş bırakabilirsin.</p>}
          <Cipler ad="Koçu" liste={koclar(v).map((k) => [k.id, `${k.ad} · ${ogrencileri(v, k.id).length} öğrenci`] as const)} deger={f.kocu} sec={(kocu) => yaz({ kocu })} />
          <Cipler ad="Paketi" liste={[...v.paketler.filter((k) => k.yayin).map((k) => [k.id, `${k.ad} · ${tl(k.fiyat)}`] as const), ['', 'Sonra seç'] as const]} deger={f.paket} sec={(paket) => yaz({ paket })} />
          {soz && <p>Yazılı söz: {tl(soz.fiyat)}, {gunYaz(soz.son, v.tarih)} gününe kadar. Kayıt bu fiyattan kilitlenir.</p>}
        </>
      )}
      {f.tur === 'veli' && <Cipler ad="Hangi öğrencinin velisi?" liste={v.hesaplar.filter((h) => h.tur === 'ogrenci' && !h.kapali && !velisi(v, h.id)).map((h) => [h.id, h.ad] as const)} deger={f.ogr} sec={(ogr) => yaz({ ogr })} />}
      {f.tur === 'veli' && v.hesaplar.every((h) => h.tur !== 'ogrenci' || velisi(v, h.id)) && <p>Bütün öğrencilerin velisi kayıtlı.</p>}
      {f.tur === 'yonetici' && <p className="uyari">Yönetici bütün hesapları ve fiyatları açabilir. Yalnız çok güvendiğin birini ekle.</p>}
      <Dugme kapali={p.mesgul} onClick={() => (f.tur ? p.islet({ tur: 'hesapAc', hesap: { ...f, tur: f.tur, ad: f.ad ?? '' } }, setS) : p.setUyari('Önce kim için olduğunu seç.'))}>Hesabı aç</Dugme>
    </PanelPenceresi>
  );
}

