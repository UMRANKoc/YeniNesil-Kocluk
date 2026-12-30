import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { SifreAlani } from '../giris/alanlar';
import { useBekleme } from '../giris/bekleme';
import { YOKLAMA_IZNI } from '../giris/guvenlik';
import { YeniSifre } from '../giris/YeniSifre';
import { iyelik } from '../ortak/metin';
import { cikisHaberi, oturumDeposu, type Oturum } from '../ortak/oturum';
import { Bag, Dugme, Ekran, Kutu, useIslem } from '../ortak/parcalar';
import { useCevrimdisi } from '../ortak/useCevrimdisi';
import { git, yerineGit } from '../ortak/yol';
import { servis, UlasilamadiHatasi, type VeliHesabi, type VeliHesapSonucu, type VeliIzni } from '../servis';
import { VeliMenusu } from './VeliMenusu';

const Baglam = createContext<VeliHesabi | null>(null);
/** Öğrencinin önizlemesinde null. */
export const useVeliHesabi = () => useContext(Baglam);

const ozete = () => yerineGit('');

/**
 * Velinin ekranlarını sarar. Şifre isteğini sorar, kısıtlıyken yazışma ve randevuyu kapalı gösterir.
 * Asıl kısıtı sunucu uygular, burada yalnız anlatılır.
 */
export function VeliKapisi({ oturum, yol, children }: { oturum: Oturum; yol: string; children: ReactNode }) {
  const depo = oturumDeposu(oturum);
  const cevrimdisi = useCevrimdisi();
  const [h, setH] = useState(() => depo.oku<VeliHesabi>('veli-hesap'));
  const [hata, setHata] = useState(false);
  const [gorulen, setGorulen] = useState(() => depo.oku<string>('gorulen-istek'));
  const [istemedi, setIstemedi] = useState(false);

  const al = useCallback((s: VeliHesapSonucu) => {
    if (s.tur === 'cikis') return cikisHaberi({ an: s.an, yol: s.yol, islem: s.islem });
    // Okunacak sayı cihazda saklanmaz.
    depo.yaz('veli-hesap', { ...s.hesap, sayi: undefined });
    setH(s.hesap);
  }, [depo]);
  const yenile = useCallback(async () => {
    setHata(false);
    try {
      al(await servis.veliHesabi(oturum));
    } catch (e) {
      if (!(e instanceof UlasilamadiHatasi)) console.error(e);
      setHata(true);
    }
  }, [al, oturum]);
  useEffect(() => {
    void yenile();
    const gorundu = () => document.visibilityState === 'visible' && void yenile();
    document.addEventListener('visibilitychange', gorundu);
    return () => document.removeEventListener('visibilitychange', gorundu);
  }, [yenile, cevrimdisi, yol]);

  const yaz = (is: Parameters<typeof servis.veliHesapYaz>[1]) => servis.veliHesapYaz(oturum, is).then(al);

  if (istemedi) return <Istemedi donus={() => setIstemedi(false)} />;
  if (h?.istek && h.istek !== gorulen)
    return <IstekSorusu oturum={oturum} gordum={() => { depo.yaz('gorulen-istek', h.istek!); setGorulen(h.istek!); }} kapat={() => yaz('istemedim').then(() => setIstemedi(true))} />;

  const ozel = /^(sifre-yenilendi|arama|yedek-kod|hesabim|izinler)$/.test(yol);
  if (ozel && !h)
    return <Ekran baslik="Açılıyor…">{hata && <><p>Şu an açamadık.</p><Dugme onClick={yenile}>Yeniden deneyin</Dugme></>}</Ekran>;
  if (h?.acildi) return <Acildi gordum={() => yaz('acildiGordum')} />;
  if (h && yol === 'sifre-yenilendi') return h.kisitli ? <Kisitli h={h} ara={() => yaz('aramaIste')} /> : <Tamam />;
  if (h && yol === 'arama') return h.kisitli ? <Arama h={h} hata={hata} yenile={yenile} ara={() => yaz('aramaIste')} /> : <Tamam />;
  if (h && yol === 'yedek-kod') return h.kisitli ? <Kisitli h={h} ara={() => yaz('aramaIste')} /> : <YedekKod oturum={oturum} var={!!h.yedek} />;
  if (h && yol === 'hesabim') return <Hesabim oturum={oturum} h={h} />;
  if (h && yol === 'izinler') return <Izinler oturum={oturum} kisitli={!!h.kisitli} />;
  if (h?.kisitli && /^(mesajlar|randevu)/.test(yol)) return <Kapali h={h} bolum={yol === 'randevu' ? 3 : 2} />;
  return <Baglam value={h}>{children}</Baglam>;
}

