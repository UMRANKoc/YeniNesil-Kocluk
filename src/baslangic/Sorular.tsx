import { useState } from 'react';
import { Bag, Dugme, Ekran } from '../ortak/parcalar';
import { Pencere } from '../ortak/Pencere';
import type { BaslangicProfili, BaslangicYaniti, Kitap } from '../servis';
import type { SoruProps } from './Baslangic';
import { dersGunleri, dinlenmeGunu, GUNLER, gunSiniri, haftaSayilari, KISA_GUNLER, sade, secilenKitaplar, toplam } from './mantik';

/** Haftanın günlük görev sayıları, küçük kutularla. */
export function haftaCubuklari(p: BaslangicProfili | number[], y?: BaslangicYaniti) {
  const h = Array.isArray(p) ? p : haftaSayilari(p, y!);
  return (
    <div className="cubuklar" role={y ? 'img' : undefined} aria-hidden={!y || undefined} aria-label={y && h.map((n, g) => `${GUNLER[g]} ${n}`).join(', ')}>
      {h.map((n, g) => <span key={g}>{Array.from({ length: n }, (_, i) => <i key={i} />)}{KISA_GUNLER[g]}</span>)}
    </div>
  );
}

const KitapSatiri = ({ k, secili, sec }: { k: Kitap; secili: boolean; sec: () => void }) => (
  <>
    <label className="isaretli">
      <input type="checkbox" checked={secili} onChange={sec} />
      <span><strong>{k.ad}</strong><small>{k.not}</small></span>
    </label>
    {k.eski && secili && <p role="status" className="dikkat">Bu kitap eski programa göre. Atma, hangi testlerin işine yarayacağını koçun söyleyecek.</p>}
  </>
);

const degis = <T,>(liste: T[], x: T) => (liste.includes(x) ? liste.filter((z) => z !== x) : [...liste, x]);

export function Kitaplar({ p, y, b, uyari, netYok, ileri, ara, soru: { key, ...soru } }: SoruProps & { ara: (alt: 'not' | 'basladi', v?: Partial<BaslangicYaniti>) => void }) {
  const [arama, setArama] = useState('');
  const [yaz, setYaz] = useState(false);
  const [yeni, setYeni] = useState('');
  const [hata, setHata] = useState('');
  const n = secilenKitaplar(p, y).length;
  const bulunan = p.kitaplar.filter((k) => sade(k.ders + ' ' + k.ad).includes(sade(arama)));
  const dersler = [...new Set(bulunan.map((k) => k.ders))];

  function ekle() {
    const ad = yeni.trim();
    if (!ad) return setHata('Kitabın adını yaz.');
    if (!y.yeniKitaplar.includes(ad)) b.degistir({ yeniKitaplar: [...y.yeniKitaplar, ad] });
    setYeni('');
    setYaz(false);
    setArama('');
    setHata('');
  }
  // Yazılıp eklenmeyen kitap uyarısız geçilmez.
  const once = (is: () => void) => () => {
    if (!yeni.trim()) return is();
    setYaz(true);
    setHata('Yazdığın kitap için “Ekle”ye dokun ya da yazıyı sil.');
  };

  return (
    <Ekran
      key={key}
      {...soru}
      baslik="Şu an hangi kitapları kullanıyorsun?"
      metin={`Hepsini yazman gerekmez.${y.dershane === 'evet' ? ' Dershanenin verdiği kitaplar da olur.' : ''}`}
      dip={
        <>
          {hata ? <p role="status" className="dikkat">{hata}</p> : uyari}
          {n > 0 ? (
            <>
              <p aria-live="polite" className="soluk">{n} kitap seçtin.</p>
              <Dugme onClick={once(() => ara('basladi', { kitap: 'var' }))}>Devam et</Dugme>
            </>
          ) : (
            <>
              <Dugme bos onClick={once(() => ara('not', { kitap: 'yok', baslanan: [], hatirlamiyor: false }))}>Kitabım yok</Dugme>
              <Bag onClick={once(() => ileri({ kitap: 'sonra', baslanan: [], hatirlamiyor: false }))}>Sonra eklerim</Bag>
            </>
          )}
        </>
      }
    >
      {netYok}
      <label className="yazi">Kitap ara<input type="text" autoComplete="off" value={arama} onChange={(e) => setArama(e.target.value)} /></label>
      {y.yeniKitaplar.length > 0 && (
        <fieldset className="kitaplar">
          <legend>Eklediklerin</legend>
          <div>{y.yeniKitaplar.map((ad) => <KitapSatiri key={ad} k={{ id: ad, ders: '', ad, not: 'Koçunun onayını bekliyor' }} secili sec={() => b.degistir({ yeniKitaplar: degis(y.yeniKitaplar, ad), baslanan: y.baslanan.filter((x) => x !== ad) })} />)}</div>
        </fieldset>
      )}
      {dersler.map((d) => (
        <fieldset className="kitaplar" key={d}>
          <legend>{d}</legend>
          <div>
            {bulunan.filter((k) => k.ders === d).map((k) => (
              <KitapSatiri key={k.id} k={k} secili={y.kitaplar.includes(k.id)} sec={() => b.degistir({ kitaplar: degis(y.kitaplar, k.id), baslanan: y.baslanan.filter((x) => x !== k.ad) })} />
            ))}
          </div>
        </fieldset>
      ))}
      {!bulunan.length && <p role="status">Bu adla kitap bulamadık. Aşağıdan adını yazabilirsin.</p>}
      {yaz ? (
        <form className="yazi" noValidate onSubmit={(e) => { e.preventDefault(); ekle(); }}>
          <div className="yaninda">
            <label>Yalnız kitabın adını yaz<input type="text" maxLength={60} autoComplete="off" value={yeni} onChange={(e) => { setYeni(e.target.value); setHata(''); }} /></label>
            <Dugme bos type="submit">Ekle</Dugme>
          </div>
          <p className="not soluk">Koçun onaylayınca kitaplığına eklenecek.</p>
        </form>
      ) : (
        <Bag onClick={() => { setYaz(true); if (!bulunan.length) setYeni(arama.trim()); }}>Listede yok, adını yaz</Bag>
      )}
    </Ekran>
  );
}

