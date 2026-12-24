import { kalici, gecici } from '../ortak/depo';
import { cikisHaberi, oturumAc, oturumKapat } from '../ortak/oturum';
import { Dugme, Ekran, Kutu, useBildirim } from '../ortak/parcalar';
import type { GunHali, Hesap } from '../servis';
import { yerineGit } from '../ortak/yol';
import type { MesajHali } from '../servis/denemeMesaj';
import type { RandevuHali } from '../servis/denemeRandevu';
import type { KocIzni } from '../servis/tipler';
import { denemeAyari, type DenemeHali } from '../servis/deneme';

/** Uydurma hesaplarla bütün hâlleri açan sayfa. Gerçek sunucu bağlanınca kalkar. */
export function DenemeSayfasi() {
  const [bildirim, bildir] = useBildirim();
  let randevuHali: RandevuHali | undefined;
  let yoklamaHali: 'gonderildi' | KocIzni | null | undefined;
  const git = (yol: string) => () => (location.hash = '/' + yol);
  const ogrenci = (id: string) => gir(id, 'normal', '', () => denemeAyari.haftaSil(id));
  const ilkHafta = (id: string) => gir(id, 'normal', '', () => denemeAyari.ilkHaftaAc(id));
  const haftaKarti = (id: string, gunler?: GunHali[]) => gir(id, 'normal', '', () => denemeAyari.haftaKartiAc(id, gunler));
  /** Şifre yenileme hâlleri. Oturum eski sürümle açılırsa "Şifreniz değişti" çıkar. */
  const guven = (kim: string, hal: Parameters<typeof denemeAyari.guvenKur>[0], yol = '', cihaz: 'ben' | 'ortak' = 'ben') => () => {
    gir(kim, 'normal', yol)();
    const surum = denemeAyari.guvenKur(hal);
    if (kim === 'sevgi.v27') oturumAc({ kullaniciAdi: kim, rol: 'veli', surum }, cihaz);
  };
  const cikis = (hal: Parameters<typeof denemeAyari.guvenKur>[0], yol: string) => () => {
    denemeAyari.guvenKur(hal);
    oturumKapat();
    git(yol)();
  };
  const MEZUN: GunHali[] = ['calisir', 'calisir', 'az', 'calisir', 'calisir', 'calisir', 'dinlenme'];
  const DERSSIZ: GunHali[] = ['calisir', 'calisir', 'calisir', 'calisir', 'calisir', 'calisir', 'dinlenme'];
  const ZOR: GunHali[] = ['calisamaz', 'calisamaz', 'calisir', 'calisamaz', 'calisamaz', 'calisir', 'dinlenme'];
  const gir = (kullaniciAdi: string, hal: DenemeHali = 'normal', yol = '', once?: () => void, mesajHali?: MesajHali) => () => {
    once?.();
    denemeAyari.halSec(hal);
    denemeAyari.guvenKur();
    denemeAyari.mesajSifirla(mesajHali);
    denemeAyari.randevuSifirla(randevuHali);
    randevuHali = undefined;
    denemeAyari.yoklamaAc();
    if (yoklamaHali !== undefined) denemeAyari.yoklamaSifirla(yoklamaHali ?? undefined);
    yoklamaHali = undefined;
    const rol: Hesap['rol'] = kullaniciAdi === 'deniz.koc' ? 'koc' : kullaniciAdi === 'selin.yonetim' ? 'yonetici' : /\.v27$/.test(kullaniciAdi) ? 'veli' : 'ogrenci';
    if (rol === 'ogrenci') denemeAyari.kocOnayla(kullaniciAdi);
    oturumAc({ kullaniciAdi, rol }, rol === 'koc' || rol === 'yonetici' ? 'ortak' : 'ben');
    yerineGit(yol);
  };
  const randevu = (kullaniciAdi: string, hal?: RandevuHali, ekran: DenemeHali = 'normal') =>
    gir(kullaniciAdi, ekran, kullaniciAdi === 'deniz.koc' ? 'randevular' : /v27$/.test(kullaniciAdi) ? 'randevu' : 'gorusme', () => { denemeAyari.haftaSil(kullaniciAdi); randevuHali = hal; });
  /** null: Kerem daha yanıtlamadı. */
  const yoklama = (kullaniciAdi: string, hal: 'gonderildi' | KocIzni | null, ekran: DenemeHali = 'normal') =>
    gir(kullaniciAdi, ekran, '', () => { denemeAyari.haftaSil(kullaniciAdi); yoklamaHali = hal; });
  const yonetim = (yol = '', hal: DenemeHali = 'normal') => gir('selin.yonetim', hal, yol, denemeAyari.yonetimSifirla);
  const veli = (kullaniciAdi: string, hal: DenemeHali = 'normal') => gir(kullaniciAdi, hal, '', () => denemeAyari.sinavSifirla());
  const sinav = (kullaniciAdi: string, yol: string, hal?: 'yeni' | 'bos' | 'koctan', ekran: DenemeHali = 'normal') =>
    gir(kullaniciAdi, ekran, yol, () => { denemeAyari.haftaSil('elif.n27'); denemeAyari.sinavSifirla(hal); denemeAyari.programSil(); });
  const mesaj = (kullaniciAdi: string, hal?: MesajHali, ekran: DenemeHali = 'normal', yol = 'mesajlar') => gir(kullaniciAdi, ekran, yol, () => denemeAyari.haftaSil(kullaniciAdi), hal);
  const kamp = (yol: string, bos = false) => gir('deniz.koc', 'normal', yol, () => { denemeAyari.kampSifirla(bos); denemeAyari.programSil(); });
  const kitap = (kullaniciAdi: string, yol: string, hal: DenemeHali = 'normal', bos = false) => gir(kullaniciAdi, hal, yol, () => { denemeAyari.kitapSifirla(bos); denemeAyari.programSil(); });
  const program = (id: string, once: () => void = () => {}) => () => {
    once();
    gir('deniz.koc', 'normal', id ? 'program/' + id : 'program')();
  };
  const Liste = ({ baslik, liste }: { baslik: string; liste: [string, () => void][] }) => (
    <section className="liste">
      <h2>{baslik}</h2>
      {liste.map(([ad, bas]) => <Dugme key={ad} className="secenek" onClick={bas}>{ad}</Dugme>)}
    </section>
  );
  return (
    <Ekran baslik="Örnek hesaplar" metin="Kişiler uydurma. Yazdıkların bu telefonda kalır, kimseye gitmez." bildirim={bildirim}>
      <Liste baslik="Bugün ekranı" liste={[['Elif Naz, dershaneye gidiyor', ogrenci('elif.n27')], ['Kerem, dershaneye gitmiyor', ogrenci('kerem.a27')]]} />
      <Liste
        baslik="Bu haftan nasıl?"
        liste={[
          ['İlk kez: Elif Naz, dershaneli', ilkHafta('elif.n27')],
          ['İlk kez: Kerem', ilkHafta('kerem.a27')],
          ['İlk kez: Irmak, mezun', ilkHafta('irmak.y27')],
          ['İlk kez: Toprak, 12. sınıf', ilkHafta('toprak.s27')],
          ['Gelecek haftan aynı mı?', haftaKarti('elif.n27')],
          ['Irmak’ın haftalık kartı', haftaKarti('irmak.y27', MEZUN)],
          ['Haftam', gir('elif.n27', 'normal', 'haftam', denemeAyari.programSil)],
          ['Gelecek haftanın programı geldi', gir('elif.n27', 'normal', 'haftam/gelecek', () => { denemeAyari.programSil(); denemeAyari.haftaBasladi('elif.n27', false); })],
          ['Günlerim açılamadı', gir('elif.n27', 'hata', 'haftam')],
          ['Koç: iki haftadır dershane yok', gir('deniz.koc', 'normal', '', () => denemeAyari.ikiHafta('elif.n27', DERSSIZ))],
          ['Koç: çok günde çalışamıyor', gir('deniz.koc', 'normal', '', () => denemeAyari.ikiHafta('kerem.a27', ZOR))],
        ]}
      />
      <Liste
        baslik="Koç ekranı"
        liste={[
          ['Bugün kime bakmalıyım', gir('deniz.koc')],
          ['Koçun toplu işleri', gir('deniz.koc', 'normal', 'toplu', () => denemeAyari.topluSifirla())],
          ['Bekleyen öğrenci yok', gir('deniz.koc', 'bos')],
          ['Mesajlar alınamadı', gir('deniz.koc', 'mesajsiz')],
        ]}
      />
      <Liste
        baslik="Veli ekranı"
        liste={[
          ['Elif Naz’ın velisi', veli('sevgi.v27')],
          ['Kerem’in velisi, bugün görüşme var', veli('derya.v27')],
          ['İki çocuklu veli', veli('ikiz.v27')],
          ['İlk hafta', veli('sevgi.v27', 'ilk')],
          ['Program geç gönderildi', veli('sevgi.v27', 'gec')],
          ['Pazartesi, yeni özet açılmadı', veli('sevgi.v27', 'bekliyor')],
          ['Irmak’ın velisi, TYT ve AYT', gir('oya.v27', 'normal', 'denemeler', () => denemeAyari.sinavSifirla())],
          ['Düzeltilen ve silinen deneme', gir('derya.v27', 'duzeltildi', 'denemeler')],
          ['Öğrencinin önizlemesi, bekleyen deneme', gir('elif.n27', 'normal', 'velim', () => { denemeAyari.haftaSil('elif.n27'); denemeAyari.sinavSifirla('yeni'); })],
          ['Öğrenci özeti velisinden önce görüyor', gir('elif.n27', 'erken', '', () => denemeAyari.haftaSil('elif.n27'))],
        ]}
      />
      <Liste
        baslik="Mesajlar"
        liste={[
          ['Elif Naz’ın mesajları', mesaj('elif.n27')],
          ['Kerem’in mesajları, bugün görüşme var', mesaj('kerem.a27')],
          ['Koç bugün görüşecek', mesaj('elif.n27', 'gorusme')],
          ['Koçun yanıtı gecikti', mesaj('kerem.a27', 'gecikti')],
          ['Henüz mesaj yok', mesaj('elif.n27', 'bos')],
          ['Elif Naz’ın velisinin mesajları', mesaj('sevgi.v27')],
          ['Veli, yanıt gecikti', mesaj('sevgi.v27', 'gecikti')],
          ['İki çocuklu velinin mesajları', mesaj('ikiz.v27')],
          ['Koçun mesajları', mesaj('deniz.koc')],
          ['Toprak’ın velisiyle yazışma', mesaj('deniz.koc', undefined, 'normal', 'mesajlar/v_toprak')],
          ['Koçta bekleyen mesaj yok', mesaj('deniz.koc', 'bos')],
          ['Mesajlar açılamadı', mesaj('elif.n27', undefined, 'hata')],
        ]}
      />
      <Kutu baslik="Mesajlar kimseye gitmez">Yazdığın yalnız bu telefonda kalır. Yanıtı görmek için aynı telefonda koç olarak girip yazabilirsin, ama örnek hesap düğmesi yazışmaları başa alır; giriş ekranından gir. Dosyanın adında hata geçerse dosya gitmez.</Kutu>
      <Liste
        baslik="Randevu ve görüşme"
        liste={[
          ['Kerem, görüşme vakti geldi', randevu('kerem.a27', 'vakti')],
          ['Kerem, görüşmeye daha var', randevu('kerem.a27')],
          ['Elif Naz’ı koçu davet etti', randevu('elif.n27', 'davet')],
          ['Elif Naz, kurumda randevusu var', randevu('elif.n27')],
          ['Elif Naz, randevusu yok', randevu('elif.n27', 'bos')],
          ['Bu hafta yer kalmadı', randevu('elif.n27', 'dolu')],
          ['Kerem’in velisi randevu aldı', randevu('kerem.a27', 'veli')],
          ['Koç görüşmeyi yapamıyor', randevu('kerem.a27', 'iptal')],
          ['Bugün görüşemediler', randevu('kerem.a27', 'olmadi')],
          ['Veli, randevusu yok', randevu('derya.v27')],
          ['İki çocuklu veli randevu alıyor', randevu('ikiz.v27')],
          ['Veli, akşam yerleri doldu', randevu('derya.v27', 'dolu')],
          ['Veli, randevu saati değişti', randevu('derya.v27', 'degisti')],
          ['Veli, görüşme vakti geldi', randevu('derya.v27', 'veligun')],
          ['Veli, koç görüşmeyi yapamıyor', randevu('derya.v27', 'veliiptal')],
          ['Koçun randevuları', randevu('deniz.koc')],
          ['Koç, görüşme vakti geldi', randevu('deniz.koc', 'vakti')],
          ['Koç, Kerem bağlanamadı', randevu('deniz.koc', 'ara')],
          ['Koç, Kerem rahat konuşamıyor', randevu('deniz.koc', 'rahat')],
          ['Randevular açılamadı', randevu('kerem.a27', undefined, 'hata')],
        ]}
      />
      <Liste
        baslik="Haftalık yoklama"
        liste={[
          ['Kerem, dört soru bekliyor', yoklama('kerem.a27', null)],
          ['Kerem, gönderilemedi', yoklama('kerem.a27', null, 'yoklamahata')],
          ['Kerem gönderdi, koç okumadı', yoklama('kerem.a27', 'gonderildi')],
          ['Elif Naz, koçu okudu', yoklama('elif.n27', null)],
          ['Koç, Kerem’in yanıtı geldi', yoklama('deniz.koc', 'gonderildi')],
          ['Koç, yanıtlar açılmadı', yoklama('deniz.koc', 'gonderildi', 'kilithata')],
          ['18 yaşını dolduran öğrenci, iznini kendisi veriyor', () => { yoklama('kerem.a27', null)(); denemeAyari.yetiskinKur('kerem.a27'); }],
          ['Kerem, koçu bugün izinli', yoklama('kerem.a27', 'bugun')],
          ['Kerem, koçu bu hafta izinli', yoklama('kerem.a27', 'hafta')],
          ['Veli, koç bu hafta izinli', yoklama('sevgi.v27', 'hafta')],
        ]}
      />
      <Liste
        baslik="Yönetim paneli"
        liste={[
          ['Yönetici, bekleyen işler', yonetim()],
          ['Yönetici, hesaplar', yonetim('hesaplar')],
          ['Yönetici, fiyat ve paketler', yonetim('paketler')],
          ['Yönetici, daha boş', yonetim('', 'bos')],
          ['Yönetim açılamadı', yonetim('', 'hata')],
          ['Ziyaretçi, fiyat kapalı', () => { denemeAyari.yonetimSifirla(); git('tanitim')(); }],
          ['Ziyaretçi, fiyat bağlantısı', () => { denemeAyari.yonetimSifirla(); git('fiyat/ornekfiyat')(); }],
          ['Öğretmenin konu onayı', () => git('ogretmen/' + denemeAyari.ogretmenBaglantisi())()],
        ]}
      />
      <Kutu baslik="Görüşme açılmaz">Deneme sürümünde görüntülü görüşme ve telefon araması başlamaz. Randevular bu telefonda kalır; koçun gözünden görmek için giriş ekranından koç olarak gir.</Kutu>
      <Liste
        baslik="Haftalık program (koç)"
        liste={[
          ['Programı hazır olmayanlar', program('')],
          ['Elif Naz, dershaneye gidiyor', program('elif.n27', denemeAyari.programSil)],
          ['Kerem, dershaneye gitmiyor', program('kerem.a27', denemeAyari.programSil)],
          ['Hafta başladı', program('elif.n27', () => denemeAyari.haftaBasladi('elif.n27'))],
          ['Elif Naz ilk günlerini gönderdi', program('elif.n27', () => denemeAyari.ilkHaftaAc('elif.n27', {}))],
          ['Kerem sınıfım yanlış dedi', program('kerem.a27', () => denemeAyari.ilkHaftaAc('kerem.a27', { sinifYanlis: true, gunler: ['calisir', 'dershane', 'calisir', 'az', 'calisir', 'calisir', 'dinlenme'] }))],
          ['Yağmur günlerini göndermedi', program('yagmur')],
          ['Ege, ders programı girilmemiş', program('ege', denemeAyari.programSil)],
        ]}
      />
      <Liste
        baslik="Video ve kamp (koç)"
        liste={[
          ['Kamplar', kamp('kamplar')],
          ['Kerem’in kampı', kamp('kamplar/kerem')],
          ['Henüz kamp yok', kamp('kamplar', true)],
        ]}
      />
      <Kutu baslik="Kamp bağlantısı">https://www.youtube.com/playlist?list=ORNEK yazınca örnek liste gelir. Sonu GIZLI olursa liste açılmaz, HATA olursa videolar gelmez.</Kutu>
      <Liste
        baslik="Denemelerim (öğrenci)"
        liste={[
          ['Elif Naz’ın denemeleri', sinav('elif.n27', 'denemelerim')],
          ['Karnesini koçu yükledi', sinav('elif.n27', 'denemelerim', 'koctan')],
          ['Yeni deneme, konular seçilmedi', sinav('elif.n27', 'denemelerim', 'yeni')],
          ['Kerem’in denemeleri', sinav('kerem.a27', 'denemelerim')],
          ['Irmak’ın TYT ve AYT denemeleri', sinav('irmak.y27', 'denemelerim')],
          ['Toprak, AYT alanını seçiyor', sinav('toprak.s27', 'denemelerim')],
          ['Henüz denemesi yok', sinav('elif.n27', 'denemelerim', 'bos')],
          ['Denemeler açılamadı', sinav('elif.n27', 'denemelerim', undefined, 'hata')],
        ]}
      />
      <Liste
        baslik="Karneler (koç)"
        liste={[
          ['Karneleri yükle', sinav('deniz.koc', 'karneler')],
          ['28 karne kaydedildi, 4 karar bekliyor', sinav('deniz.koc', 'karneler', 'koctan')],
        ]}
      />
      <Kutu baslik="Karne dosyası">Hangi PDF’i seçersen seç, içi okunmaz ve hiçbir yere gitmez, uydurma karne gelir. Dosyanın adında hata, degil, duzen ya da baska geçerse o sorunun ekranı açılır. Gerçek karne seçme.</Kutu>
      <Liste
        baslik="Kitaplar (öğrenci)"
        liste={[
          ['Elif Naz’ın kitapları', kitap('elif.n27', 'kitaplarim')],
          ['Kerem’in kitapları', kitap('kerem.a27', 'kitaplarim')],
          ['Henüz kitabı yok', kitap('elif.n27', 'kitaplarim', 'normal', true)],
          ['Kitaplar açılamadı', kitap('elif.n27', 'kitaplarim', 'hata')],
        ]}
      />
      <Liste
        baslik="Kitaplar (koç)"
        liste={[
          ['Öğrencilerin kitapları', kitap('deniz.koc', 'kitaplar')],
          ['Elif Naz, plan ve kontrol', kitap('deniz.koc', 'kitaplar/elif.n27')],
          ['Kerem, plan ve kontrol', kitap('deniz.koc', 'kitaplar/kerem.a27')],
          ['Kütüphane', kitap('deniz.koc', 'kitaplar/kutuphane')],
          ['Kütüphane boş', kitap('deniz.koc', 'kitaplar/kutuphane', 'normal', true)],
        ]}
      />
      <Liste
        baslik="Giriş bağlantıları"
        liste={[
          ['Öğrencinin ilk girişi', git('davet/ogrenci')],
          ['Velinin ilk girişi', git('davet/veli')],
          ['Şifresini unutan öğrenci', git('davet/yenileme')],
          ['Öğrenci, kurum kodu vermedi', git('davet/ogrenci-kod')],
          ['Süresi dolmuş bağlantı', git('davet/dolmus')],
          ['Kullanılmış bağlantı', git('davet/kullanilmis')],
        ]}
      />
      <Liste
        baslik="Velinin şifre yenilemesi"
        liste={[
          ['Veli şifresini unuttu', cikis(undefined, 'sifre-yenile')],
          ['Gelen yenileme bağlantısı', cikis('istek', 'davet/veli-yenileme')],
          ['Açık kalan telefon', guven('sevgi.v27', 'istek')],
          ['Açık kalan ortak cihaz', guven('sevgi.v27', 'istek', '', 'ortak')],
          ['Bağlantıyla yeniledi, hesap kısıtlı', guven('sevgi.v27', 'kisitli', 'sifre-yenilendi')],
          ['Aranmayı bekliyor', guven('sevgi.v27', 'aranacak')],
          ['Kurum aradı, hesap açıldı', guven('sevgi.v27', 'acildi')],
          ['Şifre başka yerden değişti', guven('sevgi.v27', 'degisti')],
          ['Yedek kod', guven('sevgi.v27', undefined, 'yedek-kod')],
          ['Velinin izinleri', guven('sevgi.v27', undefined, 'izinler')],
          ['Kısıtlı velinin izinleri', guven('sevgi.v27', 'kisitli', 'izinler')],
          ['Öğrencinin şifresi değişti', () => { cikis(undefined, '')(); cikisHaberi({ an: new Date().toISOString(), yol: 'baglanti', islem: 'elif.n27', ogrenci: true }); }],
          ['Veli bağlantısının süresi dolmuş', cikis(undefined, 'davet/veli-dolmus')],
          ['Veli bağlantısı kullanılmış', cikis('kisitli', 'davet/veli-kullanilmis')],
          ['Koç: velinin bağlantı isteği', guven('deniz.koc', 'istek')],
          ['Koç: bağlantı gerekmedi', guven('deniz.koc', 'cihaz')],
          ['Yönetici: veli aranacak', guven('selin.yonetim', 'aranacak')],
          ['Yönetici: “Ben değiştirmedim”', guven('selin.yonetim', 'bildirdi')],
          ['Yönetici: “Ben istemedim”', guven('selin.yonetim', 'istemedi')],
        ]}
      />
      <Kutu baslik="Ne yazmalı?">
        Öğrenci adı: Elif Naz Nalbant. Kullanıcı adları: elif.n27, kerem.a27, sevgi.v27 ve derya.v27 (veli), deniz.koc (koç). Şifre: 15 karakter ve üstü ne yazarsan olur, kendi şifreni yazma. Kod: 000000 dışında 6 rakam. Öğrenci “eski” ile başlayan şifre yazarsa eski şifre uyarısı çıkar. Velinin yedek kodu: 12 harf ya da rakam. Velinin arama sayısı: 4821. Toprak’ın kodunu yönetim panelinde “Kod ver” ile alırsın.
      </Kutu>
      <Liste
        baslik="Bugün ekranının diğer hâlleri"
        liste={[
          ['Hatırlatmalar, öğrenci', gir('elif.n27', 'normal', 'hatirlatmalar')],
          ['Hatırlatmalar, veli', guven('sevgi.v27', undefined, 'hatirlatmalar')],
          ['Hatırlatmalar, ortak cihaz', guven('sevgi.v27', undefined, 'hatirlatmalar', 'ortak')],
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
