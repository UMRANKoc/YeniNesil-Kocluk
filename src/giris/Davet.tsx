import { useEffect, useState } from 'react';
import { useKurulum } from '../ortak/kurulum';
import { EN_AZ_SIFRE, iyelik, kolayTahmin, ORNEK_SIFRE, sifreUzun, uzunluk } from '../ortak/metin';
import { oturumAc } from '../ortak/oturum';
import { Bag, Dugme, Ekran, HazirMesaj, kopyala, Kutu, useBildirim, useIslem } from '../ortak/parcalar';
import { yerineGit } from '../ortak/yol';
import { servis, type Cihaz, type DavetDurumu, type DavetTuru } from '../servis';
import { VeliBaglantisi } from './VeliSifre';
import { YOKLAMA_IZNI } from './guvenlik';
import { Alan, cihazEksik, CihazSorusu, KodAlani, SifreAlani } from './alanlar';

const BAGLANTI_MESAJI = 'Hocam, giriş bağlantım çalışmıyor. Yenisini gönderir misiniz?';

type Kimlik = { kullaniciAdi: string; ogrenciAdi: string; hitap: string };
type Adim =
  | { ekran: 'aciliyor' | 'tarayici' | 'dogrula' | 'dolmus' | 'kullanilmis' }
  | { ekran: 'kapandi'; yanlis: boolean }
  | { ekran: 'bilgi' | 'onay' | 'ret' | 'sifre'; kimlik: Kimlik }
  | { ekran: 'veliYenileme'; durum: DavetDurumu['durum'] }
  | { ekran: 'hazir' | 'kocHazir' };

