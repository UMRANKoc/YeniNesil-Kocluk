import { useState, useSyncExternalStore, type ReactNode } from 'react';
import { Pencere } from '../ortak/Pencere';
import { Bag, Dugme, useIslem } from '../ortak/parcalar';
import { saatYaz } from '../ortak/tarih';
import { DENEME, servis, type Hesap, type KocIsareti, type KocSatiri, type KocVerisi, type Secenek, type YoklamaYaniti } from '../servis';

const GENIS = matchMedia('(min-width: 960px)');
export const useGenis = () => useSyncExternalStore((f) => { GENIS.addEventListener('change', f); return () => GENIS.removeEventListener('change', f); }, () => GENIS.matches);

interface CerceveProps { ust: string; baslik: string; kapat: () => void; gonder?: () => void; bildirim: ReactNode; children: ReactNode }

/** Telefonda alttan açılır, bilgisayarda listenin sağında durur. */
function Cerceve({ bildirim, ...p }: CerceveProps) {
  const genis = useGenis();
  if (!genis) return <Pencere {...p}>{p.children}{bildirim}</Pencere>;
  return (
    <section className="pencere yanda" aria-labelledby="pencere-baslik">
      <form noValidate onSubmit={(e) => { e.preventDefault(); p.gonder?.(); }}>
        <p className="soluk">{p.ust}</p>
        <h2 id="pencere-baslik">{p.baslik}</h2>
        {p.children}
      </form>
    </section>
  );
}

const Uyari = ({ children }: { children: string }) => <p role="status" className="dikkat" hidden={!children}>{children}</p>;

export interface IsPenceresiProps {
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
  const [adim, setAdim] = useState<'ilk' | 'sonuc' | 'yerine' | 'konus'>(p.bekliyor && is.tur === 'plan' ? 'konus' : 'ilk');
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
      {yarin && !p.bekliyor && <Bag className="kucuk" onClick={() => karar({ is: 'yarin' })}>{p.sonrakiGun} bak</Bag>}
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

  if (is.tur === 'ara')
    return (
      <Cerceve {...cerceve} baslik={s.neden === 'Seninle konuşmak istiyor' ? 'Konuşmak istiyor' : 'Bugün görüş'}>
        <p>Bugün yüz yüze veya telefonla görüş. Mesajla yetinme. Acil tehlikede 112.</p>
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
        {alt(false)}
      </Cerceve>
    );

  if (is.tur === 'yanit')
    return (
      <Cerceve {...cerceve} baslik="Veliye yanıt" gonder={gonder}>
        <p>Velinin mesajı: “{is.mesaj}”</p>
        <p>Bugün saat {is.soz} için yanıt sözün var.</p>
        {yazi('Yanıtın')}
        <Uyari>{uyari}</Uyari>
        <Dugme type="submit">Gönder</Dugme>
        <Dugme className="secenek" onClick={() => karar({ is: 'yanitGerekmiyor' })}>Yanıt gerekmiyor</Dugme>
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
    karar({ is: 'secim', secim: x.ad, sonuc: x.sonuc });
  }
  return (
    <Cerceve {...cerceve} baslik={incele ? 'Ne zaman birlikte bakalım?' : yerine ? 'Yerine ne gelsin?' : is.baslik} gonder={kaydet}>
      <p>{incele ? 'Son 3 deneme görüşmede yan yana açılır.' : is.bilgi}</p>
      <div role="radiogroup" aria-labelledby="pencere-baslik">
        {secenekler.map((x) => (
          <label className="secim" key={x.ad}>
            <input type="radio" name="secim" checked={secim === x.ad} onChange={() => { setSecim(x.ad); setUyari(''); }} />
            <span><strong>{x.ad}</strong><small>{x.alt}</small></span>
          </label>
        ))}
      </div>
      <Uyari>{uyari}</Uyari>
      <Dugme type="submit">{incele ? 'Görüşme koy' : secenekler.find((o) => o.ad === secim)?.ozel ? 'Devam et' : 'Kaydet'}</Dugme>
      {incele && <Dugme className="secenek" onClick={() => p.bildir('Denemeler ekranı henüz hazır değil.')}>Denemeleri aç</Dugme>}
      {yerine && <Dugme className="secenek" onClick={() => p.bildir('Program ekranı henüz hazır değil.')}>Programdan seç</Dugme>}
      {alt(!yerine)}
    </Cerceve>
  );
}

