import { useMemo, useState } from 'react';
import { gecici } from '../ortak/depo';
import { useKurulum } from '../ortak/kurulum';
import { cikisOku, cikisSil, oturumAc } from '../ortak/oturum';
import { Bag, Dugme, Ekran, HazirMesaj, Kutu, useBildirim, useIslem } from '../ortak/parcalar';
import { DENEME, servis, type Cihaz, type KodKurulumu, type Rol, type YenilemeYolu } from '../servis';
import { Alan, cihazEksik, CihazSorusu, KodAlani, SifreAlani } from './alanlar';
import { useBekleme } from './bekleme';
import { SifreDegismis, VeliSifre } from './VeliSifre';

const YARDIM_MESAJI = 'Hocam, giriş yapamıyorum. Yardım eder misiniz?';
/** Yönetici de koç girişini kullanır, hesabın türünü sunucu bilir. */
type GirisTuru = Exclude<Rol, 'yonetici'>;
const BASLIK: Record<GirisTuru, string> = { ogrenci: 'Giriş yap', veli: 'Veli girişi', koc: 'Koç girişi' };
const ROL_ADI: Record<GirisTuru, string> = { ogrenci: 'Öğrenci girişi', veli: 'Veli girişi', koc: 'Koç girişi' };

type Adim = { ekran: 'sifre' } | { ekran: 'kod'; islem: string; kur?: KodKurulumu } | { ekran: 'yardim' } | { ekran: 'istekAlindi' } | { ekran: 'degismis'; an: string; yol?: YenilemeYolu; islem: string; ogrenci?: boolean };

export function Giris() {
  const [adim, setAdim] = useState<Adim>(() => {
    const c = cikisOku();
    return c ? { ekran: 'degismis', ...c } : { ekran: 'sifre' };
  });
  // Az önce şifresini belirleyen koç, adı yazılı gelir.
  const [yeniKoc] = useState(() => gecici.oku<string>('giris-koc'));
  const [rol, setRol] = useState<GirisTuru>(yeniKoc ? 'koc' : adim.ekran === 'degismis' && !adim.ogrenci ? 'veli' : 'ogrenci');
  const [ad, setAd] = useState(yeniKoc ?? '');
  const donus = () => setAdim({ ekran: 'sifre' });

  if (adim.ekran === 'kod') return <KocKodu islem={adim.islem} kur={adim.kur} yardim={() => setAdim({ ekran: 'yardim' })} />;
  if (adim.ekran === 'degismis') {
    const git = (ekran: 'sifre' | 'yardim') => () => { cikisSil(); setAdim({ ekran }); };
    return <SifreDegismis siz={rol !== 'ogrenci'} an={adim.an} yol={adim.yol} islem={adim.islem} girisYap={git('sifre')} unuttum={git('yardim')} />;
  }
  if (adim.ekran === 'yardim' && rol === 'veli') return <VeliSifre ad={ad} donus={donus} />;
  if (adim.ekran === 'yardim' && rol === 'koc')
    return (
      <Ekran baslik="Yöneticinize ulaşın" metin="Koç hesabının girişini yalnız yönetici yeniler.">
        <Dugme bos onClick={donus}>Girişe dön</Dugme>
      </Ekran>
    );
  if (adim.ekran === 'yardim') return <Yardim ad={ad} setAd={setAd} donus={donus} tamam={() => setAdim({ ekran: 'istekAlindi' })} />;
  if (adim.ekran === 'istekAlindi') return <IstekAlindi donus={donus} />;
  return (
    <SifreAdimi
      // Giriş türü değişince yazılanlar ve süren deneme silinir.
      key={rol}
      rol={rol}
      setRol={(r) => { setAd(''); setRol(r); }}
      ad={ad}
      setAd={setAd}
      yardim={() => setAdim({ ekran: 'yardim' })}
      eski={(an, islem) => setAdim({ ekran: 'degismis', an, islem })}
      kodaGec={(islem, kur) => { setRol('koc'); setAdim({ ekran: 'kod', islem, kur }); }}
    />
  );
}