/** Koçun gönderdiği tek kullanımlık bağlantı: ilk giriş, veli onayı, şifre yenileme. */
export function Davet({ davet }: { davet: string }) {
  const [tur, setTur] = useState<DavetTuru>('ogrenci');
  const [adim, setAdim] = useState<Adim>({ ekran: 'aciliyor' });
  const [bildirim, bildir] = useBildirim();
  const siz = tur === 'veli' || tur === 'koc';
  const kapandi = () => setAdim({ ekran: 'kapandi', yanlis: true });

  switch (adim.ekran) {
    case 'aciliyor':
      return (
        <Aciliyor
          davet={davet}
          tamam={(d) => {
            setTur(d.tur);
            setAdim(d.tur === 'veliYenileme' ? { ekran: 'veliYenileme', durum: d.durum } : d.durum === 'gecerli' ? { ekran: 'tarayici' } : d.durum === 'kapali' ? { ekran: 'kapandi', yanlis: true } : { ekran: d.durum });
          }}
        />
      );

    case 'veliYenileme': return <VeliBaglantisi davet={davet} durum={adim.durum} />;

    case 'tarayici':
      return (
        <Ekran
          key="tarayici"
          adim={tur === 'veli' ? 'Adım 1 / 5' : 'Adım 1 / 3'}
          baslik={siz ? 'Önce tarayıcınızda açın' : 'Önce tarayıcında aç'}
          metin={siz ? 'WhatsApp\'ın içinde kalırsanız telefonunuz sizi hatırlamaz.' : 'WhatsApp\'ın içinde kalırsan telefonun seni hatırlamaz.'}
          bildirim={bildirim}
        >
          <Kutu baslik={siz ? '1. Bağlantıyı kopyalayın' : '1. Bağlantıyı kopyala'}>Aşağıdaki düğmeyle.</Kutu>
          <Kutu baslik={siz ? '2. Chrome\'u ya da Safari\'yi açın' : '2. Chrome\'u ya da Safari\'yi aç'}>{siz ? 'İnternete girdiğiniz uygulama.' : 'İnternete girdiğin uygulama.'}</Kutu>
          <Kutu baslik={siz ? '3. Üstteki adres kutusuna yapıştırın' : '3. Üstteki adres kutusuna yapıştır'}>Bu sayfa orada yeniden açılır.</Kutu>
          <div className="dugmeler">
            <Dugme
              onClick={() =>
                kopyala(location.href).then((oldu) =>
                  bildir(oldu
                    ? siz ? 'Bağlantı kopyalandı. Şimdi Chrome\'u ya da Safari\'yi açın.' : 'Bağlantı kopyalandı. Şimdi Chrome\'u ya da Safari\'yi aç.'
                    : siz ? 'Kopyalanamadı. Mesajdaki bağlantıya basılı tutup kopyalayın.' : 'Kopyalanamadı. Mesajdaki bağlantıya basılı tutup kopyala.'),
                )
              }
            >
              Bağlantıyı kopyala
            </Dugme>
            <Dugme bos onClick={() => setAdim({ ekran: 'dogrula' })}>Zaten tarayıcıdayım</Dugme>
          </div>
        </Ekran>
      );

    case 'dogrula':
      return (
        <Dogrula
          davet={davet}
          tur={tur as Exclude<DavetTuru, 'veliYenileme'>}
          tamam={(kimlik) => setAdim({ ekran: tur === 'veli' ? 'bilgi' : 'sifre', kimlik })}
          kapandi={kapandi}
          degil={() => setAdim({ ekran: 'kapandi', yanlis: false })}
        />
      );

    case 'bilgi':
      return (
        <Ekran key="bilgi" adim="Adım 3 / 5" baslik="Neyi tutuyoruz?" bildirim={bildirim}>
          <Kutu baslik="Tutuyoruz">{iyelik(adim.kimlik.ogrenciAdi)} adı, sınıfı, hedefi, görevleri, denemeleri, koçuyla yazışması ve haftalık yoklama yanıtları.</Kutu>
          <Kutu baslik="İstemiyoruz">TC kimlik no ve adres.</Kutu>
          <div className="dugmeler">
            <Dugme onClick={() => setAdim({ ekran: 'onay', kimlik: adim.kimlik })}>Devam et</Dugme>
            <Bag onClick={() => bildir('Tam metni hukukçu onaylayınca burada açılacak.')}>Metnin tamamını oku</Bag>
          </div>
        </Ekran>
      );

    case 'onay':
      return (
        <VeliOnayi
          davet={davet}
          kimlik={adim.kimlik}
          tamam={() => setAdim({ ekran: 'sifre', kimlik: adim.kimlik })}
          ret={() => setAdim({ ekran: 'ret', kimlik: adim.kimlik })}
        />
      );

    case 'ret':
      return (
        <Ekran key="ret" baslik="Hesap açılmadı" metin="Sorunuzu koçunuza yazabilirsiniz. Bağlantınız süresi dolana dek çalışır.">
          <Dugme bos onClick={() => setAdim({ ekran: 'onay', kimlik: adim.kimlik })}>Onay adımına dön</Dugme>
        </Ekran>
      );

    case 'sifre':
      // Yenilemede "hazır" ekranı çıkmaz, doğrudan Bugün açılır.
      return <SifreBelirle davet={davet} tur={tur} kimlik={adim.kimlik} tamam={() => (tur === 'koc' ? setAdim({ ekran: 'kocHazir' }) : tur === 'yenileme' ? yerineGit('') : setAdim({ ekran: 'hazir' }))} />;

    case 'kocHazir':
      return (
        <Ekran key="kocHazir" baslik="Şifreniz hazır" metin="Şimdi koç girişinden girin. İlk girişte telefonunuza doğrulama uygulaması kurarsınız.">
          <Dugme onClick={() => yerineGit('')}>Girişe git</Dugme>
        </Ekran>
      );

    case 'hazir':
      return siz ? <VeliHazir /> : <OgrenciHazir />;

    case 'kapandi':
      return (
        <Ekran
          key="kapandi"
          baslik="Bağlantıyı kapattık"
          metin={'Koça haber verdik.' + (adim.yanlis ? '' : siz ? ' Başka bir şey yapmanıza gerek yok.' : ' Başka bir şey yapmana gerek yok.')}
          bildirim={bildirim}
        >
          {adim.yanlis && <HazirMesaj siz={siz} bildir={bildir} mesaj={BAGLANTI_MESAJI} ust={siz ? 'Bağlantı size geldiyse koçtan yenisini isteyin:' : 'Bağlantı sana geldiyse koçundan yenisini iste:'} />}
        </Ekran>
      );

    case 'dolmus':
      return (
        <Ekran key="dolmus" baslik="Bu bağlantının süresi dolmuş" metin={'Bağlantılar 72 saat çalışır. ' + (siz ? 'Koçtan yenisini isteyin.' : 'Koçundan yenisini iste.')} bildirim={bildirim}>
          <HazirMesaj siz={siz} bildir={bildir} mesaj={BAGLANTI_MESAJI} ust={siz ? 'Koça yazabilirsiniz:' : 'Koçuna yazabilirsin:'} />
        </Ekran>
      );

    case 'kullanilmis':
      return (
        <Ekran key="kullanilmis" baslik="Bu bağlantıyla şifre belirlenmiş" metin={siz ? 'Siz belirlediyseniz giriş yapın.' : 'Sen belirlediysen giriş yap.'} bildirim={bildirim}>
          <Dugme onClick={() => yerineGit('')}>Giriş yap</Dugme>
          <HazirMesaj
            siz={siz}
            bildir={bildir}
            mesaj="Hocam, giriş bağlantım kullanılmış ama şifreyi ben belirlemedim."
            ust={siz ? 'Siz değilseniz koça hemen haber verin:' : 'Sen değilsen koçuna hemen haber ver:'}
          />
        </Ekran>
      );
  }
}

