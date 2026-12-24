import { kocIsleri, kocNotlari, ozetSatirlari } from '../baslangic/mantik';
import { Dugme, type useIslem } from '../ortak/parcalar';
import type { BaslangicKarari, ProgramBilgisi } from '../servis';

type Props = NonNullable<ProgramBilgisi['baslangic']> & {
  ad: string;
  islem: ReturnType<typeof useIslem>;
  karar: (k: BaslangicKarari) => void;
  bildir: (m: string) => void;
};

/** Öğrencinin başlangıç yanıtları, önerinin üstünde. Koç bakmadan ilk öneri açılmaz. */
export function BaslangicYanitlari({ ad, profil, yanit, kararlar, bekliyor, degisti, islem, karar, bildir }: Props) {
  const isler = kocIsleri(ad, profil, yanit, kararlar);
  const notlar = kocNotlari(profil, yanit);
  const kapali = islem.mesgul;
  const liste = (
    <dl className="yanit-listesi">
      {ozetSatirlari(profil, yanit, true).map((s) => <div key={s.soru}><dt>{s.ad}</dt><dd>{s.deger}{s.not && <small>{s.not}</small>}</dd></div>)}
    </dl>
  );
  if (!bekliyor && !degisti) return <details className="yanitlari"><summary>Başlangıç yanıtları</summary>{liste}</details>;
  const hazirDegil = (ne: string) => () => bildir(`${ne} ekranı henüz hazır değil.`);
  return (
    <section className="yanitlari">
      <h2>{degisti ? 'Başlangıç yanıtlarını değiştirdi' : 'Başlangıç yanıtları'}</h2>
      {liste}
      {notlar.length > 0 && <ul>{notlar.map((n) => <li key={n}>{n}</li>)}</ul>}
      {isler.map((i) => (
        <div className="karar" key={i.tur}>
          <strong>{i.yazi}</strong>
          {i.tur === 'programGir' && <Dugme bos onClick={hazirDegil('Dershane programı')}>Programı gir</Dugme>}
          {i.tur === 'belirsiz' && (
            <div className="yan-yana">
              <Dugme bos kapali={kapali} onClick={() => karar('gidiyor')}>Gidiyor</Dugme>
              <Dugme bos kapali={kapali} onClick={() => karar('gitmiyor')}>Gitmiyor</Dugme>
            </div>
          )}
          {(i.tur === 'sinif' || i.tur === 'dershane') && (
            <div className="yan-yana">
              <Dugme bos onClick={hazirDegil('Öğrenci bilgileri')}>Düzelt</Dugme>
              <Dugme bos kapali={kapali} onClick={() => karar(i.tur === 'sinif' ? 'sinifKalsin' : 'dershaneKalsin')}>Böyle kalsın</Dugme>
            </div>
          )}
        </div>
      ))}
      {islem.uyari && <p role="alert" className="dikkat">{islem.uyari.metin}</p>}
      {isler.length ? <p className="soluk">Bu iş bitince öneri hazırlanır.</p> : <Dugme kapali={kapali} onClick={() => karar('bakildi')}>{degisti ? 'Baktım' : 'Yanıtlara baktım, öneriyi hazırla'}</Dugme>}
    </section>
  );
}
