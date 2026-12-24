import { useState, type ReactNode } from 'react';
import { Bag, Dugme, useIslem } from '../ortak/parcalar';
import { iyelik, saatte } from '../ortak/metin';
import { saatYaz } from '../ortak/tarih';
import { SORULAR } from '../yoklama/mantik';
import { DENEME, servis, type Hesap, type KocIsareti, type KocIzni, type KocSatiri, type KocVerisi, type Secenek, type YoklamaYaniti } from '../servis';
import { Cerceve, Uyari } from './Cerceve';

export interface IsPenceresiProps {
  hesap: Hesap;
  satir: KocSatiri;
  isaret?: KocIsareti;
  /** Mesaj yazıldı ama henüz gitmedi. */
  bekliyor: boolean;
  cevrimdisi: boolean;
  sonrakiGun: string;
  taslak?: string;
  taslakYaz: (v: string) => void;
  /** null: gitmemiş mesajdan vazgeç. */
  karar: (i: KocIsareti | null) => void;
  kapat: () => void;
  bildir: (m: string) => void;
  bildirim: ReactNode;
}

export function IsPenceresi(p: IsPenceresiProps) {
  const { satir: s, karar, kapat } = p;
  const is = s.is;
  const [adim, setAdim] = useState<'ilk' | 'sonuc' | 'yerine' | 'konus' | 'kime'>(p.bekliyor && is.tur === 'plan' ? 'konus' : 'ilk');
  const [secim, setSecim] = useState('');
  const [uyari, setUyari] = useState('');
  const konus = is.tur === 'plan' ? is.secenekler.find((x) => x.ozel === 'konus') : undefined;
  const hazir = is.tur === 'soru' ? is.hazir : konus?.hazir ?? '';
  const mesaj = p.taslak ?? (p.isaret?.is === 'mesaj' ? p.isaret.mesaj : hazir);

  const cerceve = { ust: `${s.ad} · ${s.sinif}`, kapat, bildirim: p.bildirim };
  // "Yarın bak" her neden için bir kez.
  const alt = (yarin: boolean) => (
    <div className="alt-sira">
      {p.bekliyor && <Bag className="kucuk duz" onClick={() => karar(null)}>Göndermekten vazgeç</Bag>}
      <Bag className="kucuk duz" onClick={kapat}>Vazgeç</Bag>
      {yarin && !s.ertelendi && !p.bekliyor && <Bag className="kucuk" onClick={() => karar({ is: 'yarin' })}>{p.sonrakiGun} bak</Bag>}
    </div>
  );
  const gonder = () => (mesaj.trim() ? karar({ is: 'mesaj', mesaj: mesaj.trim() }) : setUyari('Önce mesajını yaz.'));
  const yazi = (ad: string) => (
    <label className="yazi">
      {ad}
      <textarea rows={4} maxLength={2000} value={mesaj} onChange={(e) => { p.taslakYaz(e.target.value); setUyari(''); }} />
    </label>
  );

  if (is.tur === 'ara' && adim === 'sonuc')
    return (
      <Cerceve {...cerceve} baslik="Görüşebildin mi?">
        <p>Görüştüm demeden bu satır kapanmaz.</p>
        <Dugme onClick={() => karar({ is: 'gorustu' })}>Görüştüm</Dugme>
        <Dugme className="secenek" onClick={() => karar({ is: 'ulasilamadi', saat: saatYaz() })}>Ulaşamadım</Dugme>
        {alt(false)}
      </Cerceve>
    );

  if (is.tur === 'ara' && adim === 'kime')
    return (
      <Cerceve {...cerceve} baslik="Kime haber verdin?" gonder={() => (secim ? karar({ is: 'haberVerildi', kime: secim }) : setUyari('Önce birini seç.'))}>
        <p>Endişen evle ilgiliyse veliyi arama.</p>
        <div role="radiogroup" aria-labelledby="pencere-baslik">
          {['Velisi', 'Okul rehberliği', 'Kurum sorumlusu'].map((x) => <label className="secim" key={x}><input type="radio" name="kime" checked={secim === x} onChange={() => { setSecim(x); setUyari(''); }} /><span><strong>{x}</strong></span></label>)}
        </div>
        <Uyari>{uyari}</Uyari>
        <Dugme type="submit">Kaydet</Dugme>
        {alt(false)}
      </Cerceve>
    );

  if (is.tur === 'ara')
    return (
      <Cerceve {...cerceve} baslik={s.neden.startsWith('Seninle') ? 'Konuşmak istiyor' : 'Bugün görüş'}>
        <p>Bugün yüz yüze veya telefonla görüş. Mesajla yetinme, sınıfta çağırma. Şu an tehlike varsa bekleme, acil yardım iste.</p>
        <p className="telefon">{is.telefon}</p>
        <Dugme
          onClick={() => {
            if (DENEME) p.bildir('Deneme sürümünde arama başlamaz.');
            else location.href = 'tel:' + is.telefon.replace(/\s/g, '');
            setAdim('sonuc');
          }}
        >
          Ara
        </Dugme>
        <Dugme className="secenek" onClick={() => karar({ is: 'gorustu' })}>Yüz yüze görüştüm</Dugme>
        {(p.isaret?.is === 'ulasilamadi' || p.isaret?.is === 'haberVerildi') && (
          <>
            <p>Bugün ulaşamazsan bir yetişkine haber ver. Endişen evle ilgiliyse veliyi arama: okul açıksa rehberliğe, kapalıysa kurum sorumlusuna danış.</p>
            <Bag onClick={() => { setSecim(''); setAdim('kime'); }}>Bir yetişkine haber verdim</Bag>
          </>
        )}
        {alt(false)}
      </Cerceve>
    );

  if (is.tur === 'soru' || adim === 'konus')
    return (
      <Cerceve {...cerceve} key="yaz" baslik={is.tur === 'soru' ? is.dugme : 'Önce konuyu konuşalım'} gonder={gonder}>
        <p>{s.neden}.</p>
        {yazi('Mesajın')}
        <Uyari>{uyari}</Uyari>
        <Dugme type="submit">Gönder</Dugme>
        {is.tur === 'soru' && (is.test
          ? <Dugme className="secenek" onClick={() => karar({ is: 'testAc' })}>Açıkladım, testi aç</Dugme>
          : <Dugme className="secenek" onClick={() => karar({ is: 'gorustu' })}>Görüştüm</Dugme>)}
        {alt(is.tur === 'soru' && s.grup === 'sira')}
      </Cerceve>
    );

  if (is.tur === 'onay') {
    if (p.cevrimdisi)
      return (
        <Cerceve {...cerceve} baslik="Onay için internet gerekiyor">
          <p>Bağlanınca buradan onaylayabilirsin. O zamana dek görevleri görünmez.</p>
          {alt(false)}
        </Cerceve>
      );
    return (
      <Cerceve {...cerceve} baslik="Bu hesabı öğrencin mi açtı?">
        <p>Yazdığı ad: <strong>{is.yazilanAd}</strong>. Açılış: {is.acilis}.</p>
        <p>Sesli ya da yüz yüze sor: “Hesabı sen mi açtın?” Onaylayana dek görevleri görünmez.</p>
        <Dugme onClick={() => karar({ is: 'onayla' })}>Bu öğrencim</Dugme>
        <Dugme className="secenek" onClick={() => karar({ is: 'reddet' })}>Öğrencim değil</Dugme>
        {alt(false)}
      </Cerceve>
    );
  }

  if (is.tur === 'hafta')
    return (
      <Cerceve {...cerceve} baslik={is.baslik}>
        <p>{is.bilgi}</p>
        {is.kararlar.map((k) => <Dugme key={k.ad} className="secenek" onClick={() => karar({ is: 'secim', secim: k.ad, sonuc: k.sonuc })}>{k.ad}<small>{k.alt}</small></Dugme>)}
        {alt(true)}
      </Cerceve>
    );

  if (is.tur === 'baglanti') return <BaglantiIsi {...p} is={is} cerceve={cerceve} alt={alt(!is.yenilendi)} />;
  if (is.tur === 'ilkHafta' || is.tur === 'karne' || is.tur === 'kamp' || is.tur === 'yanit') return null;

  const incele = is.tur === 'incele';
  const yerine = adim === 'yerine';
  const secenekler: Secenek[] = is.tur === 'plan' && yerine ? is.yerine ?? [] : is.secenekler;
  function kaydet() {
    const x = secenekler.find((o) => o.ad === secim);
    if (!x) return setUyari('Önce birini seç.');
    if (x.ozel) {
      setSecim('');
      return setAdim(x.ozel === 'degistir' ? 'yerine' : 'konus');
    }
    karar({ is: 'secim', secim: x.ad, sonuc: x.sonuc, kod: x.kod });
  }
  return (
    <Cerceve {...cerceve} baslik={incele ? 'Ne zaman birlikte bakalım?' : yerine ? 'Yerine ne gelsin?' : is.baslik} gonder={kaydet}>
      <p>{!incele ? is.bilgi : secenekler.length ? 'Son 3 deneme görüşmede yan yana açılır. Yer 24 saat onun için tutulur.' : 'Boş yerin kalmadı. Randevular ekranından yer aç.'}</p>
      <div role="radiogroup" aria-labelledby="pencere-baslik">
        {secenekler.map((x) => (
          <label className="secim" key={x.ad}>
            <input type="radio" name="secim" checked={secim === x.ad} onChange={() => { setSecim(x.ad); setUyari(''); }} />
            <span><strong>{x.ad}</strong><small>{x.alt}</small></span>
          </label>
        ))}
      </div>
      <Uyari>{uyari}</Uyari>
      <Dugme type="submit">{incele ? 'Davet gönder' : secenekler.find((o) => o.ad === secim)?.ozel ? 'Devam et' : 'Kaydet'}</Dugme>
      {incele && <Dugme className="secenek" onClick={() => p.bildir('Denemeler ekranı henüz hazır değil.')}>Denemeleri aç</Dugme>}
      {yerine && <Dugme className="secenek" onClick={() => p.bildir('Programdan seçme henüz hazır değil.')}>Programdan seç</Dugme>}
      {alt(!yerine)}
    </Cerceve>
  );
}