function SifreAdimi({ rol, setRol, ad, setAd, yardim, eski, kodaGec }: {
  rol: GirisTuru;
  setRol: (r: GirisTuru) => void;
  ad: string;
  setAd: (v: string) => void;
  yardim: () => void;
  eski: (an: string, islem: string) => void;
  kodaGec: (islem: string, kur?: KodKurulumu) => void;
}) {
  const kur = useKurulum();
  const siz = rol !== 'ogrenci';
  const [sifre, setSifre] = useState('');
  const [cihaz, setCihaz] = useState<Cihaz | ''>('');
  const is = useIslem(siz);
  const ara = useBekleme('sifre', siz);
  const araUyarisi = useMemo(() => (ara.uyari ? { metin: ara.uyari } : null), [ara.uyari]);

  function gonder() {
    if (is.mesgul || ara.bekliyor) return;
    if (!ad.trim() || !sifre) return is.uyar(siz ? 'Kullanıcı adınızı ve şifrenizi yazın.' : 'Kullanıcı adını ve şifreni yaz.');
    if (rol !== 'koc' && !cihaz) return is.uyar(cihazEksik(siz));
    is.calistir(
      () => servis.girisYap(ad, sifre),
      (s) => {
        // İkinci adımı seçilen giriş türü değil, hesabın kendisi belirler.
        if (s.tur === 'kod') kodaGec(s.islem, s.kur);
        else if (s.tur === 'eski') eski(s.an, s.islem);
        else if (s.tur === 'bekle') ara.basla(s.bekleme);
        else if (s.tur === 'uymadi') is.uyar(`Kullanıcı adı veya şifre uymadı. Şifreyi göster'e dokunup bir daha ${siz ? 'bakın' : 'bak'}.`);
        else oturumAc(s.hesap, cihaz || 'ortak');
      },
    );
  }

  return (
    <Ekran adim={rol === 'koc' ? 'Adım 1 / 2' : ''} baslik={BASLIK[rol]} uyari={araUyarisi ?? is.uyari} sayim={ara.sayim}>
      <form noValidate onSubmit={(e) => { e.preventDefault(); gonder(); }}>
        <Alan id="ad" name="username" ad="Kullanıcı adı" autoComplete="username" deger={ad} yaz={(v) => { setAd(v); is.temizle(); }} />
        <SifreAlani deger={sifre} yaz={(v) => { setSifre(v); is.temizle(); }} />
        {rol !== 'koc' && <CihazSorusu siz={siz} deger={cihaz} sec={(c) => { setCihaz(c); is.temizle(); }} />}
        <div className="dugmeler">
          <Dugme type="submit" kapali={is.mesgul || ara.bekliyor}>
            {is.mesgul ? 'Kontrol ediyoruz…' : is.tekrar ? 'Yeniden dene' : rol === 'koc' ? 'Devam et' : 'Giriş yap'}
          </Dugme>
          <Bag onClick={yardim}>Giriş yapamıyorum</Bag>
        </div>
      </form>
      {!ara.bekliyor && (
        <div className="roller">
          {/* Yalnız telefon yüklemeye izin verince çıkar, yüklüyse görünmez. */}
          {kur && <button type="button" onClick={kur}>Telefona yükle</button>}
          {(Object.keys(ROL_ADI) as GirisTuru[]).filter((r) => r !== rol).map((r) => (
            <button type="button" key={r} onClick={() => setRol(r)}>{ROL_ADI[r]}</button>
          ))}
          {rol !== 'koc' && <button type="button" onClick={() => (location.hash = '/tanitim')}>Koçluk hakkında bilgi al</button>}
          {rol !== 'koc' && <button type="button" onClick={() => (location.hash = rol === 'veli' ? '/bilgilendirme' : '/bilgilendirme/ogrenci')}>{siz ? 'Bilgilerinizi nasıl kullanıyoruz?' : 'Bilgilerini nasıl kullanıyoruz?'}</button>}
          {DENEME && <button type="button" onClick={() => (location.hash = '/deneme')}>Örnek hesaplar</button>}
        </div>
      )}
    </Ekran>
  );
}

