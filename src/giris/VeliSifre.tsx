import { useMemo, useState } from 'react';
import { kullaniciAdiDuzelt } from '../ortak/metin';
import { Bag, Dugme, Ekran, HazirMesaj, kopyala, Kutu, useBildirim, useIslem } from '../ortak/parcalar';
import { kisaTarih, bugunTarihi, saatYaz } from '../ortak/tarih';
import { bulunma, saatte } from '../ortak/metin';
import { yerineGit } from '../ortak/yol';
import { servis, type DavetDurumu, type YenilemeYolu } from '../servis';
import { Alan } from './alanlar';
import { useBekleme } from './bekleme';
import { YEDEK_BOY, YOL_ADI, yedekYaz } from './guvenlik';
import { YeniSifre } from './YeniSifre';

const AD_MESAJI = 'Hocam, veli hesabımın kullanıcı adını unuttum. Buradan yazar mısınız?';
const girise = () => yerineGit('');
const yeniIste = () => yerineGit('sifre-yenile');

/** Şifresini unutan veli: yedek kodla kendisi yeniler, kodu yoksa koçtan bağlantı ister. */
export function VeliSifre({ ad: ilk = '', donus }: { ad?: string; donus: () => void }) {
  const [adim, setAdim] = useState<{ ekran: 'yenile' | 'istendi' } | { ekran: 'sifre'; islem: string }>({ ekran: 'yenile' });
  const [ad, setAd] = useState(ilk);
  const [kod, setKod] = useState('');
  const [bildirim, bildir] = useBildirim();
  const is = useIslem(true);
  const ara = useBekleme('yedek', true);
  const araUyarisi = useMemo(() => (ara.uyari && kod ? { metin: ara.uyari } : null), [ara.uyari, kod]);

  if (adim.ekran === 'sifre')
    return <YeniSifre kullaniciAdi={kullaniciAdiDuzelt(ad)} kaydet={(sifre) => servis.sifreYenile({ islem: adim.islem }, sifre)} />;

  if (adim.ekran === 'istendi')
    return (
      <Ekran key="istendi" baslik="İstek alındı" metin="Kullanıcı adı doğruysa isteğiniz koçunuza iletildi.">
        <Kutu baslik="Ne zaman gelir?">Hafta içi 24 saat içinde. Hafta sonu istediyseniz pazartesiye kalabilir.</Kutu>
        <Kutu baslik="Nereden gelir?">WhatsApp'tan, kayıtlı numaranıza.</Kutu>
        <Kutu baslik="Hâlâ açık bir cihazınız varsa">Siteyi orada açın. İsteği hesabın sahibi yanıtlasın.</Kutu>
        <Kutu baslik="Eski şifrenizi hatırlarsanız">Yenisini kaydedene kadar onunla girebilirsiniz.</Kutu>
        <Dugme bos onClick={donus}>Girişe dön</Dugme>
      </Ekran>
    );

  const bekliyor = ara.bekliyor && !!kod;
  function gonder() {
    if (is.mesgul || bekliyor) return;
    if (!ad.trim()) return is.uyar('Kullanıcı adınızı yazın.');
    if (!kod) return void is.calistir(() => servis.yeniBaglantiIste(ad), () => setAdim({ ekran: 'istendi' }));
    if (kod.length < YEDEK_BOY) return is.uyar('Yedek kod 12 karakterdir. Kodunuz yoksa boş bırakın.');
    is.calistir(() => servis.yedekKodGir(ad, kod), (s) => {
      if (s.tur === 'tamam') setAdim({ ekran: 'sifre', islem: s.islem });
      else if (s.tur === 'bekle') ara.basla(s.bekleme);
      else is.uyar('Kullanıcı adı veya kod uymadı. Bir daha bakar mısınız? Kodu boş bırakıp bağlantı da isteyebilirsiniz.');
    });
  }
  return (
    <Ekran key="yenile" baslik="Şifrenizi yenileyin" metin="Yedek kodunuz varsa hemen yenilersiniz. Yoksa koçunuzdan bağlantı isteriz." uyari={araUyarisi ?? is.uyari} sayim={bekliyor ? ara.sayim : undefined} bildirim={bildirim}>
      <form noValidate onSubmit={(e) => { e.preventDefault(); gonder(); }}>
        <Alan id="ad" name="username" ad="Kullanıcı adı" autoComplete="username" deger={ad} yaz={(v) => { setAd(v); is.temizle(); }} />
        <Alan id="yedek" ad="Yedek kod (varsa)" className="yedek" autoCapitalize="characters" autoComplete="off" maxLength={YEDEK_BOY + 4} aria-describedby="yedek-not" deger={kod} yaz={(v) => { setKod(yedekYaz(v)); is.temizle(); }} />
        <p className="not" id="yedek-not">Kodunuz yoksa boş bırakın.</p>
        <div className="dugmeler">
          <Dugme type="submit" kapali={is.mesgul || bekliyor}>{is.mesgul ? 'Kontrol ediyoruz…' : is.tekrar ? 'Yeniden dene' : kod ? 'Kodla devam et' : 'Bağlantı iste'}</Dugme>
          {bekliyor ? <Bag onClick={() => setKod('')}>Kodu sil, bağlantı iste</Bag> : <Bag onClick={donus}>Girişe dön</Bag>}
        </div>
      </form>
      <HazirMesaj siz bildir={bildir} mesaj={AD_MESAJI} ust="Kullanıcı adınızı unuttuysanız koçunuza yazın:" />
    </Ekran>
  );
}