export function BaslananKitaplar({ p, y, b, netYok, ileri, soru: { key, ...soru } }: SoruProps) {
  return (
    <Ekran
      key={key}
      {...soru}
      baslik="Hangilerine başladın?"
      metin="Hiçbirine başlamadıysan boş bırak."
      dip={
        <>
          <Dugme onClick={() => ileri({ hatirlamiyor: false })}>Devam et</Dugme>
          <Bag onClick={() => ileri({ hatirlamiyor: true, baslanan: [] })}>Hatırlamıyorum</Bag>
        </>
      }
    >
      {netYok}
      <fieldset className="kitaplar">
        <legend>Seçtiğin kitaplar</legend>
        <div>{secilenKitaplar(p, y).map((k) => <KitapSatiri key={k.id} k={{ ...k, eski: false }} secili={y.baslanan.includes(k.ad)} sec={() => b.degistir({ baslanan: degis(y.baslanan, k.ad) })} />)}</div>
      </fieldset>
    </Ekran>
  );
}

export function Gunler({ p, y, b, uyari, netYok, ileri, soru: { key, ...soru } }: SoruProps) {
  const [sinirda, setSinirda] = useState<number>();
  const [dinlenmeAcik, setDinlenmeAcik] = useState(false);
  const h = haftaSayilari(p, y);
  const din = dinlenmeGunu(y);
  const ders = dersGunleri(y);
  const t = toplam(h);
  const yaz = (g: number, n: number) => {
    setSinirda(undefined);
    b.degistir({ gunSayilari: { ...y.gunSayilari, [g]: n } });
  };
  return (
    <>
      <Ekran
        key={key}
        {...soru}
        baslik="Hangi gün kaç görev yapabilirsin?"
        metin={`Bir görev yaklaşık ${p.gorevDakika} dakika. Uymayan günü değiştir. Az seçmek sorun değil.`}
        dip={
          <>
            {uyari}
            <p aria-live="polite" className="soluk">{t ? `Haftada en çok ${t} görev. Koçun daha azıyla başlayabilir.` : 'Hiç gün seçmedin. Koçunla birlikte bakacaksınız.'}</p>
            <Dugme onClick={() => ileri({ gun: 'uygun' })}>Bu günler bana uygun</Dugme>
            <Bag onClick={() => ileri({ gun: 'belirsiz' })}>Emin değilim, koçumla karar vereceğim</Bag>
          </>
        }
      >
        {netYok}
        <div className="gun-sayi">
          {GUNLER.map((ad, g) => {
            const enCok = gunSiniri(p, y, g);
            const not = ders.includes(g) ? `Dershane, en çok ${enCok}` : sinirda === g ? `Bu gün en çok ${enCok}` : '';
            return (
              <div key={ad}>
                <span><strong>{ad}</strong>{not && <small>{not}</small>}</span>
                {g === din ? (
                  <span className="sayac">Dinlenme<Bag className="kucuk" aria-label="Dinlenme gününü değiştir" onClick={() => setDinlenmeAcik(true)}>Değiştir</Bag></span>
                ) : (
                  <span className="sayac">
                    <button type="button" aria-label={`${ad}, azalt`} aria-disabled={!h[g]} onClick={() => h[g] && yaz(g, h[g] - 1)}>−</button>
                    <span aria-live="polite">{h[g] ? `${h[g]} görev` : 'Çalışamam'}</span>
                    <button type="button" aria-label={`${ad}, artır`} aria-disabled={h[g] === enCok} onClick={() => (h[g] < enCok ? yaz(g, h[g] + 1) : setSinirda(g))}>+</button>
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </Ekran>
      {dinlenmeAcik && (
        <Pencere baslik="Hangi gün dinlenmek istersin?" kapat={() => setDinlenmeAcik(false)}>
          <p>Haftada bir gün boş kalır.</p>
          <div className="cipler" role="radiogroup" aria-labelledby="pencere-baslik">
            {GUNLER.map((ad, g) => {
              const kapali = ders.includes(g) && ders.length < 7;
              return (
                <label key={ad}>
                  <input type="radio" name="dinlenme" checked={g === din} disabled={kapali} onChange={() => { b.degistir({ dinlenme: g }); setDinlenmeAcik(false); }} />
                  <span>{ad}{kapali && <small>Dershane günü</small>}</span>
                </label>
              );
            })}
          </div>
          <Dugme bos onClick={() => setDinlenmeAcik(false)}>Vazgeç</Dugme>
        </Pencere>
      )}
    </>
  );
}
