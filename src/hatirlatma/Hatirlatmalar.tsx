import { useEffect, useState } from 'react';
import { hatirlatmaYazisi, type HatirlatmaTuru } from '../../supabase/functions/_shared/hatirlatmaYazisi';
import { cihazHali, hatirlatmaAc, hatirlatmaKapat, type CihazHali } from '../ortak/bildirim';
import type { Oturum } from '../ortak/oturum';
import { Bag, Dugme, Ekran, Kutu, useIslem } from '../ortak/parcalar';
import { git } from '../ortak/yol';
import { DENEME, servis, type HatirlatmaAyari } from '../servis';

type Tur = 'gorev' | 'gorusme' | 'mesaj' | 'ozet';
const SAATLER = [15, 16, 17, 18, 19, 20];

const TURLER: Record<'ogrenci' | 'veli', { tur: Tur; ad: string; ne: string }[]> = {
  ogrenci: [
    { tur: 'gorev', ad: 'Günün görevleri', ne: 'İşaretlemediğin görev varsa günde bir kez.' },
    { tur: 'gorusme', ad: 'Görüşme', ne: 'Başlamadan 1 saat önce. İstediysen yer açılınca da.' },
    { tur: 'mesaj', ad: 'Koçunun mesajı', ne: 'Okuyana kadar yalnız bir kez.' },
  ],
  veli: [
    { tur: 'ozet', ad: 'Haftalık özet', ne: 'Pazartesi 18.00’de, özet açılınca.' },
    { tur: 'gorusme', ad: 'Görüşmeniz', ne: 'Başlamadan 1 saat önce. İstediyseniz yer açılınca da.' },
    { tur: 'mesaj', ad: 'Koçun mesajı', ne: 'Okuyana kadar yalnız bir kez.' },
  ],
};

/** Hatırlatmayı bu telefonda açma, kapama ve neyin geleceğini seçme. Kimseye kendiliğinden bir şey gitmez. */
export function Hatirlatmalar({ oturum }: { oturum: Oturum }) {
  const siz = oturum.rol === 'veli';
  const [v, setV] = useState<{ hal: CihazHali; ayar: HatirlatmaAyari }>();
  const is = useIslem(siz);
  const oku = () => is.calistir(async () => ({ hal: await cihazHali(oturum), ayar: await servis.hatirlatmaOku(oturum) }), setV);
  useEffect(() => void oku(), []);
  const geri = () => git(siz ? 'hesabim' : '');

  if (!v) return <Ekran baslik="Hatırlatmalar" geri={geri} uyari={is.uyari}>{is.tekrar ? <Dugme onClick={oku}>{siz ? 'Yeniden deneyin' : 'Yeniden dene'}</Dugme> : <p>Açılıyor…</p>}</Ekran>;

  const { hal, ayar } = v;
  const turler = TURLER[siz ? 'veli' : 'ogrenci'];
  const halYaz = (yap: () => Promise<void>) => () => void is.calistir(async () => { await yap(); return cihazHali(oturum); }, (h) => setV({ hal: h, ayar }));
  const yaz = (yeni: Partial<HatirlatmaAyari>) => {
    if (is.mesgul) return;
    // Hemen görünür; gitmezse eski hâline döner.
    setV({ hal, ayar: { ...ayar, ...yeni } });
    void is.calistir(() => servis.hatirlatmaYaz(oturum, { ...ayar, ...yeni }).catch((e) => { setV(v); throw e; }), (a) => setV({ hal, ayar: a }));
  };
  const ornek = (tur: HatirlatmaTuru) => hatirlatmaYazisi(tur, siz ? 'veli' : 'ogrenci').metin;

  if (hal !== 'acik' && hal !== 'kapali') return <Ekran key="olmaz" baslik="Hatırlatmalar" geri={geri}><Olmaz hal={hal} siz={siz} /></Ekran>;
  if (hal === 'kapali')
    return (
      <Ekran key="kapali" baslik="Hatırlatmalar" metin="Bu telefonda kapalı." geri={geri} uyari={is.uyari}>
        <Ornekler yazilar={turler.map((t) => ornek(t.tur))} />
        <Kutu baslik="Gece gelmez">21.00 ile 08.00 arası hatırlatma gitmez.</Kutu>
        <Dugme kapali={is.mesgul} onClick={halYaz(() => hatirlatmaAc(oturum))}>Bu telefonda aç</Dugme>
        <p className="soluk">{DENEME ? 'Bu deneme sürümünde bildirim gitmez.' : `Telefon${siz ? 'unuz' : 'un'} izin soracak.`} İstediği{siz ? 'niz' : 'n'} zaman kapatırsın{siz ? 'ız' : ''}.</p>
      </Ekran>
    );
  return (
    <Ekran key="acik" baslik="Hatırlatmalar" metin="Bu telefonda açık. 21.00 ile 08.00 arası gelmez." geri={geri} uyari={is.uyari}>
      <fieldset className="cihaz">
        <legend>Ne gelsin?</legend>
        {turler.map((t) => (
          <label className="secim" key={t.tur}>
            <input type="checkbox" checked={ayar[t.tur]} onChange={(e) => yaz({ [t.tur]: e.target.checked })} />
            <span><strong>{t.ad}</strong><small>{t.ne}</small></span>
          </label>
        ))}
      </fieldset>
      {!siz && ayar.gorev && (
        <fieldset className="cipler">
          <legend>Görevler saat kaçta?</legend>
          {SAATLER.map((s) => <label key={s}><input type="radio" name="saat" checked={ayar.saat === s} onChange={() => yaz({ saat: s })} /><span>{s}.00</span></label>)}
        </fieldset>
      )}
      <Ornekler yazilar={turler.filter((t) => ayar[t.tur]).map((t) => ornek(t.tur))} />
      <Bag onClick={halYaz(hatirlatmaKapat)}>Bu telefonda kapat</Bag>
    </Ekran>
  );
}