/** Koçun ya da kurumun gönderdiği yenileme bağlantısı. */
export function VeliBaglantisi({ davet, durum }: { davet: string; durum: DavetDurumu['durum'] }) {
  const [ekran, setEkran] = useState<DavetDurumu['durum'] | 'sonra' | 'sifre' | 'bildirildi'>(durum);
  const [uymadi, setUymadi] = useState(false);
  const [bildirim, bildir] = useBildirim();
  const is = useIslem(true);

  switch (ekran) {
    case 'gecerli':
      return (
        <Ekran key="gecerli" adim="Adım 1 / 2" baslik="Bu adım hesabın sahibi için" metin="Yardım ediyorsanız telefonu şimdi ona verin. Şifreyi kendisi yazsın." bildirim={bildirim}>
          <Kutu baslik="WhatsApp'ın içindeyseniz">Bağlantıyı kopyalayın, Chrome'u ya da Safari'yi açıp üstteki adres kutusuna yapıştırın. Yoksa telefonunuz sizi hatırlamaz.</Kutu>
          <Kutu baslik="Bağlantı size ait değilse">Sayfayı kapatın, bir şey değişmez.</Kutu>
          <div className="dugmeler">
            <Dugme onClick={() => setEkran('sifre')}>Devam et</Dugme>
            <Dugme bos onClick={() => kopyala(location.href).then((oldu) => bildir(oldu ? "Bağlantı kopyalandı. Şimdi Chrome'u ya da Safari'yi açın." : 'Kopyalanamadı. Mesajdaki bağlantıya basılı tutup kopyalayın.'))}>Bağlantıyı kopyala</Dugme>
            <Bag onClick={() => setEkran('sonra')}>Sonra devam edeceğim</Bag>
          </div>
        </Ekran>
      );
    case 'sonra':
      return (
        <Ekran key="sonra" baslik="Bağlantınız duruyor" metin="Gönderildikten sonra 72 saat çalışır. Aynı bağlantıyı yeniden açmanız yeterli.">
          <Dugme bos onClick={() => setEkran('gecerli')}>Şimdi devam et</Dugme>
        </Ekran>
      );
    case 'sifre':
      return (
        <YeniSifre
          adim="Adım 2 / 2"
          bildirim={bildirim}
          kaydet={async (sifre, ad) => {
            const s = await servis.davetDogrula(davet, ad);
            if (s.tur === 'tamam') return servis.sifreBelirle(davet, sifre);
            setUymadi(true);
            // Velinin yenilemesinde kurum kodu istenmez.
            if (s.tur === 'uymadi') return `Kullanıcı adı uyuşmadı. ${s.kalan} deneme kaldı. Unuttuysanız durun, koçunuza sorun. Bağlantınız duruyor.`;
            setEkran('kapali');
            return null;
          }}
        >
          {uymadi && <HazirMesaj siz bildir={bildir} mesaj={AD_MESAJI} ust="Koçunuza yazabilirsiniz:" />}
        </YeniSifre>
      );
    case 'dolmus': case 'kapali':
      return (
        <Ekran key="kapali" baslik={ekran === 'dolmus' ? 'Bu bağlantının süresi dolmuş' : 'Bu bağlantı artık çalışmıyor'} metin={ekran === 'dolmus' ? 'Bağlantılar 72 saat çalışır. Şifreniz değişmedi.' : 'Bu bağlantıyla şifre değiştirilmedi.'}>
          <div className="dugmeler">
            <Dugme onClick={yeniIste}>Yeni bağlantı iste</Dugme>
            <Bag onClick={girise}>Girişe dön</Bag>
          </div>
        </Ekran>
      );
    case 'kullanilmis':
      return (
        <Ekran key="kullanilmis" baslik="Bu bağlantıyla şifre belirlenmiş" metin="Siz belirlediyseniz giriş yapın." uyari={is.uyari}>
          <Dugme onClick={girise}>Giriş yap</Dugme>
          <Dugme bos kapali={is.mesgul} onClick={() => is.calistir(() => servis.sifreBildir({ davet }), () => setEkran('bildirildi'))}>Ben belirlemedim</Dugme>
        </Ekran>
      );
    case 'bildirildi': return <Bildirildi donus={girise} />;
  }
}

