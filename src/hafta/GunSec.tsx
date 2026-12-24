import { useState } from 'react';
import { Cikis } from '../ortak/Cikis';
import { Pencere } from '../ortak/Pencere';
import { oturumDeposu, type Oturum } from '../ortak/oturum';
import { Bag, Dugme } from '../ortak/parcalar';
import type { HaftaIsi, HaftamBilgisi, OgrenciHaftasi } from '../servis';
import { GunListesi } from './GunListesi';
import { BIR_GUN_BOS, dershaneVar, gunAdi, gunSec, haftaSinirlari, toplam } from './mantik';

type Secim = Pick<OgrenciHaftasi, 'hafta' | 'gunler' | 'tasinan'> & { /** "Bu hafta dershane yok" deyince kalkan günler. */ saklanan?: number[] };

/** "Bu haftan nasıl?": günler dolu gelir, yalnız uymayana dokunulur. Yarım seçim cihazda durur. */
export function GunSec({ oturum, v, hafta, cevrimdisi, yaz, bildir, bitti }: {
  oturum: Oturum;
  v: HaftamBilgisi;
  hafta: OgrenciHaftasi;
  cevrimdisi: boolean;
  yaz: (is: HaftaIsi) => void;
  bildir: (m: string, geriAl?: () => void) => void;
  bitti: () => void;
}) {
  const depo = oturumDeposu(oturum);
  const [secim, setSecim] = useState<Secim>(() => {
    const s = depo.oku<Secim>('hafta-secimi');
    return s?.hafta === hafta.hafta ? s : hafta;
  });
  const [sor, setSor] = useState<'boyle' | 'bilmiyor' | null>(null);
  const { gunler, tasinan, saklanan } = secim;
  const sec = (s: Omit<Secim, 'hafta'>) => {
    const yeni: Secim = { hafta: hafta.hafta, gunler: s.gunler, tasinan: s.tasinan, saklanan: s.saklanan };
    depo.yaz('hafta-secimi', yeni);
    setSecim(yeni);
  };

  const bu = hafta.hafta <= v.tarih ? 'Bu' : 'Gelecek';
  const enCok = toplam(haftaSinirlari(v.sinir, { ...hafta, gunler }).filter((_, g) => g >= hafta.ilkGun));
  const dersler = gunler.flatMap((x, g) => (x === 'dershane' ? [g] : []));

  const gonder = (yanit: 'boyle' | 'bilmiyor') => {
    depo.sil('hafta-secimi');
    yaz({ tur: 'yanit', hafta: hafta.hafta, yanit, gunler, tasinan });
    bitti();
  };
  const bas = (yanit: 'boyle' | 'bilmiyor') => () => (enCok ? gonder(yanit) : setSor(yanit));

  return (
    <>
      <main>
        {cevrimdisi && <p className="uyari">İnternet yok. Seçimin bu cihazda duruyor, bağlanınca göndereceğiz.</p>}
        {v.ilkKez && (
          <div className="iki-uc sinif-satiri">
            <strong>{v.sinifYanlis ? (cevrimdisi ? 'Bağlanınca koçuna bildireceğiz. Sen devam et.' : 'Koçuna bildirdik. Sen devam et.') : v.sinif}</strong>
            {!v.sinifYanlis && <Bag className="kucuk" aria-label="Sınıfım ya da sınavım yanlış" onClick={() => yaz({ tur: 'sinifYanlis' })}>Yanlış</Bag>}
          </div>
        )}
        <p>Uymayan güne dokun.{v.ilkKez && !v.dersProgrami && ' Dershanen varsa o günleri seç.'}</p>
        <GunListesi
          hafta={{ ...hafta, gunler, gorevler: undefined }}
          sinir={v.sinir}
          gorevDakika={v.gorevDakika}
          sec={(g, hal) => {
            const s = gunSec(secim, g, hal, hafta.ilkGun, hafta.tatiller);
            if (!s) return bildir(BIR_GUN_BOS);
            sec({ ...s, saklanan });
            bildir(s.dinlenme === undefined ? '' : `Dinlenme günün ${s.dinlenme === g ? 'yine ' : ''}${gunAdi(s.dinlenme)} oldu.`, s.dinlenme === undefined ? undefined : () => sec(secim));
          }}
        />
        {dershaneVar(gunler) ? (
          <Bag className="kucuk sola" onClick={() => { bildir(''); sec({ gunler: gunler.map((x) => (x === 'dershane' ? 'calisir' : x)), tasinan, saklanan: dersler }); }}>{bu} hafta dershane yok</Bag>
        ) : saklanan?.some((g) => gunler[g] === 'calisir') && (
          <Bag className="kucuk sola" onClick={() => { bildir(''); sec({ gunler: gunler.map((x, g) => (x === 'calisir' && saklanan.includes(g) ? 'dershane' : x)), tasinan }); }}>Dershane günlerimi geri getir</Bag>
        )}
        <p className="soluk">Günlerini koçun görür, site yöneticisi de açabilir. Velin yalnız haftalık görev sayılarını görür.</p>
        {v.ilkKez && <div className="dip-baglar"><Cikis oturum={oturum} /></div>}
      </main>
      <footer className="hafta-dibi">
        <p aria-live="polite">{enCok ? `${bu} hafta en çok ${enCok} görev. Koçun daha azıyla başlayabilir.` : `${bu} hafta görev yok.`}</p>
        <Dugme onClick={bas('boyle')}>Günlerim böyle</Dugme>
        <Bag className="kucuk" onClick={bas('bilmiyor')}>Henüz bilmiyorum</Bag>
      </footer>
      {sor && (
        <Pencere baslik={`${bu} hafta hiç görev gelmez. Böyle mi?`} kapat={() => setSor(null)}>
          <Dugme onClick={() => gonder(sor)}>Evet, böyle</Dugme>
          <Dugme bos onClick={() => setSor(null)}>Günleri değiştir</Dugme>
        </Pencere>
      )}
    </>
  );
}
