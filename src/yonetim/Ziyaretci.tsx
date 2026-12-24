import { useCallback, useEffect, useState } from 'react';
import { Alan } from '../giris/alanlar';
import { Bag, Dugme, Ekran, useBildirim, useIslem } from '../ortak/parcalar';
import { bugunTarihi } from '../ortak/tarih';
import { git } from '../ortak/yol';
import { servis } from '../servis';
import { AYAR, formEksigi, gunYaz, tl } from './mantik';
import { adres, Cipler, Kopyala } from './Parcalar';
import type { AcikPaket, BilgiFormu } from './tipler';

type Kim = 'veli' | 'yetiskin' | 'kucuk';
type Yer = 'liste' | 'form' | { silKodu: string };

/** Giriş yapmamış kişinin gördüğü paketler ve bilgi isteme formu. link: fiyat bağlantısı. */
export function Ziyaretci({ link }: { link?: string }) {
  const [veri, setVeri] = useState<{ paketler: AcikPaket[]; donusGunu: string } | null>(null);
  const [hata, setHata] = useState(false);
  const [yer, setYer] = useState<Yer>('liste');
  const [paket, setPaket] = useState('');
  const [bildirim, bildir] = useBildirim();
  const yukle = useCallback(() => {
    setHata(false);
    servis.paketleriGor(link).then(setVeri, () => setHata(true));
  }, [link]);
  useEffect(yukle, [yukle]);
  const bugun = bugunTarihi();
  const form = (ad = '') => () => { setPaket(ad); setYer('form'); };

  if (yer === 'form') return <Form paket={paket} don={() => setYer('liste')} gitti={(silKodu) => setYer({ silKodu })} />;
  if (typeof yer === 'object')
    return (
      <Ekran key="gitti" baslik="Ulaştı" metin={`En geç ${AYAR.donusIsGunu} iş günü içinde, ${gunYaz(veri!.donusGunu, bugun)} gününe kadar döneriz.`} bildirim={bildirim}>
        <section className="randevu">
          <h2>Vazgeçerseniz</h2>
          <p>Bilginizi istediğiniz zaman silebilirsiniz. Silme bağlantınızı saklayın, yeniden gösterilmez.</p>
          <Kopyala bos metin={adres('bilgi-sil/' + yer.silKodu)} ad="Silme bağlantısını kopyala" tamam="Kopyalandı." bildir={bildir} />
          <Bag onClick={() => git('bilgi-sil/' + yer.silKodu)}>Bilgimi şimdi sil</Bag>
        </section>
        <Dugme onClick={() => setYer('liste')}>Paketlere dön</Dugme>
      </Ekran>
    );
  return (
    <Ekran key="liste" baslik="LGS ve YKS koçluğu" metin="Haftalık program, deneme takibi ve düzenli görüşme." bildirim={bildirim}>
      {hata ? <section className="randevu"><h2>Paketler açılamadı.</h2><Dugme onClick={yukle}>Yeniden dene</Dugme></section>
        : !veri ? <p role="status" className="soluk">Yükleniyor…</p>
        : (
          <>
            {veri.paketler.map((k) => (
              <section className="randevu" key={k.id}>
                <h2>{k.ad}</h2>
                <p>{k.ay} ay · {k.gorusme} görüşme</p>
                <ul className="icerik">{k.icerik.map((s) => <li key={s}>{s}</li>)}</ul>
                {k.fiyat && <p><strong className="fiyat">{tl(k.fiyat.tutar)}</strong> Vergiler dahil. {gunYaz(k.fiyat.beri, bugun)} gününden beri geçerli.{k.fiyat.ileri && ` ${gunYaz(k.fiyat.ileri.tarih, bugun)} günü ${tl(k.fiyat.ileri.fiyat)} olacak.`}</p>}
                <p><strong>İptal ve iade.</strong> {k.iade}</p>
                <Dugme bos onClick={form(k.ad)}>Bilgi al</Dugme>
              </section>
            ))}
            {!veri.paketler.length && <section className="randevu"><p>Paketlerimiz hazırlanıyor. Bilgi isterseniz size döneriz.</p><Dugme onClick={form()}>Bilgi al</Dugme></section>}
            {veri.paketler.some((k) => !k.fiyat) && <p>Fiyatı size yazılı bildiririz. Aynı paket herkese aynı fiyattır. Bilgi almak kayıt değildir, ücret doğurmaz.</p>}
            <p className="soluk">Koçluk, psikolojik tedavi yerine geçmez. Net ya da başarı garantisi verilmez.</p>
            <Bag onClick={() => git('')}>Girişe dön</Bag>
          </>
        )}
    </Ekran>
  );
}