/** Açık kalan telefonda çıkan soru. Ortak cihazda yalnız "Ben istemedim" denebilir. */
function IstekSorusu({ oturum, gordum, kapat }: { oturum: Oturum; gordum: () => void; kapat: () => Promise<void> }) {
  const [ekran, setEkran] = useState<'soru' | 'emin' | 'sifre'>('soru');
  const is = useIslem(true);
  if (ekran === 'sifre')
    return (
      <YeniSifre kullaniciAdi={oturum.kullaniciAdi} cihaz="ben" kaydet={(sifre) => servis.sifreYenile({ hesap: oturum }, sifre)}>
        <Bag onClick={() => setEkran('soru')}>Vazgeç, şifrem değişmesin</Bag>
      </YeniSifre>
    );
  if (ekran === 'emin')
    return (
      <Ekran key="emin" baslik="İsteği kapatalım mı?" metin="Koçunuz bağlantı gönderdiyse o da çalışmaz." uyari={is.uyari}>
        <Dugme kapali={is.mesgul} onClick={() => is.calistir(kapat, () => {})}>Evet, kapat</Dugme>
        <Dugme bos onClick={() => setEkran('soru')}>Vazgeç</Dugme>
      </Ekran>
    );
  const ortak = oturum.cihaz === 'ortak';
  return (
    <Ekran key="soru" baslik="Şifre yenileme istendi" metin="Siz mi istediniz?">
      <Kutu baslik="Siz istediyseniz">{ortak ? 'Koçunuzun bağlantısını bekleyin. Bu cihazı başkaları da kullandığı için buradan yenilenmez.' : 'Yeni şifrenizi hemen burada belirlersiniz. Yazışma ve randevu için kurumunuz sizi bir kez arar.'}</Kutu>
      {!ortak && <Kutu baslik="Siz istemediyseniz">İsteği kapatırız. Şifreniz değişmez.</Kutu>}
      <div className="dugmeler">
        {ortak ? <Dugme onClick={gordum}>Tamam</Dugme> : <Dugme onClick={() => setEkran('sifre')}>Evet, ben istedim</Dugme>}
        <Dugme bos onClick={() => setEkran('emin')}>Ben istemedim</Dugme>
        {!ortak && <Bag onClick={gordum}>Sonra bakacağım</Bag>}
      </div>
    </Ekran>
  );
}

const Istemedi = ({ donus }: { donus: () => void }) => (
  <Ekran baslik="İsteği kapattık" metin="Şifreniz değişmedi.">
    <Kutu baslik="Kurumunuza haber verdik">Koçunuz bağlantı gönderdiyse o da artık çalışmaz.</Kutu>
    <Kutu baslik="Aslında siz istediyseniz">Giriş ekranından yeniden isteyin.</Kutu>
    <Dugme onClick={donus}>Haftalık özete dön</Dugme>
  </Ekran>
);

function Kisitli({ h, ara }: { h: VeliHesabi; ara: () => Promise<void> }) {
  const is = useIslem(true);
  return (
    <Ekran key="kisitli" baslik="Şifreniz yenilendi" metin="Diğer cihazlardan çıkış yaptık." uyari={is.uyari}>
      <Kutu baslik="Şimdi açık">Haftalık özet ve denemeler.</Kutu>
      <Kutu baslik="Bir telefondan sonra açılacak">Koçla yazışma, randevu ve yedek kod.</Kutu>
      <Kutu baslik="Neden?">Şifreyi yenileyenin siz olduğunuzdan emin olmak istiyoruz. Yedek kodu olmayan her veliyi bir kez ararız.</Kutu>
      <div className="dugmeler">
        <Dugme kapali={is.mesgul} onClick={() => (h.sayi || h.bildirdi ? yerineGit('arama') : is.calistir(ara, () => yerineGit('arama')))}>Beni arayın</Dugme>
        <Bag onClick={ozete}>Şimdilik yalnız özete bak</Bag>
      </div>
    </Ekran>
  );
}

