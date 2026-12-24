import { useState, type ReactNode } from 'react';
import { EN_AZ_SIFRE, kolayTahmin, ORNEK_SIFRE, sifreUzun, uzunluk } from '../ortak/metin';
import { oturumAc } from '../ortak/oturum';
import { Dugme, Ekran, useIslem } from '../ortak/parcalar';
import { yerineGit } from '../ortak/yol';
import type { Cihaz, Hesap } from '../servis';
import { Alan, cihazEksik, CihazSorusu, SifreAlani } from './alanlar';

/**
 * Veli yeni şifresini belirler. kullaniciAdi yoksa kendisi yazar, bağlantı yanlış kişide olabilir.
 * kaydet hesap döndürürse oturum açılır; metin dönerse uyarı olur.
 */
export function YeniSifre({ adim, kullaniciAdi, cihaz: hazirCihaz, kaydet, bildirim, children }: {
  adim?: string;
  kullaniciAdi?: string;
  /** Açık kalan kendi telefonunda sorulmaz. */
  cihaz?: Cihaz;
  kaydet: (sifre: string, ad: string) => Promise<Hesap | string | null>;
  bildirim?: ReactNode;
  children?: ReactNode;
}) {
  const [ad, setAd] = useState('');
  const [sifre, setSifre] = useState('');
  const [cihaz, setCihaz] = useState<Cihaz | ''>(hazirCihaz ?? '');
  const is = useIslem(true);
  const n = uzunluk(sifre);
  const eksik = EN_AZ_SIFRE - n;

  function gonder() {
    if (!kullaniciAdi && !ad.trim()) return is.uyar('Kullanıcı adınızı yazın.');
    if (eksik > 0) return is.uyar(`${eksik} karakter daha gerekiyor. Bir kelime daha ekleyebilirsiniz.`);
    if (sifreUzun(sifre)) return is.uyar('Şifre çok uzun. Bir kelime çıkarın.');
    if (kolayTahmin(sifre)) return is.uyar('Bu şifre kolay tahmin edilir. İçinde kullanıcı adı ya da tanıdık adlar olmasın. Başka 3-4 kelime deneyin.');
    if (!cihaz) return is.uyar(cihazEksik(true));
    is.calistir(() => kaydet(sifre, ad), (s) => {
      if (typeof s === 'string') return is.uyar(s);
      if (!s) return;
      // Sonuç ekranı oturum açılınca görünür.
      yerineGit('sifre-yenilendi');
      oturumAc(s, cihaz);
    });
  }

  return (
    <Ekran adim={adim} baslik="Yeni şifrenizi belirleyin" metin="Aklınızda kalacak 3-4 kelime yazın. Çocuğunuzun bildiği bir cümle olmasın." uyari={is.uyari} bildirim={bildirim}>
      <form noValidate onSubmit={(e) => { e.preventDefault(); gonder(); }}>
        {kullaniciAdi ? (
          <>
            <p className="kullanici">Kullanıcı adınız: <strong>{kullaniciAdi}</strong></p>
            <input type="text" name="username" autoComplete="username" value={kullaniciAdi} readOnly hidden />
          </>
        ) : (
          <Alan id="ad" name="username" ad="Kullanıcı adı" autoComplete="username" deger={ad} yaz={(v) => { setAd(v); is.temizle(); }} />
        )}
        <SifreAlani
          yeni
          deger={sifre}
          yaz={(v) => { setSifre(v); is.temizle(); }}
          not={n === 0 ? `En az ${EN_AZ_SIFRE} karakter. Boşluk da sayılır. Örnek: ${ORNEK_SIFRE}. Bunu kullanmayın.` : eksik > 0 ? `${n} karakter oldu, ${eksik} karakter daha. Yanınızda biri varsa Gizle'ye dokunun.` : `${n} karakter oldu, yeterli.`}
        />
        {!hazirCihaz && <CihazSorusu siz deger={cihaz} sec={(c) => { setCihaz(c); is.temizle(); }} />}
        <Dugme type="submit" kapali={is.mesgul}>{is.mesgul ? 'Kaydediyoruz…' : is.tekrar ? 'Yeniden dene' : 'Şifremi kaydet'}</Dugme>
      </form>
      {children}
    </Ekran>
  );
}