function Aciliyor({ davet, tamam }: { davet: string; tamam: (d: Awaited<ReturnType<typeof servis.davetOku>>) => void }) {
  // Kimin açtığı henüz bilinmez, "siz" ile yazılır.
  const is = useIslem(true);
  const oku = () => is.calistir(() => servis.davetOku(davet), tamam);
  useEffect(() => void oku(), []);
  return (
    <Ekran baslik="Bağlantı açılıyor…" uyari={is.uyari}>
      {is.tekrar && <Dugme onClick={oku}>Yeniden dene</Dugme>}
    </Ekran>
  );
}

const KOC_ADI = { adim: 'Adım 2 / 3', baslik: 'Kullanıcı adınız', metin: 'Yöneticinizin söylediği kullanıcı adını yazın.', bos: 'Kullanıcı adınızı yazın.', uymadi: 'Kullanıcı adı uymadı. Bir daha bakar mısınız?', yok: '' };
const DOGRULA: Record<Exclude<DavetTuru, 'veliYenileme'>, { adim: string; baslik: string; metin: string; bos: string; uymadi: string; yok: string }> = {
  ogrenci: { adim: 'Adım 2 / 3', baslik: 'Hoş geldin', metin: 'Kurumunun sana söylediği 6 haneli kodu yaz.', bos: 'Kod 6 haneli olmalı.', uymadi: 'Kod uymadı. Bir daha bakar mısın?', yok: 'Kodun daha hazır değil. Kurumundan iste, sonra aynı bağlantıyı yeniden aç.' },
  yenileme: { adim: 'Adım 2 / 3', baslik: 'Yeni şifre belirle', metin: 'Kurumunun sana söylediği 6 haneli kodu yaz.', bos: 'Kod 6 haneli olmalı.', uymadi: 'Kod uymadı. Bir daha bakar mısın?', yok: 'Kodun daha hazır değil. Kurumundan iste, sonra aynı bağlantıyı yeniden aç.' },
  veli: { adim: 'Adım 2 / 5', baslik: 'Hoş geldiniz', metin: 'Kurumunuzun size söylediği 6 haneli kodu yazın.', bos: 'Kod 6 haneli olmalı.', uymadi: 'Kod uymadı. Bir daha bakar mısınız?', yok: 'Kodunuz daha hazır değil. Kurumunuz sizi arayıp söyleyecek. Sonra aynı bağlantıyı yeniden açın.' },
  koc: KOC_ADI,
};