function Ornekler({ yazilar }: { yazilar: string[] }) {
  if (!yazilar.length) return null;
  return (
    <section className="ornek-bildirim" aria-label="Örnek hatırlatmalar">
      <h2>Kilit ekranında böyle görünür</h2>
      {yazilar.map((y) => <p key={y}><strong>Yeni Nesil Koçluk</strong>{y}</p>)}
      <small>Ad, ders ya da mesajın kendisi yazmaz.</small>
    </section>
  );
}

function Olmaz({ hal, siz }: { hal: Exclude<CihazHali, 'acik' | 'kapali'>; siz: boolean }) {
  switch (hal) {
    case 'ortak': return <Kutu baslik="Bu cihazda açılmaz">Bu cihazı başkaları da kullanıyor. Hatırlatmalar için kendi {siz ? 'telefonunuzdan girin' : 'telefonundan gir'}.</Kutu>;
    case 'engelli': return <Kutu baslik="Telefonun izni kapalı">Tarayıcının ayarlarında bu sitenin bildirimlerine izin {siz ? 'verin' : 'ver'}, sonra bu sayfayı yeniden {siz ? 'açın' : 'aç'}.</Kutu>;
    case 'anaEkran': return <Kutu baslik={`Önce siteyi ana ekrana ${siz ? 'ekleyin' : 'ekle'}`}>iPhone’da Paylaş simgesine {siz ? 'dokunun' : 'dokun'}, “Ana Ekrana Ekle”yi {siz ? 'seçin' : 'seç'}. Sonra siteyi oradan {siz ? 'açın' : 'aç'}.</Kutu>;
    case 'desteksiz': return <Kutu baslik="Bu tarayıcıda çalışmıyor">Android’de Chrome, iPhone’da Safari {siz ? 'kullanın' : 'kullan'}.</Kutu>;
    case 'kurulmadi': return <Kutu baslik="Hatırlatmalar daha açılmadı">Hazır olunca buradan {siz ? 'açabilirsiniz' : 'açabilirsin'}.</Kutu>;
  }
}