const NOT_ADLARI = ['Karar', 'Ödev', 'Sonraki tarih'];

export function NotPenceresi({ ust, ad, notlar, taslak, taslakYaz, kaydet, hata = '', kapat, bildirim }: {
  ust: string;
  ad: string;
  notlar?: string[];
  taslak?: string;
  taslakYaz: (v: string) => void;
  kaydet: (n: string[]) => void;
  /** Not sunucuya ulaşmadı. */
  hata?: string;
  kapat: () => void;
  bildirim: ReactNode;
}) {
  const [uyari, setUyari] = useState('');
  const n: string[] = taslak ? JSON.parse(taslak) : notlar ?? ['', '', ''];
  const gonder = () => (n.some((x) => x.trim()) ? kaydet(n.map((x) => x.trim())) : setUyari('En az bir satır yaz.'));
  return (
    <Cerceve ust={ust} baslik="Görüşme notu" kapat={kapat} gonder={gonder} bildirim={bildirim}>
      <p>Üç kısa satır yeter. {ad} bu notu görür, velisi görmez. Özel bilgi yazma.</p>
      {NOT_ADLARI.map((satir, i) => (
        <label className="yazi" key={satir}>
          {satir}
          <input type="text" maxLength={200} autoComplete="off" value={n[i]} onChange={(e) => { taslakYaz(JSON.stringify(n.map((x, j) => (j === i ? e.target.value : x)))); setUyari(''); }} />
        </label>
      ))}
      <Uyari>{uyari || hata}</Uyari>
      <Dugme type="submit">Kaydet</Dugme>
      <div className="alt-sira"><Bag className="kucuk duz" onClick={kapat}>Vazgeç</Bag></div>
    </Cerceve>
  );
}