function KocKodu({ islem, kur, yardim }: { islem: string; kur?: KodKurulumu; yardim: () => void }) {
  const [kod, setKod] = useState('');
  const is = useIslem(true);
  const ara = useBekleme('kod', true);
  const araUyarisi = useMemo(() => (ara.uyari ? { metin: ara.uyari } : null), [ara.uyari]);

  function gonder() {
    if (is.mesgul || ara.bekliyor) return;
    if (kod.length < 6) return is.uyar('Kod 6 haneli olmalı.');
    is.calistir(
      () => servis.kodDogrula(islem, kod),
      (s) => {
        if (s.tur === 'bekle') ara.basla(s.bekleme);
        else if (s.tur === 'uymadi') is.uyar('Kod uymadı. Uygulamadaki yeni kodu yazın.');
        else oturumAc(s.hesap, 'ortak');
      },
    );
  }

  return (
    <Ekran
      adim="Adım 2 / 2"
      baslik={kur ? 'Doğrulama uygulamasını kurun' : 'Kodu yazın'}
      metin={kur
        ? 'Telefonunuza Google Authenticator gibi bir uygulama kurun. Bundan sonra her girişte oradaki kodu yazarsınız.'
        : 'Doğrulama uygulamanızdaki 6 haneli kod. Her girişte sorulur, çünkü bu hesap bütün öğrencilerinizi açar.'}
      uyari={araUyarisi ?? is.uyari}
      sayim={ara.sayim}
    >
      <form noValidate onSubmit={(e) => { e.preventDefault(); gonder(); }}>
        {kur && (
          <>
            <Kutu baslik="1. Hesabı uygulamaya ekleyin">
              Uygulamada artıya dokunup bu resmi okutun.
              <img className="karekod" src={kur.resim} alt="Doğrulama uygulaması için karekod" />
              Uygulama bu telefondaysa <a href={kur.adres}>uygulamada açın</a> ya da bu anahtarı yazın:
              <code className="anahtar">{kur.anahtar.match(/.{1,4}/g)!.join(' ')}</code>
            </Kutu>
            <Kutu baslik="2. Kodu buraya yazın">Uygulamada görünen 6 haneyi.</Kutu>
          </>
        )}
        <KodAlani deger={kod} yaz={(v) => { setKod(v); is.temizle(); }} />
        <div className="dugmeler">
          <Dugme type="submit" kapali={is.mesgul || ara.bekliyor}>{is.mesgul ? 'Kontrol ediyoruz…' : is.tekrar ? 'Yeniden dene' : 'Giriş yap'}</Dugme>
          <Bag onClick={yardim}>Telefonum yanımda değil</Bag>
        </div>
      </form>
    </Ekran>
  );
}

function Yardim({ ad, setAd, donus, tamam }: { ad: string; setAd: (v: string) => void; donus: () => void; tamam: () => void }) {
  const is = useIslem();
  const [bildirim, bildir] = useBildirim();
  function gonder() {
    if (!ad.trim()) return is.uyar('Kullanıcı adını yaz.');
    is.calistir(() => servis.yeniBaglantiIste(ad), tamam);
  }
  return (
    <Ekran
      baslik="Koçundan yeni bağlantı iste"
      metin="Koçun bağlantıyı, kurumun 6 haneli bir kod verir. İkisiyle yeni şifreni belirlersin."
      uyari={is.uyari}
      bildirim={bildirim}
    >
      <form noValidate onSubmit={(e) => { e.preventDefault(); gonder(); }}>
        <Alan id="ad" ad="Kullanıcı adı" autoComplete="username" deger={ad} yaz={(v) => { setAd(v); is.temizle(); }} />
        <div className="dugmeler">
          <Dugme type="submit" kapali={is.mesgul}>{is.mesgul ? 'Gönderiyoruz…' : is.tekrar ? 'Yeniden dene' : 'İstek gönder'}</Dugme>
          <Bag onClick={donus}>Girişe dön</Bag>
        </div>
      </form>
      <HazirMesaj
        bildir={bildir}
        mesaj={YARDIM_MESAJI}
        ust="Kullanıcı adını unuttuysan ya da acelen varsa koçuna yaz:"
      />
    </Ekran>
  );
}

function IstekAlindi({ donus }: { donus: () => void }) {
  const [bildirim, bildir] = useBildirim();
  return (
    <Ekran
      baslik="İstek alındı"
      metin="Kullanıcı adı doğruysa isteğin koçuna iletildi."
      bildirim={bildirim}
    >
      <Kutu baslik="Ne zaman yanıt gelir?">Hafta içi 24 saat içinde. Yeniden istemene gerek yok.</Kutu>
      <Kutu baslik="Bağlantı nereye gelir?">Koçunda kayıtlı numarana.</Kutu>
      <Kutu baslik="Kodu kim verir?">Kurumun. Yüz yüze ya da velinin telefonundan söyler. Koçun bu kodu bilmez.</Kutu>
      <Dugme bos onClick={donus}>Girişe dön</Dugme>
      <HazirMesaj bildir={bildir} mesaj={YARDIM_MESAJI} ust="Acelen varsa koçuna yaz:" />
    </Ekran>
  );
}