function Form({ paket, don, gitti }: { paket: string; don: () => void; gitti: (silKodu: string) => void }) {
  const [kim, setKim] = useState<Kim>('veli');
  const [f, setF] = useState<BilgiFormu>({ ad: '', iletisim: '', kim: 'Veli', sinif: '', tanitim: false });
  const is = useIslem(true);
  const yaz = (y: Partial<BilgiFormu>) => { setF({ ...f, ...y }); is.temizle(); };
  const kimSec = (k: Kim) => {
    setKim(k);
    yaz({ kim: k === 'veli' ? 'Veli' : 'Öğrenci', ...(k === 'yetiskin' && !['12', 'Mezun'].includes(f.sinif) ? { sinif: '' } : {}) });
  };
  const gonder = () => {
    const eksik = formEksigi(f);
    if (eksik) is.uyar(eksik);
    else is.calistir(() => servis.bilgiIste(f), gitti);
  };
  return (
    <Ekran key="form" geri={don} baslik={paket ? `${paket} için bilgi alın` : 'Bilgi alın'} metin="Kayıt değildir, ücret doğurmaz." uyari={is.uyari}>
      <form noValidate onSubmit={(e) => { e.preventDefault(); gonder(); }}>
        <Cipler ad="Kimsiniz?" liste={[['veli', 'Veliyim'], ['yetiskin', 'Öğrenciyim, 18 üstü'], ['kucuk', 'Öğrenciyim, 18 altı']]} deger={kim} sec={kimSec} />
        {kim === 'kucuk' ? <p className="uyari">Bu formu velin doldursun. Bu sayfayı ona gösterebilir ya da bağlantısını gönderebilirsin.</p> : (
          <>
            <Alan id="ad" ad="Adınız" autoComplete="given-name" autoCapitalize="words" deger={f.ad} yaz={(ad) => yaz({ ad })} />
            <Alan id="iletisim" ad="Telefon ya da e-posta, biri yeter" autoComplete="off" deger={f.iletisim} yaz={(iletisim) => yaz({ iletisim })} />
            <Cipler ad="Öğrencinin sınıfı" liste={(kim === 'yetiskin' ? ['12', 'Mezun'] : ['7', '8', '9', '10', '11', '12', 'Mezun']).map((n) => [n, n] as const)} deger={f.sinif} sec={(sinif) => yaz({ sinif })} />
            <label className="secim"><input type="checkbox" checked={f.tanitim} onChange={(e) => yaz({ tanitim: e.target.checked })} /><span>Tanıtım mesajı da almak istiyorum (isteğe bağlı)</span></label>
            <p>Bilgilerinizi yalnız site yöneticisi görür, {AYAR.istekGun} gün sonra silinir. Çocuğunuzun adını yazmanıza gerek yok.</p>
            <Dugme type="submit" kapali={is.mesgul}>{is.mesgul ? 'Gönderiliyor…' : is.tekrar ? 'Yeniden dene' : 'Gönder'}</Dugme>
          </>
        )}
      </form>
    </Ekran>
  );
}

/** Kişi verdiği bilgiyi kendi siler. */
export function BilgiSil({ kod }: { kod: string }) {
  const [bitti, setBitti] = useState(false);
  const is = useIslem(true);
  return bitti ? (
    <Ekran key="bitti" baslik="Bilginiz silindi" metin="Sizi aramayacağız."><Dugme onClick={() => git('tanitim')}>Paketlere dön</Dugme></Ekran>
  ) : (
    <Ekran key="sor" baslik="Bilginiz silinsin mi?" metin="Adınız ve iletişim bilginiz hemen silinir. Sizi aramayız." uyari={is.uyari}>
      <Dugme kapali={is.mesgul} onClick={() => is.calistir(() => servis.bilgiSil(kod), () => setBitti(true))}>{is.mesgul ? 'Siliniyor…' : 'Bilgimi sil'}</Dugme>
      <Bag onClick={() => git('tanitim')}>Vazgeç</Bag>
    </Ekran>
  );
}