const NOT_ADLARI = ['Karar', 'Ödev', 'Sonraki tarih'];

export function NotPenceresi({ ust, notlar, taslak, taslakYaz, kaydet, kapat, bildirim }: {
  ust: string;
  notlar?: string[];
  taslak?: string;
  taslakYaz: (v: string) => void;
  kaydet: (n: string[]) => void;
  kapat: () => void;
  bildirim: ReactNode;
}) {
  const [uyari, setUyari] = useState('');
  const n: string[] = taslak ? JSON.parse(taslak) : notlar ?? ['', '', ''];
  const gonder = () => (n.some((x) => x.trim()) ? kaydet(n.map((x) => x.trim())) : setUyari('En az bir satır yaz.'));
  return (
    <Cerceve ust={ust} baslik="Görüşme notu" kapat={kapat} gonder={gonder} bildirim={bildirim}>
      <p>Üç kısa satır yeter.</p>
      {NOT_ADLARI.map((ad, i) => (
        <label className="yazi" key={ad}>
          {ad}
          <input type="text" maxLength={200} autoComplete="off" value={n[i]} onChange={(e) => { taslakYaz(JSON.stringify(n.map((x, j) => (j === i ? e.target.value : x)))); setUyari(''); }} />
        </label>
      ))}
      <Uyari>{uyari}</Uyari>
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

  async function oku() {
    if (!(await servis.yenidenDogrula(hesap))) return null;
    return servis.yoklamaOku(hesap);
  }

  if (!yanitlar)
    return (
      <Cerceve ust="Haftalık yoklama" baslik="Önce sen olduğunu doğrula" kapat={kapat} bildirim={bildirim}>
        <p>Bu yanıtlar her açılışta parmak izi veya telefon şifresi ister. Kimin ne zaman baktığı kaydedilir.</p>
        {DENEME && <p className="soluk">Deneme sürümünde doğrulama sorulmaz.</p>}
        <Uyari>{islem.uyari?.metin ?? ''}</Uyari>
        <Dugme kapali={islem.mesgul} onClick={() => islem.calistir(oku, (y) => (y ? setYanitlar(y) : islem.uyar('Doğrulanamadı. Yeniden dene.')))}>{islem.mesgul ? 'Doğrulanıyor…' : 'Doğrula'}</Dugme>
        <div className="alt-sira"><Bag className="kucuk duz" onClick={kapat}>Vazgeç</Bag></div>
      </Cerceve>
    );

  const y = yoklamalar[sira];
  const yanit = yanitlar.find((x) => x.id === y.id);
  const eski = isaretler[y.id];
  const ileri = () => (sira + 1 < yoklamalar.length ? setSira(sira + 1) : kapat());
  return (
    <Cerceve ust={`Yoklama yanıtı ${sira + 1} / ${yoklamalar.length}`} baslik={`${y.ad} · ${y.sinif}`} kapat={kapat} bildirim={bildirim}>
      <table className="yanitlar">
        <thead><tr><th scope="col">1-10 arası</th><th scope="col">Geçen hafta</th><th scope="col">Bu hafta</th></tr></thead>
        <tbody>{yanit?.yanitlar.map((s) => <tr key={s.ad}><th scope="row">{s.ad}</th><td>{s.once}</td><td>{s.simdi}</td></tr>)}</tbody>
      </table>
      <Dugme onClick={() => { if (!eski) isaretle(y.id, { is: 'okundu' }); ileri(); }}>{!eski ? 'Okudum' : sira + 1 < yoklamalar.length ? 'Sonraki yanıt' : 'Kapat'}</Dugme>
      {eski?.is !== 'gorusecek' && <Dugme className="secenek" onClick={() => { isaretle(y.id, { is: 'gorusecek' }); bildir(`${y.ad} “Önce bunlar”a eklendi.`); ileri(); }}>Bugün görüşeceğim</Dugme>}
      {sira > 0 && <Dugme className="secenek" onClick={() => setSira(sira - 1)}>Önceki yanıt</Dugme>}
      <div className="alt-sira"><Bag className="kucuk duz" onClick={kapat}>Vazgeç</Bag></div>
    </Cerceve>
  );
}
