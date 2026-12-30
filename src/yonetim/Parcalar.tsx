import { useId, useState, type ReactNode } from 'react';
import { Cerceve, Uyari } from '../koc/Cerceve';
import { Bag, Dugme, kopyala } from '../ortak/parcalar';
import { DENEME } from '../servis';
import type { Panel } from './usePanel';
import type { YonetimVerisi } from './tipler';

/** Bir pencerenin ihtiyaç duyduğu her şey. */
export interface PencereProps {
  p: Panel;
  v: YonetimVerisi;
  ac: (a: Acik) => void;
  kapat: () => void;
  bildir: (m: string, geri?: () => void) => void;
  bildirim: ReactNode;
}

export type Acik =
  | { tur: 'hesap' | 'arama' | 'kod' | 'tel' | 'giris' | 'baglanti' | 'koc' | 'yenile' | 'kayitYenile' | 'oturum' | 'kapat' | 'silme' | 'kes' | 'ayir' | 'istek' | 'istekSil' | 'teklif' | 'unite' | 'kural' | 'cop' | 'talep'; id: string }
  | { tur: 'silindi'; kendi: boolean }
  | { tur: 'hesapEkle'; kim?: 'yonetici'; istek?: string }
  | { tur: 'paket'; id: string }
  | { tur: 'ziyaretci' }
  | { tur: 'sayilar'; id: string; surum?: number };

export function PanelPenceresi({ p, ust = '', baslik, bildirim, kapat, kapatAdi = 'Vazgeç', dip, gonder, children }: Pick<PencereProps, 'bildirim' | 'kapat'> & {
  p: Panel; ust?: string; baslik: string; kapatAdi?: string; dip?: ReactNode; gonder?: () => void; children: ReactNode;
}) {
  return (
    <Cerceve ust={ust} baslik={baslik} kapat={kapat} bildirim={bildirim} gonder={gonder}>
      {children}
      <Uyari>{p.kod ? '' : p.uyari}</Uyari>
      {dip && <p className="pencere-dip">{dip}</p>}
      <div className="alt-sira"><Bag className="kucuk duz" onClick={kapat}>{kapatAdi}</Bag></div>
    </Cerceve>
  );
}

/** Ad ve değer satırları. Değeri boş olan yazılmaz. */
export function Bilgiler({ satirlar }: { satirlar: (readonly [string, ReactNode] | false | null | undefined | 0)[] }) {
  return <dl className="gorusme-notu">{satirlar.map((x) => x && x[1] && <div key={x[0]}><dt>{x[0]}</dt><dd>{x[1]}</dd></div>)}</dl>;
}

/** Tek seçimli düğmeler. */
export function Cipler<T extends string>({ ad, liste, deger, sec }: { ad: string; liste: readonly (readonly [T, string])[]; deger?: T; sec: (v: T) => void }) {
  const grup = useId();
  return (
    <fieldset className="cipler">
      <legend>{ad}</legend>
      {liste.map(([k, metin]) => <label key={k}><input type="radio" name={grup} checked={deger === k} onChange={() => sec(k)} /><span>{metin}</span></label>)}
    </fieldset>
  );
}

export function Yazi({ ad, deger, yaz, rakam, satir, tip, ...o }: { ad: string; deger: string; yaz: (v: string) => void; /** En çok kaç rakam. */ rakam?: number; satir?: number; tip?: 'date' | 'tel'; min?: string; fark?: boolean }) {
  const { fark, ...girdi } = o;
  return (
    <label className={fark ? 'yazi fark' : 'yazi'}>
      {ad}
      {satir
        ? <textarea rows={satir} maxLength={600} value={deger} onChange={(e) => yaz(e.target.value)} />
        : <input type={tip ?? 'text'} inputMode={rakam ? 'numeric' : undefined} autoComplete="off" maxLength={rakam ?? 120} {...girdi} value={deger} onChange={(e) => yaz(rakam ? e.target.value.replace(/\D/g, '') : e.target.value)} />}
    </label>
  );
}

/** Uygulamanın kendi adresiyle tam bağlantı. */
export const adres = (yol: string) => `${location.href.split('#')[0]}#/${yol}`;
/** Ekranda yalnız ayırt eden kısmı gösterilir. */
export const kisaAdres = (yol: string) => `…/#/${yol.length > 30 ? `${yol.slice(0, 14)}…${yol.slice(-6)}` : yol}`;

export function Kopyala({ metin, ad, tamam, bildir, bos }: { metin: string; ad: string; tamam: string; bildir: (m: string) => void; bos?: boolean }) {
  return <Dugme bos={bos} onClick={() => kopyala(metin).then((oldu) => bildir(oldu ? tamam : 'Kopyalanamadı. Yazıyı basılı tutup kendin seç.'))}>{ad}</Dugme>;
}

export function KodPenceresi({ p, bildirim }: { p: Panel; bildirim: ReactNode }) {
  const [kod, setKod] = useState('');
  const gonder = () => (kod.length < 6 ? p.setUyari('Kod 6 haneli olmalı.') : void p.kod!.dogrula(kod));
  return (
    <Cerceve ust="Güvenlik" baslik="Doğrulama uygulamandaki kodu yaz" kapat={p.kod!.vazgec} bildirim={bildirim} gonder={gonder}>
      <p>{p.kod!.her ? 'Bu işlemde kod her seferinde sorulur.' : 'Kodu girince 10 dakika yeniden sorulmaz.'}</p>
      <Yazi ad="6 haneli kod" deger={kod} rakam={6} yaz={(v) => { setKod(v); p.setUyari(''); }} />
      <Uyari>{p.uyari}</Uyari>
      <Dugme type="submit" kapali={p.mesgul}>{p.mesgul ? 'Kontrol ediliyor…' : 'Devam et'}</Dugme>
      {DENEME && <p className="pencere-dip">Telefonun yanında değilse yedek kodunu yaz.</p>}
      <div className="alt-sira"><Bag className="kucuk duz" onClick={p.kod!.vazgec}>Vazgeç</Bag></div>
    </Cerceve>
  );
}