function Arama({ h, hata, yenile, ara }: { h: VeliHesabi; hata: boolean; yenile: () => void; ara: () => Promise<void> }) {
  const is = useIslem(true);
  return (
    <Ekran key="arama" baslik="Kurumunuz sizi arayacak" metin="Hafta içi 24 saat içinde, kayıtlı numaranızdan." uyari={is.uyari}>
      {h.sayi ? (
        <div className="okunacak"><span>Aradıklarında bu sayıyı okuyun</span><strong>{h.sayi}</strong></div>
      ) : h.bildirdi ? (
        <Kutu baslik="Şifreyi siz değiştirmediğinizi bildirdiniz">Aradığımızda size yeni bağlantı göndeririz.</Kutu>
      ) : hata ? (
        <Dugme onClick={yenile}>Sayınızı görmek için yeniden deneyin</Dugme>
      ) : <Dugme kapali={is.mesgul} onClick={() => is.calistir(ara, () => {})}>Beni arayın</Dugme>}
      {h.sayi && <Kutu baslik="Sayıyı yalnız sizi arayan kuruma okuyun">Kimseye yazmayın, koçunuza da. Şifreniz ve yedek kodunuz sorulmaz.</Kutu>}
      <Kutu baslik="Açamazsanız">Ertesi iş günü yeniden ararız.{h.sayi && ' Sayınız aynı kalır, özetin en üstünde durur.'}</Kutu>
      <Kutu baslik="Acil bir şey varsa">O zamana kadar koçunuza WhatsApp'tan yazabilirsiniz.</Kutu>
      <Dugme bos onClick={ozete}>Özete geç</Dugme>
    </Ekran>
  );
}

const Tamam = () => (
  <Ekran key="tamam" baslik="Şifreniz yenilendi" metin="Diğer cihazlardan çıkış yaptık.">
    <Kutu baslik="Hesabınız tümüyle açık">Haftalık özet, denemeler, koçla yazışma ve randevu.</Kutu>
    <Kutu baslik="Kullandığınız yedek kod bitti">Bir dahaki sefer için yenisini alabilirsiniz.</Kutu>
    <div className="dugmeler">
      <Dugme onClick={ozete}>Haftalık özete geç</Dugme>
      <Bag onClick={() => yerineGit('yedek-kod')}>Yedek kod al</Bag>
    </div>
  </Ekran>
);

function Acildi({ gordum }: { gordum: () => Promise<void> }) {
  const is = useIslem(true);
  const gec = (yol: string) => () => is.calistir(gordum, () => yerineGit(yol));
  return (
    <Ekran key="acildi" baslik="Hesabınız tümüyle açık" metin="Telefonda görüştük, teşekkür ederiz." uyari={is.uyari}>
      <Kutu baslik="Açılanlar">Koçla yazışma, randevu ve yedek kod.</Kutu>
      <Kutu baslik="Bir daha beklememek için">Yedek kod alın. Şifrenizi unutursanız kendiniz yenilersiniz.</Kutu>
      <div className="dugmeler">
        <Dugme kapali={is.mesgul} onClick={gec('')}>Haftalık özete geç</Dugme>
        <Bag onClick={gec('yedek-kod')}>Yedek kod al</Bag>
      </div>
    </Ekran>
  );
}

function YedekKod({ oturum, var: varMi }: { oturum: Oturum; var: boolean }) {
  const [adim, setAdim] = useState<'soru' | 'sifre' | { kod: string }>('soru');
  const [sifre, setSifre] = useState('');
  const is = useIslem(true);
  const bekle = useBekleme('sifre', true);
  const beklemeUyarisi = useMemo(() => (bekle.uyari ? { metin: bekle.uyari } : null), [bekle.uyari]);
  if (typeof adim === 'object')
    return (
      <Ekran key="kod" baslik="Yedek kodunuz" metin="Şimdi yazın. Bu ekran kapanınca bir daha gösterilmez.">
        <div className="okunacak uzun"><span>Bir kez kullanılır</span><strong>{adim.kod}</strong></div>
        <Kutu baslik="Kaybederseniz">Hesabım bölümünden yenisini alın. Eskisi o anda geçersiz olur.</Kutu>
        <Dugme onClick={ozete}>Yazdım</Dugme>
      </Ekran>
    );
  if (adim === 'sifre') {
    const gonder = () => {
      if (is.mesgul || bekle.bekliyor) return;
      if (!sifre) return is.uyar('Şifrenizi yazın.');
      is.calistir(() => servis.yedekKodAl(oturum, sifre), (s) => {
        setSifre('');
        if (s.tur === 'tamam') setAdim({ kod: s.kod });
        else if (s.tur === 'bekle') bekle.basla(s.bekleme);
        else is.uyar('Şifre uymadı. Bir daha bakar mısınız?');
      });
    };
    return (
      <Ekran key="sifre" baslik="Önce şifrenizi yazın" metin="Kodu yalnız hesabın sahibi görsün diye soruyoruz." uyari={beklemeUyarisi ?? is.uyari} sayim={bekle.sayim}>
        <form noValidate onSubmit={(e) => { e.preventDefault(); gonder(); }}>
          <SifreAlani deger={sifre} yaz={(v) => { setSifre(v); is.temizle(); }} />
          <div className="dugmeler">
            <Dugme type="submit" kapali={is.mesgul || bekle.bekliyor}>{is.mesgul ? 'Kontrol ediyoruz…' : 'Kodu göster'}</Dugme>
            <Bag onClick={ozete}>Şimdi değil</Bag>
          </div>
        </form>
      </Ekran>
    );
  }
  return (
    <Ekran key="soru" baslik={varMi ? 'Yeni yedek kod alın' : 'Yedek kod ister misiniz?'} metin={varMi ? 'Yenisini alınca eski kodunuz geçersiz olur.' : 'Şifrenizi unutursanız koçunuzu beklemeden yenilersiniz.'}>
      <Kutu baslik="Yalnız sizin baktığınız bir yere yazın">Buzdolabı ya da ortak bir defter olmasın.</Kutu>
      <Kutu baslik="Kimse bu kodu istemez">Koçunuz ve kurumunuz dahil. İsteyen olursa vermeyin.</Kutu>
      {!varMi && <Kutu baslik="Şimdi almazsanız">Hesabım bölümünden, şifrenizi yazarak sonra da alırsınız.</Kutu>}
      <Dugme onClick={() => setAdim('sifre')}>Kodu al</Dugme>
      <Dugme bos onClick={ozete}>Şimdi değil</Dugme>
    </Ekran>
  );
}