function Dogrula({ davet, tur, tamam, kapandi, degil }: { davet: string; tur: Exclude<DavetTuru, 'veliYenileme'>; tamam: (k: Kimlik) => void; kapandi: () => void; degil: () => void }) {
  const [yazilan, setYazilan] = useState('');
  const siz = tur === 'veli' || tur === 'koc';
  const is = useIslem(siz);
  const M = DOGRULA[tur];
  const yaz = (v: string) => { setYazilan(v); is.temizle(); };

  function gonder() {
    if (tur === 'koc' ? !yazilan.trim() : yazilan.length < 6) return is.uyar(M.bos);
    is.calistir(
      () => servis.davetDogrula(davet, yazilan),
      (s) => (s.tur === 'tamam' ? tamam(s) : s.tur === 'kapandi' ? kapandi() : is.uyar(s.tur === 'kodBekliyor' ? M.yok : M.uymadi)),
    );
  }

  return (
    <Ekran adim={M.adim} baslik={M.baslik} metin={M.metin} uyari={is.uyari}>
      <form noValidate onSubmit={(e) => { e.preventDefault(); gonder(); }}>
        {tur === 'koc' ? <Alan id="ad" name="username" ad="Kullanıcı adı" autoComplete="username" deger={yazilan} yaz={yaz} /> : <KodAlani deger={yazilan} yaz={yaz} />}
        <div className="dugmeler">
          <Dugme type="submit" kapali={is.mesgul}>{is.mesgul ? 'Kontrol ediyoruz…' : is.tekrar ? 'Yeniden dene' : 'Devam et'}</Dugme>
          <Bag onClick={() => is.calistir(() => servis.davetKapat(davet), degil)}>Bu bağlantı bana ait değil</Bag>
        </div>
      </form>
      {!siz && <Kutu baslik="Kodu kimseye söyleme">Koçuna da. Koçun kodu bilmez ve sana sormaz.</Kutu>}
    </Ekran>
  );
}

function VeliOnayi({ davet, kimlik, tamam, ret }: { davet: string; kimlik: Kimlik; tamam: () => void; ret: () => void }) {
  const [onay, setOnay] = useState(false);
  const [yoklama, setYoklama] = useState(false);
  const is = useIslem(true);
  return (
    <Ekran adim="Adım 4 / 5" baslik={`${kimlik.hitap}, bu adım size ait`} metin={`Onayınız olmadan ${iyelik(kimlik.ogrenciAdi)} hesabı açılmaz.`} uyari={is.uyari}>
      <label className="secim onay">
        <input type="checkbox" checked={onay} onChange={(e) => { setOnay(e.target.checked); is.temizle(); }} />
        Velisiyim, {iyelik(kimlik.ogrenciAdi)} hesabının açılmasını onaylıyorum.
      </label>
      <label className="secim onay">
        <input type="checkbox" checked={yoklama} onChange={(e) => setYoklama(e.target.checked)} />
        Haftalık yoklamaya da izin veriyorum. (İsteğe bağlı)
      </label>
      <p className="not">{YOKLAMA_IZNI} İşaretlemezseniz hesap yine açılır. Sonra Hesabım bölümünden değiştirirsiniz.</p>
      <div className="dugmeler">
        <Dugme kapali={is.mesgul} onClick={() => (onay ? is.calistir(() => servis.veliOnayla(davet, yoklama), tamam) : is.uyar('Onaylıyorsanız önce kutuyu işaretleyin.'))}>
          {is.mesgul ? 'Kaydediyoruz…' : is.tekrar ? 'Yeniden dene' : 'Onayla'}
        </Dugme>
        <Bag onClick={ret}>Şimdi değil</Bag>
      </div>
    </Ekran>
  );
}

