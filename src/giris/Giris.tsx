import { useMemo, useState } from 'react';
import { oturumAc } from '../ortak/oturum';
import { Bag, Dugme, Ekran, HazirMesaj, Kutu, useBildirim, useIslem } from '../ortak/parcalar';
import { DENEME, servis, type Cihaz, type Rol } from '../servis';
import { Alan, cihazEksik, CihazSorusu, KodAlani, SifreAlani } from './alanlar';
import { useBekleme } from './bekleme';

const YARDIM_MESAJI = 'Hocam, giriş yapamıyorum. Yardım eder misiniz?';
/** Yönetici de koç girişini kullanır, hesabın türünü sunucu bilir. */
type GirisTuru = Exclude<Rol, 'yonetici'>;
const BASLIK: Record<GirisTuru, string> = { ogrenci: 'Giriş yap', veli: 'Veli girişi', koc: 'Koç girişi' };
const ROL_ADI: Record<GirisTuru, string> = { ogrenci: 'Öğrenci girişi', veli: 'Veli girişi', koc: 'Koç girişi' };

type Adim = { ekran: 'sifre' } | { ekran: 'kod'; islem: string } | { ekran: 'yardim' } | { ekran: 'istekAlindi' };

export function Giris() {
  const [adim, setAdim] = useState<Adim>({ ekran: 'sifre' });
  const [rol, setRol] = useState<GirisTuru>('ogrenci');
  const [ad, setAd] = useState('');
  const donus = () => setAdim({ ekran: 'sifre' });

  if (adim.ekran === 'kod') return <KocKodu islem={adim.islem} yardim={() => setAdim({ ekran: 'yardim' })} />;
  if (adim.ekran === 'yardim' && rol === 'koc')
    return (
      <Ekran baslik="Yöneticinize ulaşın" metin="Koç hesabının girişini yalnız yönetici yeniler.">
        <Dugme bos onClick={donus}>Girişe dön</Dugme>
      </Ekran>
    );
  if (adim.ekran === 'yardim') return <Yardim siz={rol === 'veli'} ad={ad} setAd={setAd} donus={donus} tamam={() => setAdim({ ekran: 'istekAlindi' })} />;
  if (adim.ekran === 'istekAlindi') return <IstekAlindi siz={rol === 'veli'} donus={donus} />;
  return (
    <SifreAdimi
      // Giriş türü değişince yazılanlar ve süren deneme silinir.
      key={rol}
      rol={rol}
      setRol={(r) => { setAd(''); setRol(r); }}
      ad={ad}
      setAd={setAd}
      yardim={() => setAdim({ ekran: 'yardim' })}
      kodaGec={(islem) => { setRol('koc'); setAdim({ ekran: 'kod', islem }); }}
    />
  );
}

function SifreAdimi({ rol, setRol, ad, setAd, yardim, kodaGec }: {
  rol: GirisTuru;
  setRol: (r: GirisTuru) => void;
  ad: string;
  setAd: (v: string) => void;
  yardim: () => void;
  kodaGec: (islem: string) => void;
}) {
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
        if (s.tur === 'kod') kodaGec(s.islem);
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
          {(Object.keys(ROL_ADI) as GirisTuru[]).filter((r) => r !== rol).map((r) => (
            <button type="button" key={r} onClick={() => setRol(r)}>{ROL_ADI[r]}</button>
          ))}
          {rol !== 'koc' && <button type="button" onClick={() => (location.hash = '/tanitim')}>Koçluk hakkında bilgi al</button>}
          {DENEME && <button type="button" onClick={() => (location.hash = '/deneme')}>Örnek hesaplar</button>}
        </div>
      )}
    </Ekran>
  );
}

function KocKodu({ islem, yardim }: { islem: string; yardim: () => void }) {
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
      baslik="Kodu yazın"
      metin="Doğrulama uygulamanızdaki 6 haneli kod. Her girişte sorulur, çünkü bu hesap bütün öğrencilerinizi açar."
      uyari={araUyarisi ?? is.uyari}
      sayim={ara.sayim}
    >
      <form noValidate onSubmit={(e) => { e.preventDefault(); gonder(); }}>
        <KodAlani deger={kod} yaz={(v) => { setKod(v); is.temizle(); }} />
        <div className="dugmeler">
          <Dugme type="submit" kapali={is.mesgul || ara.bekliyor}>{is.mesgul ? 'Kontrol ediyoruz…' : is.tekrar ? 'Yeniden dene' : 'Giriş yap'}</Dugme>
          <Bag onClick={yardim}>Telefonum yanımda değil</Bag>
        </div>
      </form>
    </Ekran>
  );
}

function Yardim({ siz, ad, setAd, donus, tamam }: { siz: boolean; ad: string; setAd: (v: string) => void; donus: () => void; tamam: () => void }) {
  const is = useIslem(siz);
  const [bildirim, bildir] = useBildirim();
  function gonder() {
    if (!ad.trim()) return is.uyar(siz ? 'Kullanıcı adınızı yazın.' : 'Kullanıcı adını yaz.');
    is.calistir(() => servis.yeniBaglantiIste(ad), tamam);
  }
  return (
    <Ekran
      baslik={siz ? 'Koçtan yeni bağlantı isteyin' : 'Koçundan yeni bağlantı iste'}
      metin={siz ? 'Yeni bağlantıyla şifrenizi yeniden belirlersiniz.' : 'Yeni bağlantıyla şifreni yeniden belirlersin.'}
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
        siz={siz}
        bildir={bildir}
        mesaj={YARDIM_MESAJI}
        ust={siz ? 'Kullanıcı adınızı unuttuysanız ya da aceleniz varsa koça yazın:' : 'Kullanıcı adını unuttuysan ya da acelen varsa koçuna yaz:'}
      />
    </Ekran>
  );
}

function IstekAlindi({ siz, donus }: { siz: boolean; donus: () => void }) {
  const [bildirim, bildir] = useBildirim();
  return (
    <Ekran
      baslik="İstek alındı"
      metin={siz ? 'Kullanıcı adı doğruysa isteğiniz koça iletildi.' : 'Kullanıcı adı doğruysa isteğin koçuna iletildi.'}
      bildirim={bildirim}
    >
      <Kutu baslik="Ne zaman yanıt gelir?">Hafta içi 24 saat içinde. Yeniden {siz ? 'istemenize' : 'istemene'} gerek yok.</Kutu>
      <Kutu baslik="Bağlantı nereye gelir?">{siz ? 'Koçta kayıtlı numaranıza.' : 'Koçunda kayıtlı numarana.'}</Kutu>
      <Dugme bos onClick={donus}>Girişe dön</Dugme>
      <HazirMesaj siz={siz} bildir={bildir} mesaj={YARDIM_MESAJI} ust={siz ? 'Aceleniz varsa koça yazın:' : 'Acelen varsa koçuna yaz:'} />
    </Ekran>
  );
}