const Hesabim = ({ oturum, h }: { oturum: Oturum; h: VeliHesabi }) => (
  <Ekran baslik="Hesabım" geri={ozete}>
    <p className="kullanici">Kullanıcı adınız: <strong>{oturum.kullaniciAdi}</strong></p>
    <Kutu baslik="Yedek kod">{h.kisitli ? 'Kurumunuz sizi arayınca alabilirsiniz.' : h.yedek ? 'Yedek kodunuz var. Kaybettiyseniz yenisini alın.' : 'Yok. Alırsanız şifrenizi unutunca koçunuzu beklemezsiniz.'}</Kutu>
    {h.kisitli ? <Dugme onClick={() => yerineGit(h.sayi || h.bildirdi ? 'arama' : 'sifre-yenilendi')}>{h.sayi ? 'Sayımı göster' : 'Yazışmayı ve randevuyu aç'}</Dugme> : <Dugme bos onClick={() => yerineGit('yedek-kod')}>{h.yedek ? 'Yeni yedek kod al' : 'Yedek kod al'}</Dugme>}
    <Kutu baslik="Hatırlatmalar">Haftalık özet, görüşmeniz ve koçun mesajı için.</Kutu>
    <Dugme bos onClick={() => git('hatirlatmalar')}>Hatırlatmaları ayarla</Dugme>
    <Kutu baslik="İzinleriniz">Çocuğunuzun hesabı ve haftalık yoklama için verdiğiniz izinler.</Kutu>
    <Dugme bos onClick={() => yerineGit('izinler')}>İzinlerime bak</Dugme>
    <Kutu baslik="Bilgilerimiz">Neyi, neden tuttuğumuz. Bilgilerinizi isteyebilir ya da sildirebilirsiniz.</Kutu>
    <Dugme bos onClick={() => git('bilgilerim')}>Bilgilerimize bak</Dugme>
  </Ekran>
);