function SifreBelirle({ davet, tur, kimlik, tamam }: { davet: string; tur: DavetTuru; kimlik: Kimlik; tamam: () => void }) {
  const siz = tur === 'veli' || tur === 'koc';
  const [sifre, setSifre] = useState('');
  const [cihaz, setCihaz] = useState<Cihaz | ''>('');
  const is = useIslem(siz);
  const n = uzunluk(sifre);
  const eksik = EN_AZ_SIFRE - n;

  function gonder() {
    if (eksik > 0) return is.uyar(`${eksik} karakter daha gerekiyor. Bir kelime daha ${siz ? 'ekleyebilirsiniz' : 'ekleyebilirsin'}.`);
    if (sifreUzun(sifre)) return is.uyar(siz ? 'Şifre çok uzun. Bir kelime çıkarın.' : 'Şifre çok uzun. Bir kelime çıkar.');
    if (kolayTahmin(sifre)) return is.uyar(`Bu şifre kolay tahmin edilir. ${siz ? 'Kendi seçtiğiniz başka 3-4 kelime deneyin.' : 'Kendi seçtiğin başka 3-4 kelime dene.'}`);
    if (tur !== 'koc' && !cihaz) return is.uyar(cihazEksik(siz));
    is.calistir(
      () => servis.sifreBelirle(davet, sifre),
      (hesap) => {
        if (hesap) oturumAc(hesap, cihaz || 'ortak');
        tamam();
      },
    );
  }

  return (
    <Ekran
      adim={tur === 'veli' ? 'Adım 5 / 5' : 'Adım 3 / 3'}
      baslik={siz ? 'Şifrenizi belirleyin' : 'Şifreni belirle'}
      metin={siz
        ? `Aklınızda kalacak 3-4 kelime yazın. Örnek: ${ORNEK_SIFRE}. Bunu kullanmayın, kendi kelimelerinizi seçin.`
        : `Aklında kalacak 3-4 kelime yaz. Örnek: ${ORNEK_SIFRE}. Bunu kullanma, kendi kelimelerini seç.`}
      uyari={is.uyari}
    >
      <form noValidate onSubmit={(e) => { e.preventDefault(); gonder(); }}>
        <p className="kullanici">Kullanıcı {siz ? 'adınız' : 'adın'}: <strong>{kimlik.kullaniciAdi}</strong></p>
        {/* Telefonun şifre kaydetme penceresi doğru adı görsün diye. */}
        <input type="text" name="username" autoComplete="username" value={kimlik.kullaniciAdi} readOnly hidden />
        <SifreAlani
          yeni
          deger={sifre}
          yaz={(v) => { setSifre(v); is.temizle(); }}
          not={n === 0 ? `En az ${EN_AZ_SIFRE} karakter. Boşluk da sayılır.` : eksik > 0 ? `${n} karakter oldu, ${eksik} karakter daha. Boşluk da sayılır.` : `${n} karakter oldu, yeterli.`}
        />
        {tur !== 'koc' && <CihazSorusu siz={siz} deger={cihaz} sec={(c) => { setCihaz(c); is.temizle(); }} />}
        <Dugme type="submit" kapali={is.mesgul}>{is.mesgul ? 'Kaydediyoruz…' : is.tekrar ? 'Yeniden dene' : 'Şifremi kaydet'}</Dugme>
      </form>
    </Ekran>
  );
}

function OgrenciHazir() {
  const [nasil, setNasil] = useState(false);
  const kur = useKurulum();
  return (
    <Ekran baslik="Hesabın hazır" metin="Yarın kolay bulmak için siteyi ana ekranına ekle.">
      {nasil && !kur && (
        <>
          <Kutu baslik="Android, Chrome">Sağ üstteki üç noktaya dokun, “Ana ekrana ekle”yi seç.</Kutu>
          <Kutu baslik="iPhone, Safari">Paylaş simgesine dokun, “Ana Ekrana Ekle”yi seç.</Kutu>
        </>
      )}
      <div className="dugmeler">
        <Dugme onClick={() => yerineGit('')}>Bugün'e geç</Dugme>
        {kur ? <Bag onClick={kur}>Ana ekrana ekle</Bag> : !nasil && <Bag onClick={() => setNasil(true)}>Nasıl eklenir?</Bag>}
      </div>
    </Ekran>
  );
}

const VeliHazir = () => (
  <Ekran baslik="Hesabınız hazır">
    <Kutu baslik="Görürsünüz">Haftalık özet, denemeler ve koçla yazışmanız. Yeni deneme 24 saat sonra açılır.</Kutu>
    <Kutu baslik="Göstermiyoruz">Günlük işaretler, giriş saatleri, koçun özel notu ve çocuğunuzun koçla yazışması.</Kutu>
    <Kutu baslik="Neden?">Sürekli izlenmek kaygıyı artırır. Çocuğunuz bu sınırı bilirse koçuna daha açık yazar.</Kutu>
    <Dugme onClick={() => yerineGit('yedek-kod')}>Anladım</Dugme>
  </Ekran>
);
