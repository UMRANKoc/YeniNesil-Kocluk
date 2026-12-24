import { kalici, gecici } from '../ortak/depo';
import { oturumAc, oturumKapat } from '../ortak/oturum';
import { Dugme, Ekran, Kutu, useBildirim } from '../ortak/parcalar';
import type { Hesap } from '../servis';
import { yerineGit } from '../ortak/yol';
import { denemeAyari, type DenemeHali } from '../servis/deneme';

/** Uydurma hesaplarla bütün hâlleri açan sayfa. Gerçek sunucu bağlanınca kalkar. */
export function DenemeSayfasi() {
  const [bildirim, bildir] = useBildirim();
  const git = (yol: string) => () => (location.hash = '/' + yol);
  const gir = (kullaniciAdi: string, hal: DenemeHali = 'normal') => () => {
    denemeAyari.halSec(hal);
    const rol: Hesap['rol'] = kullaniciAdi === 'deniz.koc' ? 'koc' : 'ogrenci';
    if (rol === 'ogrenci') denemeAyari.kocOnayla(kullaniciAdi);
    oturumAc({ kullaniciAdi, rol }, rol === 'koc' ? 'ortak' : 'ben');
    yerineGit('');
  };
  const Liste = ({ baslik, liste }: { baslik: string; liste: [string, () => void][] }) => (
    <section className="liste">
      <h2>{baslik}</h2>
      {liste.map(([ad, bas]) => <Dugme key={ad} className="secenek" onClick={bas}>{ad}</Dugme>)}
    </section>
  );
  return (
    <Ekran baslik="Örnek hesaplar" metin="Kişiler uydurma. Yazdıkların bu telefonda kalır, kimseye gitmez." bildirim={bildirim}>
      <Liste baslik="Bugün ekranı" liste={[['Elif Naz, dershaneye gidiyor', gir('elif.n27')], ['Kerem, dershaneye gitmiyor', gir('kerem.a27')]]} />
      <Liste
        baslik="Koç ekranı"
        liste={[
          ['Bugün kime bakmalıyım', gir('deniz.koc')],
          ['Bekleyen öğrenci yok', gir('deniz.koc', 'bos')],
          ['Mesajlar alınamadı', gir('deniz.koc', 'mesajsiz')],
        ]}
      />
      <Liste
        baslik="Giriş bağlantıları"
        liste={[
          ['Öğrencinin ilk girişi', git('davet/ogrenci')],
          ['Velinin ilk girişi', git('davet/veli')],
          ['Şifresini unutan öğrenci', git('davet/yenileme')],
          ['Süresi dolmuş bağlantı', git('davet/dolmus')],
          ['Kullanılmış bağlantı', git('davet/kullanilmis')],
        ]}
      />
      <Kutu baslik="Ne yazmalı?">
        Öğrenci adı: Elif Naz Nalbant. Kullanıcı adları: elif.n27, kerem.a27, sevgi.v27 (veli), deniz.koc (koç). Şifre: 15 karakter ve üstü ne yazarsan olur, kendi şifreni yazma. Kod: 000000 dışında 6 rakam.
      </Kutu>
      <Liste
        baslik="Bugün ekranının diğer hâlleri"
        liste={[
          ['Dinlenme günü', gir('elif.n27', 'dinlenme')],
          ['Program hazır değil', gir('kerem.a27', 'programYok')],
          ['Yükleniyor', gir('elif.n27', 'yukleniyor')],
          ['Açılamadı', gir('kerem.a27', 'hata')],
        ]}
      />
      <Kutu baslik="İnternetsiz deneme">Öğrenci ya da koç ekranı açıkken telefonu uçak moduna al.</Kutu>
      <div className="dugmeler">
        <Dugme
          bos
          onClick={() => {
            oturumKapat();
            kalici.hepsiniSil();
            gecici.hepsiniSil();
            bildir('Her şey başa alındı.');
          }}
        >
          Her şeyi başa al
        </Dugme>
        <Dugme onClick={() => yerineGit('')}>Giriş ekranına git</Dugme>
      </div>
    </Ekran>
  );
}