/** Eski şifre yazılınca ya da başka yerden değişen şifre oturumu kapatınca. */
export function SifreDegismis({ siz, an, yol, islem, girisYap, unuttum }: { siz: boolean; an: string; yol?: YenilemeYolu; islem: string; girisYap: () => void; unuttum: () => void }) {
  const [bildirildi, setBildirildi] = useState(false);
  const is = useIslem(siz);
  if (bildirildi) return siz ? <Bildirildi donus={girisYap} /> : <OgrenciBildirdi donus={girisYap} />;
  const gun = bugunTarihi(new Date(an));
  const zaman = gun === bugunTarihi() ? `Bugün ${saatte(saatYaz(new Date(an)))}` : bulunma(kisaTarih(gun));
  return (
    <Ekran
      baslik={`${siz ? 'Şifreniz' : 'Şifren'} ${yol ? 'değişti' : 'değişmiş'}`}
      metin={yol ? `${zaman}, ${YOL_ADI[yol]}. Bu yüzden buradan çıkış yaptık.` : `Bu şifre ${zaman[0].toLocaleLowerCase('tr')}${zaman.slice(1)} değişti. ${siz ? 'Yeni şifrenizle girin.' : 'Yeni şifrenle gir.'}`}
      uyari={is.uyari}
    >
      {siz
        ? <Kutu baslik="Siz değiştirmediyseniz bildirin">Kurumunuz sizi kayıtlı numaranızdan arar. Koçunuza haber gitmez.</Kutu>
        : <Kutu baslik="Sen değiştirmediysen bildir">Kurumun seni ya da velini arar. Koçuna haber gitmez.</Kutu>}
      <div className="dugmeler">
        <Dugme onClick={girisYap}>Yeni şifremle gir</Dugme>
        <Dugme bos kapali={is.mesgul} onClick={() => is.calistir(() => servis.sifreBildir({ islem }), () => setBildirildi(true))}>Ben değiştirmedim</Dugme>
        <Bag onClick={unuttum}>Yeni şifremi unuttum</Bag>
      </div>
    </Ekran>
  );
}

const OgrenciBildirdi = ({ donus }: { donus: () => void }) => (
  <Ekran key="bildirildi" baslik="Kurumuna haber verdik" metin="Hafta içi 24 saat içinde seni ya da velini arayacak.">
    <Kutu baslik="Aradıklarında">Değişen şifreyi iptal eder, sana yeni bağlantı göndeririz. Şifren sorulmaz.</Kutu>
    <Dugme bos onClick={donus}>Girişe dön</Dugme>
  </Ekran>
);

const Bildirildi = ({ donus }: { donus: () => void }) => (
  <Ekran key="bildirildi" baslik="Hesabı korumaya aldık" metin="Kurumunuz hafta içi 24 saat içinde kayıtlı numaranızdan arayacak.">
    <Kutu baslik="Şu an kapalı">Koçla yazışma ve randevu.</Kutu>
    <Kutu baslik="Sizi arayınca">Değişen şifreyi iptal eder, size yeni bağlantı göndeririz. Şifreniz sorulmaz.</Kutu>
    <Dugme bos onClick={donus}>Girişe dön</Dugme>
  </Ekran>
);
