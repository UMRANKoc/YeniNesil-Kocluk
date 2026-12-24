import { GUNLER, HEPSI, KOC_HAL_ADI } from '../hafta/mantik';
import { Dugme, type useIslem } from '../ortak/parcalar';
import type { IlkHaftaKarari, ProgramBilgisi } from '../servis';
import { sinir, tavan, yeniTaslak } from './mantik';

/** Öğrencinin ilk haftası, önerinin üstünde. Koç bakmadan ilk öneri açılmaz. */
export function IlkHafta({ b, islem, karar, bildir }: { b: ProgramBilgisi; islem: ReturnType<typeof useIslem>; karar: (k: IlkHaftaKarari) => void; bildir: (m: string) => void }) {
  const { sinif, sinifYanlis } = b.ilkHafta!;
  const t = yeniTaslak(b);
  const dershane = b.gunler.includes('dershane');
  const dersler = Object.keys(b.dersler).length > 0;
  const notlar = [
    dershane && !dersler && 'Dershaneye gidiyor. Ders programını girersen o günlere dersin tekrarı konur.',
    !dershane && dersler && 'Bu hafta dershane günü işaretlemedi.',
    !tavan(b, t) && 'Bu hafta hiç çalışamıyor. Görüşmede sor.',
  ].filter((n) => typeof n === 'string');
  return (
    <section className="yanitlari">
      <h2>İlk haftası</h2>
      <dl className="yanit-listesi">
        <div><dt>Sınavı</dt><dd>{sinif}{sinifYanlis && <small>Yanlış dedi</small>}</dd></div>
        {HEPSI.map((g) => <div key={g}><dt>{GUNLER[g]}</dt><dd>{b.tatiller.includes(g) ? 'Resmî tatil' : KOC_HAL_ADI[b.gunler[g]]}{!b.tatiller.includes(g) && sinir(b, t, g) > 0 && <small>En çok {sinir(b, t, g)} görev</small>}</dd></div>)}
      </dl>
      {notlar.length > 0 && <ul>{notlar.map((n) => <li key={n}>{n}</li>)}</ul>}
      {sinifYanlis && (
        <div className="karar">
          <strong>{b.ogrenci.ad} sınıfının ya da sınavının yanlış olduğunu söyledi.</strong>
          <div className="yan-yana">
            <Dugme bos onClick={() => bildir('Sınıfı yönetici Hesaplar ekranından düzeltir.')}>Düzelt</Dugme>
            <Dugme bos kapali={islem.mesgul} onClick={() => karar('sinifKalsin')}>Böyle kalsın</Dugme>
          </div>
        </div>
      )}
      {islem.uyari && <p role="alert" className="dikkat">{islem.uyari.metin}</p>}
      {sinifYanlis ? <p className="soluk">Bu iş bitince öneri hazırlanır.</p> : <Dugme kapali={islem.mesgul} onClick={() => karar('okundu')}>Günlerine baktım, öneriyi hazırla</Dugme>}
    </section>
  );
}
