import { useCallback, useEffect, useState } from 'react';
import { KocDuzeni } from '../koc/KocDuzeni';
import { ProgramSekmeleri } from '../koc/ProgramSekmeleri';
import { useKilit } from '../koc/Kilit';
import { oturumDeposu, type Oturum } from '../ortak/oturum';
import { Bag, Dugme, useBildirim } from '../ortak/parcalar';
import { useCevrimdisi } from '../ortak/useCevrimdisi';
import { git } from '../ortak/yol';
import { servis, UlasilamadiHatasi, type ProgramListesi as Liste } from '../servis';
import { haftaYazisi } from '../ortak/tarih';

/** Bu haftanın programı henüz gönderilmemiş öğrenciler. */
export function ProgramListesi({ oturum }: { oturum: Oturum }) {
  const depo = oturumDeposu(oturum);
  const [liste, setListe] = useState(() => depo.oku<Liste>('programlar'));
  const [hata, setHata] = useState(false);
  const [bildirim, bildir] = useBildirim();
  const cevrimdisi = useCevrimdisi();
  const kilit = useKilit(oturum);

  const getir = useCallback(() => {
    let gecerli = true;
    setHata(false);
    servis.programListesi(oturum).then(
      (l) => {
        if (!gecerli) return;
        depo.yaz('programlar', l);
        setListe(l);
      },
      (e) => {
        if (!(e instanceof UlasilamadiHatasi)) console.error(e);
        if (gecerli) setHata(true);
      },
    );
    return () => void (gecerli = false);
  }, [depo, oturum]);
  useEffect(() => (cevrimdisi && liste ? undefined : getir()), [getir, cevrimdisi]);

  if (kilit) return kilit;
  const kalan = liste ? liste.toplam - liste.kisiler.length : 0;
  return (
    <KocDuzeni bolum="Program" pencere={null} bildir={bildir} bildirim={bildirim}>
      <header>
        <p>{liste ? `${haftaYazisi(liste.hafta)} haftası` : 'Haftalık program'}</p>
        <h1>{liste ? (liste.toplam ? `Programı hazır olmayan: ${liste.toplam}` : 'Bütün programlar gönderildi.') : 'Programlar'}</h1>
      </header>
      <ProgramSekmeleri simdi="Haftalık program" />
      {cevrimdisi && liste && <p className="uyari">İnternet yok. Liste eski olabilir.</p>}
      {!liste && hata && (
        <section className="bilgi">
          <h2>Listeyi şu an açamadık.</h2>
          <p>Taslakların duruyor.</p>
          <Dugme onClick={getir}>Yeniden dene</Dugme>
        </section>
      )}
      {!liste && !hata && (
        <>
          <p role="status" className="satir"><strong>Liste geliyor…</strong></p>
          <div aria-hidden="true" className="iskelet" />
          <div aria-hidden="true" className="iskelet" />
        </>
      )}
      {liste && hata && !cevrimdisi && <div className="uyari iki-uc"><span>Liste yenilenemedi.</span><Bag className="kucuk" onClick={getir}>Yeniden dene</Bag></div>}
      {liste && liste.kisiler.length > 0 && (
        <div className="kisiler">
          {liste.kisiler.map((k) => (
            <button type="button" key={k.id} onClick={() => git('program/' + k.id)}>
              <span><strong>{k.ad}</strong> <span className="soluk">{k.sinif}</span><small>{k.not}</small></span>
              <span className="ac">Aç</span>
            </button>
          ))}
        </div>
      )}
      {liste && <p className="soluk">{kalan > 0 && `${kalan} öğrenci daha var. `}{liste.toplam > 0 && 'Önce karar bekleyenler, sonra bugün görüşeceklerin gelir.'}</p>}
    </KocDuzeni>
  );
}