/** Kısıtlı hesapta izin geri alınabilir, yenisi verilemez. */
function Izinler({ oturum, kisitli }: { oturum: Oturum; kisitli: boolean }) {
  const [liste, setListe] = useState<VeliIzni[]>();
  const [soru, setSoru] = useState<VeliIzni>();
  const is = useIslem(true);
  const oku = () => is.calistir(() => servis.veliIzinleri(oturum), setListe);
  useEffect(() => void oku(), []);
  const yaz = (c: VeliIzni, tur: 'hesap' | 'yoklama', ver: boolean) => is.calistir(() => servis.veliIzniYaz(oturum, c.id, tur, ver), (l) => { setListe(l); setSoru(undefined); });
  const geri = () => yerineGit('hesabim');

  if (!liste) return <Ekran baslik="İzinleriniz" geri={geri} uyari={is.uyari}>{is.tekrar ? <Dugme onClick={oku}>Yeniden deneyin</Dugme> : <p>Açılıyor…</p>}</Ekran>;
  if (soru)
    return (
      <Ekran key="soru" baslik={`${iyelik(soru.ad)} hesabı kapansın mı?`} metin="Onayınızı geri alınca hemen kapanır." uyari={is.uyari}>
        <Kutu baslik="Ne olur?">Çocuğunuz giriş yapamaz, koçu yeni program gönderemez.</Kutu>
        <Kutu baslik="Ne silinmez?">Programı, denemeleri ve yazışmaları durur. Silinmesini de istiyorsanız Hesabım’daki “Bilgilerimiz” bölümünden isteyin.</Kutu>
        <div className="dugmeler">
          <Dugme kapali={is.mesgul} onClick={() => yaz(soru, 'hesap', false)}>Evet, onayımı geri al</Dugme>
          <Dugme bos onClick={() => { is.temizle(); setSoru(undefined); }}>Vazgeç</Dugme>
        </div>
      </Ekran>
    );
  const ver = (c: VeliIzni, tur: 'hesap' | 'yoklama', yazi: string) => !kisitli && <Dugme bos kapali={is.mesgul} onClick={() => yaz(c, tur, true)}>{yazi}</Dugme>;
  return (
    <Ekran key="liste" baslik="İzinleriniz" geri={geri} uyari={is.uyari}>
      {!liste.length && <p>Sizin onayınızı bekleyen ya da onayınızla açılmış bir hesap yok.</p>}
      {kisitli && liste.length > 0 && <Kutu baslik="Şimdilik yeni izin veremezsiniz">Kurumunuz sizi arayınca açılır. Verdiğiniz izni şimdi de geri alabilirsiniz.</Kutu>}
      {liste.map((c) => (
        <section key={c.id} className="izin" aria-label={c.ad}>
          <h2>{c.ad}</h2>
          <h3>Hesap</h3>
          <p>{!c.hesap ? 'Onayınızı geri aldınız. Hesap kapalı.' : c.kapali ? 'Onayınız var. Hesap kapalı, kurumunuz yeniden açabilir.' : 'Onayınız var, hesap açık.'}</p>
          {c.hesap ? <Bag onClick={() => { is.temizle(); setSoru(c); }}>Onayımı geri al</Bag> : ver(c, 'hesap', 'Yeniden onaylıyorum')}
          <h3>Haftalık yoklama</h3>
          <p>{c.yoklama ? 'İzniniz var.' : 'İzniniz yok, çocuğunuza sorulmaz.'} {YOKLAMA_IZNI}</p>
          {c.yoklama ? <Bag onClick={() => yaz(c, 'yoklama', false)}>İzni geri al</Bag> : c.yoklamaHazir ? ver(c, 'yoklama', 'İzin ver') : <p>İzin metni hazırlanıyor.</p>}
        </section>
      ))}
    </Ekran>
  );
}

/** Özetin en üstünde durur. */
export function KisitKarti() {
  const h = useVeliHesabi();
  if (!h?.kisitli) return null;
  return (
    <section className="kisit">
      <h2>{h.sayi ? `Kurumunuz arayacak. Sayınız: ${h.sayi}` : h.bildirdi ? 'Kurumunuz sizi arayacak' : 'Yazışma ve randevu kapalı'}</h2>
      <p>{h.sayi ? 'Aradıklarında okuyun, başka kimseye söylemeyin.' : h.bildirdi ? 'Şifreyi siz değiştirmediğinizi bildirdiniz. O zamana kadar yazışma ve randevu kapalı.' : 'Kurumunuz sizi bir kez arayınca açılır.'}</p>
      {!h.bildirdi && <Dugme bos onClick={() => git(h.sayi ? 'arama' : 'sifre-yenilendi')}>{h.sayi ? 'Ayrıntı' : 'Beni arayın'}</Dugme>}
    </section>
  );
}

const Kapali = ({ h, bolum }: { h: VeliHesabi; bolum: 2 | 3 }) => (
  <div className="koc veli">
    <main>
      <div className="sutun">
        <header><h1>{bolum === 2 ? 'Mesajlar' : 'Randevu'}</h1></header>
        <section className="bilgi">
          <h2>{bolum === 2 ? 'Yazışma' : 'Randevu'} şimdilik kapalı.</h2>
          <p>Şifreniz yeni yenilendi. Kurumunuz sizi bir kez arayınca açılır. Acil bir şey varsa koçunuza WhatsApp'tan yazabilirsiniz.</p>
          <Dugme onClick={() => git(h.sayi || h.bildirdi ? 'arama' : 'sifre-yenilendi')}>{h.sayi ? 'Sayımı göster' : h.bildirdi ? 'Ayrıntı' : 'Beni arayın'}</Dugme>
        </section>
      </div>
    </main>
    <VeliMenusu bolum={bolum} ac={(i) => (i === 0 ? ozete() : git(['', 'denemeler', 'mesajlar', 'randevu'][i]))} />
  </div>
);