/** Yanıtlar her açılışta doğrulama ister. Site yorumlamaz, renklendirmez, sıralamaz. */
export function YoklamaPenceresi({ hesap, yoklamalar, isaretler, isaretle, kapat, bildir, bildirim }: {
  hesap: Hesap;
  yoklamalar: KocVerisi['yoklamalar'];
  isaretler: KocVerisi['isaretler'];
  isaretle: (id: string, i: KocIsareti) => void;
  kapat: () => void;
  bildir: (m: string) => void;
  bildirim: ReactNode;
}) {
  const [yanitlar, setYanitlar] = useState<YoklamaYaniti[] | null>(null);
  const [sira, setSira] = useState(() => Math.max(0, yoklamalar.findIndex((y) => !isaretler[y.id])));
  const islem = useIslem();

  const [hata, setHata] = useState(false);
  async function oku() {
    if (!(await servis.yenidenDogrula(hesap))) return null;
    // Yanıtlar gelmediyse okunmuş sayılmaz.
    return servis.yoklamaOku(hesap).catch(() => 'hata' as const);
  }

  const dogrula = () => islem.calistir(oku, (y) => {
    setHata(y === 'hata');
    if (y === null) islem.uyar('Doğrulanamadı. Yeniden dene.');
    else if (y !== 'hata') setYanitlar(y);
  });

  if (!yanitlar && hata)
    return (
      <Cerceve ust="Haftalık yoklama" baslik="Yanıtlar açılmadı." kapat={kapat} bildirim={bildirim}>
        <p>Okunmuş sayılmadı.</p>
        <Dugme kapali={islem.mesgul} onClick={dogrula}>{islem.mesgul ? 'Açılıyor…' : 'Yeniden dene'}</Dugme>
        <div className="alt-sira"><Bag className="kucuk duz" onClick={kapat}>Kapat</Bag></div>
      </Cerceve>
    );
  if (!yanitlar)
    return (
      <Cerceve ust="Haftalık yoklama" baslik="Önce sen olduğunu doğrula" kapat={kapat} bildirim={bildirim}>
        <p>Bu yanıtlar her açılışta parmak izi veya telefon şifresi ister. Kimin ne zaman baktığı kaydedilir.</p>
        {DENEME && <p className="soluk">Deneme sürümünde doğrulama sorulmaz.</p>}
        <Uyari>{islem.uyari?.metin ?? ''}</Uyari>
        <Dugme kapali={islem.mesgul} onClick={dogrula}>{islem.mesgul ? 'Doğrulanıyor…' : 'Doğrula'}</Dugme>
        <div className="alt-sira"><Bag className="kucuk duz" onClick={kapat}>Vazgeç</Bag></div>
      </Cerceve>
    );

  const y = yoklamalar[sira];
  const yanit = yanitlar.find((x) => x.id === y.id);
  const eski = isaretler[y.id];
  const ileri = () => (sira + 1 < yoklamalar.length ? setSira(sira + 1) : kapat());
  return (
    <Cerceve ust={`Yoklama yanıtı ${sira + 1} / ${yoklamalar.length}`} baslik={`${y.ad} · ${y.sinif}`} kapat={kapat} bildirim={bildirim}>
      <p className="soluk">{y.gelis.charAt(0).toLocaleUpperCase('tr') + y.gelis.slice(1)}{y.gorusme && `. Bugün ${saatte(y.gorusme)} görüşmeniz var.`}</p>
      <table className="yanitlar">
        <thead><tr><th scope="col">Son 7 gün, 1-10</th><th scope="col">Geçen hafta</th><th scope="col">Bu hafta</th></tr></thead>
        <tbody>{yanit?.yanitlar.map((s, i) => <tr key={s.ad}><th scope="row">{s.ad}<small>10: {SORULAR[i].on}</small></th><td>{s.once ?? 'Yanıt yok'}</td><td>{s.simdi ?? 'Yanıt yok'}</td></tr>)}</tbody>
      </table>
      <p>{yanit ? 'Sayılar sohbet başlatmak içindir. Yanıtları veliye aktarma.' : 'Yanıtını az önce değiştirdi. Görmek için pencereyi kapatıp yeniden aç.'}</p>
      <Dugme kapali={!yanit} onClick={() => { if (!yanit) return; if (!eski) isaretle(y.id, { is: 'okundu' }); ileri(); }}>{!eski ? 'Okudum' : sira + 1 < yoklamalar.length ? 'Sonraki yanıt' : 'Kapat'}</Dugme>
      {eski?.is !== 'gorusecek' && <Dugme className="secenek" onClick={() => { isaretle(y.id, { is: 'gorusecek' }); bildir(`${y.ad} “Önce bunlar”a eklendi.`); ileri(); }}>Bugün görüşeceğim</Dugme>}
      {sira > 0 && <Dugme className="secenek" onClick={() => setSira(sira - 1)}>Önceki yanıt</Dugme>}
      <div className="alt-sira"><Bag className="kucuk duz" onClick={kapat}>Vazgeç</Bag></div>
    </Cerceve>
  );
}

