import { useEffect, useRef, useState } from 'react';
import type { GunHali, GunSinirlari, OgrenciHaftasi, ProgramGorevi } from '../servis';
import { GUNLER, HAL_ADI, haftaSinirlari, SECENEKLER, sureYazisi } from './mantik';

const isYazisi = (x: ProgramGorevi) =>
  x.genel ? 'Bugün işlediğin dersin notu' : `${x.ders}: ${{ test: x.soru ? `${x.konu}, ${x.soru} soru` : x.konu, video: `${x.konu}, ${x.no}. video`, not: `${x.konu}, ders notu`, ogren: `${x.konu}, konuyu öğren` }[x.is]}`;

/** Yedi gün alt alta. Güne dokununca dört seçenek açılır, seçince kapanır. */
export function GunListesi({ hafta: h, sinir, gorevDakika, bugun, sec }: {
  hafta: OgrenciHaftasi;
  sinir: GunSinirlari;
  gorevDakika?: number;
  /** Süren haftada bugün. O gün değişmez. */
  bugun?: number;
  sec: (g: number, hal: GunHali) => void;
}) {
  const [acik, setAcik] = useState<number | null>(null);
  const ic = useRef<HTMLDivElement>(null);
  // Küçük telefonda seçenekler alt çubuğun altında kalmasın.
  useEffect(() => { ic.current?.scrollIntoView({ block: 'nearest' }); }, [acik]);
  const sinirlar = haftaSinirlari(sinir, h);
  return (
    <div className="hafta-gunleri">
      {GUNLER.map((ad, g) => {
        const hal = h.gunler[g];
        const tatil = h.tatiller.includes(g);
        const isler = h.gorevler?.filter((x) => x.gun === g) ?? [];
        const degisir = g >= h.ilkGun && !tatil;
        const gecti = g < h.ilkGun && g !== bugun;
        const alt = h.gorevler
          ? isler.length ? `${isler.length} görev` : 'görev yok'
          : sinirlar[g] ? `en çok ${sinirlar[g]} görev${gorevDakika ? `, ${sureYazisi(sinirlar[g] * gorevDakika)}` : ''}` : 'görev yok';
        const durum = tatil ? 'Resmî tatil' : g === bugun ? 'Bugün' : gecti ? 'Geçti' : HAL_ADI[hal];
        const satir = <><span><strong>{ad}</strong><small>{gecti && !h.gorevler ? '' : alt}</small></span><span className={degisir ? `hal ${hal}` : 'hal degismez'}>{durum}</span></>;
        if (!degisir && !isler.length) return <div key={ad} className="degismez"><div className="gun-satiri">{satir}</div></div>;
        return (
          <div key={ad} className={degisir ? '' : 'degismez'}>
            <button type="button" className="gun-satiri" aria-expanded={acik === g} onClick={() => setAcik(acik === g ? null : g)}>
              {satir}
              <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#0b5563" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d={acik === g ? 'M6 15l6-6 6 6' : 'M6 9l6 6 6-6'} /></svg>
            </button>
            {acik === g && (
              <div ref={ic}>
                {isler.length > 0 && <ul>{isler.map((x) => <li key={x.id}>{isYazisi(x)}</li>)}</ul>}
                {g === bugun && <p>Bugünü değiştiremezsin. Yetişmezse koçuna yaz.</p>}
                {degisir && (
                  <>
                    {h.gorevler && <p><strong>Günü değiştir</strong></p>}
                    <div role="group" aria-label={ad}>
                      {SECENEKLER.map((s) => <button type="button" key={s} aria-pressed={s === hal} onClick={() => { setAcik(null); if (s !== hal) sec(g, s); }}>{HAL_ADI[s]}</button>)}
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
