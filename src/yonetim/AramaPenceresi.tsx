import { useState } from 'react';
import { Bag, Dugme } from '../ortak/parcalar';
import { DENEME } from '../servis';
import type { AramaIsi } from '../giris/guvenlik';
import type { HesapProps } from './HesapPencereleri';
import { bul } from './mantik';
import { PanelPenceresi, Yazi } from './Parcalar';
import type { YonetimSonucu } from './tipler';

/** Yönetici veliyi arar. Sayıyı veli okur, yönetici ekranında yazmaz. */
export function AramaPenceresi(x: HesapProps) {
  const { h, v, p, bildir, ac } = x;
  // Pencere açıkken satır kapanınca adım değişmesin.
  const [neden] = useState(h.arama);
  const [sayi, setSayi] = useState('');
  const [emin, setEmin] = useState(false);
  const [son, setSon] = useState<YonetimSonucu['arama']>();
  const ortak = { ...x, ust: `${bul(v, h.ogr)?.ad ?? 'Öğrenci'}, velisi`, kapatAdi: 'Kapat' };

  const yap = (ne: AramaIsi, yazilan?: string) =>
    p.islet({ tur: 'veliArama', id: h.id, ne, sayi: yazilan }, ({ arama }) => {
      setEmin(false);
      if (arama === 'uymadi') {
        setSayi('');
        p.setUyari('Sayı uymadı. Bir kez daha sor. Üçüncüde hesap korumaya alınır.');
      } else if (arama === 'dogrulandi' || arama === 'korundu') setSon(arama);
      else x.kapat();
    });

  if (son === 'korundu')
    return (
      <PanelPenceresi {...ortak} baslik="Hesap korumada">
        <p>Şifre iptal edildi, bütün cihazlardan çıkıldı. Kayda geçti.</p>
        <p>Veliyle hâlâ konuşuyorsan yeni bağlantıyı sen gönder, koç göndermesin. Açınca yeniden sayı okut.</p>
        <Dugme onClick={() => ac({ tur: 'baglanti', id: h.id })}>Yeni bağlantı gönder</Dugme>
      </PanelPenceresi>
    );
  if (son)
    return <PanelPenceresi {...ortak} baslik={`${h.ad} doğrulandı`}><p>Yazışması ve randevusu açıldı. Kayda geçti.</p></PanelPenceresi>;
  if (emin)
    return (
      <PanelPenceresi {...ortak} baslik="Hesap korunsun mu?" kapat={() => setEmin(false)} kapatAdi="Vazgeç">
        <p>Şifresi iptal olur, bütün cihazlardan çıkar. Yeni bağlantı gerekir.</p>
        <Dugme kapali={p.mesgul} onClick={() => yap('koru')}>Hesabı koru</Dugme>
      </PanelPenceresi>
    );
  if (neden === 'istemedim')
    return (
      <PanelPenceresi {...ortak} baslik={`${h.ad} şifre istememiş`}>
        <p>Biri giriş ekranında kullanıcı adını yazıp yeni bağlantı istedi. Veli “Ben istemedim” dedi. İstek ve bağlantı kapandı, şifresi değişmedi.</p>
        <p>Bu kimseyi suçlamaz. Evden biri yanlışlıkla istemiş olabilir.</p>
        <Dugme kapali={p.mesgul} onClick={() => yap('gordum')}>Gördüm</Dugme>
      </PanelPenceresi>
    );
  if (!neden) return <PanelPenceresi {...ortak} baslik="Bu arama kapandı"><p>Yapman gereken bir şey yok.</p></PanelPenceresi>;

  const dogrula = neden === 'dogrula';
  const tel = <Dugme bos onClick={() => (DENEME ? bildir('Deneme sürümünde arama başlamaz.') : (location.href = 'tel:' + h.tel))}>Telefonu aç</Dugme>;
  return (
    <PanelPenceresi
      {...ortak}
      baslik={dogrula ? `${h.ad} aranmayı bekliyor` : `${h.ad} “Ben değiştirmedim” dedi`}
      gonder={dogrula ? () => (sayi.length < 4 ? p.setUyari('Sayı 4 haneli olmalı.') : void yap('dogrula', sayi)) : undefined}
      dip={dogrula ? 'Şifresini ve yedek kodunu sorma.' : 'Bu bildirim kimseyi suçlamaz. Evden biri yardım etmiş olabilir.'}
    >
      {tel}
      <ol className="sorular">
        <li><strong>Kiminle görüşüyorum?</strong> Adını sen söyleme.{dogrula ? ' Çocuk açtıysa velisini iste.' : ' Ekranında sayı yok, sorma.'}</li>
        <li><strong>Şifrenizi siz mi {dogrula ? 'yenilediniz' : 'değiştirdiniz'}?</strong> Hayır derse “Hesabı koru”ya dokun.</li>
        {dogrula && <li><strong>Ekranınızdaki 4 haneli sayı nedir?</strong> Ekranında mı görüyor, biri mi söyledi? Biri söylediyse “Hesabı koru”ya dokun.</li>}
      </ol>
      {dogrula ? (
        <>
          <Yazi ad="Velinin okuduğu sayı" deger={sayi} rakam={4} yaz={(y) => { setSayi(y); p.setUyari(''); }} />
          <Dugme type="submit" kapali={p.mesgul}>Doğrula</Dugme>
          <Dugme className="secenek" onClick={() => setEmin(true)}>Hesabı koru</Dugme>
        </>
      ) : (
        <>
          <Dugme onClick={() => setEmin(true)}>Hesabı koru</Dugme>
          <Dugme className="secenek" kapali={p.mesgul} onClick={() => yap('kendisi')}>Kendisi değiştirmiş</Dugme>
        </>
      )}
      <Bag onClick={() => yap('ulasilamadi')}>Ulaşamadım</Bag>
    </PanelPenceresi>
  );
}