export function IzinPenceresi({ gorusmeler, okunmamis, bekleyen, sorumlu, bak, baslat, kapat, bildirim }: {
  /** Bugün iptal olacak görüşmeler. */
  gorusmeler: KocVerisi['gorusmeler'];
  okunmamis: number;
  /** Görüşmesi gereken ama daha görüşmediği öğrenciler. */
  bekleyen: string[];
  sorumlu?: string;
  bak: () => void;
  baslat: (izin: KocIzni) => Promise<unknown>;
  kapat: () => void;
  bildirim: ReactNode;
}) {
  const [secim, setSecim] = useState<KocIzni | ''>('');
  const islem = useIslem();
  const kalan = [bekleyen.length > 0 && `${bekleyen.join(', ')} ile henüz görüşmedin.`, okunmamis > 0 && `${okunmamis} yanıt okunmadı.`].filter(Boolean);
  return (
    <Cerceve ust="İzin" baslik="Ne kadar izinlisin?" kapat={kapat} bildirim={bildirim} gonder={() => (secim ? islem.calistir(() => baslat(secim), kapat) : islem.uyar('Önce birini seç.'))}>
      {gorusmeler.length > 0 && <p>Bugün {gorusmeler.length} görüşmen var: {gorusmeler.map((g) => `${g.ad}, ${g.saat}`).join('; ')}. İptal edilir, yeni saat seçilir.</p>}
      {kalan.length > 0 && <p><strong>{kalan.join(' ')}</strong> {sorumlu ? `Bakmadan çıkarsan ${sorumlu} haber alır, sayıları görmez.` : 'Kurum sorumlusu daha girilmedi: sen bakmazsan kimseye haber gitmez.'}</p>}
      <div role="radiogroup" aria-labelledby="pencere-baslik">
        {([['bugun', 'Yalnız bugün'], ['hafta', 'Bu hafta']] as const).map(([x, ad]) => <label className="secim" key={x}><input type="radio" name="izin" checked={secim === x} onChange={() => { setSecim(x); islem.temizle(); }} /><span><strong>{ad}</strong></span></label>)}
      </div>
      <Uyari>{islem.uyari?.metin ?? ''}</Uyari>
      {kalan.length > 0 && <Dugme onClick={bak}>Önce bunlara bak</Dugme>}
      <Dugme type="submit" bos={kalan.length > 0} kapali={islem.mesgul}>{islem.mesgul ? 'Kaydediliyor…' : 'İzni başlat'}</Dugme>
      <div className="alt-sira"><Bag className="kucuk duz" onClick={kapat}>Vazgeç</Bag></div>
    </Cerceve>
  );
}

/** Koç bağlantıyı yalnız iletir. Doğrulamayı kurum yapar, numarayı koç değiştiremez. */
function BaglantiIsi({ hesap, satir: s, is, cerceve, alt, karar, bildir }: IsPenceresiProps & { is: Extract<KocSatiri['is'], { tur: 'baglanti' }>; cerceve: { ust: string; kapat: () => void; bildirim: ReactNode }; alt: ReactNode }) {
  const islem = useIslem();
  const hazir = (nerede: string) => {
    karar({ is: 'secim', secim: 'gonder', sonuc: `Bağlantı ${saatte(saatYaz())} WhatsApp'ta hazırlandı` });
    bildir(nerede);
  };
  const kayit = <div className="hazir-mesaj"><strong>Kaydında görünen</strong>{is.gecmis.map((x) => <p key={x}>{x}</p>)}</div>;
  if (is.yenilendi)
    return (
      <Cerceve {...cerceve} baslik="Bağlantı göndermen gerekmiyor">
        <p>{iyelik(is.hitap)} şifresi {saatte(is.yenilendi)} yenilendi.</p>
        {kayit}
        <Dugme onClick={() => karar({ is: 'secim', secim: 'tamam', sonuc: 'Şifre yenilendi, bağlantı gerekmedi' })}>Tamam</Dugme>
        {alt}
      </Cerceve>
    );
  return (
    <Cerceve {...cerceve} baslik={`${iyelik(is.hitap)} hesabı için bağlantı istendi`}>
      <p>{is.ogrenci ? '' : `${iyelik(s.ad)} velisi. `}İstek {saatte(is.saat)} giriş ekranından geldi.</p>
      <p>Mesaj kayıtlı numarasına gider. Numarayı kurum doğruladı, değiştirmek için yöneticiye yaz. Doğrulamayı da kurum yapar, ek işin yok.</p>
      <p className="hazir-mesaj">{is.ogrenci ? 'Şifre yenileme bağlantın hazır. 72 saat geçerli. Sen istemediysen açma.' : 'Şifre yenileme bağlantınız hazır. 72 saat geçerlidir. Siz istemediyseniz açmayın.'}</p>
      {kayit}
      <Uyari>{islem.uyari?.metin ?? ''}</Uyari>
      <Dugme
        kapali={islem.mesgul}
        onClick={() => (DENEME
          ? hazir('Deneme sürümünde WhatsApp açılmaz. Bağlantı gönderilmiş sayıldı.')
          : islem.calistir(() => servis.baglantiHazirla(hesap, is.hesapId, !!is.ogrenci), (adres) => {
            hazir("Mesaj WhatsApp'ta hazır. Orada Gönder'e dokun.");
            location.href = adres;
          }))}
      >
        {islem.mesgul ? 'Hazırlanıyor…' : "WhatsApp'ta aç"}
      </Dugme>
      {alt}
    </Cerceve>
  );
}
