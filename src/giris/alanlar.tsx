import { useState, type ComponentProps } from 'react';
import { Bag } from '../ortak/parcalar';
import type { Cihaz } from '../servis';

type Girdi = Omit<ComponentProps<'input'>, 'onChange' | 'value'> & { ad: string; deger: string; yaz: (v: string) => void };

export function Alan({ id, ad, deger, yaz, ...p }: Girdi) {
  return (
    <div className="alan">
      <label className="alan-ust" htmlFor={id}>{ad}</label>
      <input id={id} type="text" maxLength={80} autoCapitalize="none" autoCorrect="off" spellCheck={false} {...p} value={deger} onChange={(e) => yaz(e.target.value)} />
    </div>
  );
}

export const KodAlani = ({ yaz, ...p }: Omit<Girdi, 'ad'>) => (
  <Alan ad="Kod" id="kod" className="kod" inputMode="numeric" autoComplete="one-time-code" {...p} maxLength={undefined} yaz={(v) => yaz(v.replace(/\D/g, '').slice(0, 6))} />
);

/** Şifre belirlerken açık, her günkü girişte gizli gelir. */
export function SifreAlani({ deger, yaz, yeni, not }: { deger: string; yaz: (v: string) => void; yeni?: boolean; not?: string }) {
  const [goster, setGoster] = useState(!!yeni);
  return (
    <div className="alan">
      <div className="alan-ust">
        <label htmlFor="sifre">Şifre</label>
        <Bag className="kucuk" onClick={() => setGoster(!goster)}>{goster ? 'Gizle' : 'Şifreyi göster'}</Bag>
      </div>
      <input
        id="sifre"
        name="password"
        type={goster ? 'text' : 'password'}
        autoComplete={yeni ? 'new-password' : 'current-password'}
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        maxLength={200}
        value={deger}
        onChange={(e) => yaz(e.target.value)}
        aria-describedby={not ? 'sifre-not' : undefined}
      />
      {not && <p id="sifre-not" className="not">{not}</p>}
    </div>
  );
}

export function CihazSorusu({ deger, sec, siz }: { deger: Cihaz | ''; sec: (c: Cihaz) => void; siz: boolean }) {
  const secenek = (id: Cihaz, ad: string, not: string) => (
    <label className="secim">
      <input type="radio" name="cihaz" checked={deger === id} onChange={() => sec(id)} />
      <span><strong>{ad}</strong><small>{not}</small></span>
    </label>
  );
  return (
    <fieldset className="cihaz">
      <legend>Bu cihazı kim kullanıyor?</legend>
      {secenek('ben', 'Yalnız ben', '30 gün şifre sormayız.')}
      {secenek('ortak', 'Başkaları da kullanıyor', siz ? 'Şifrenizi tarayıcıya kaydetmeyin. İşiniz bitince Çıkış yap\'a dokunun.' : 'Şifreni tarayıcıya kaydetme. İşin bitince Çıkış yap\'a dokun.')}
    </fieldset>
  );
}

export const cihazEksik = (siz: boolean) => `Bu cihazı kim kullanıyor, seçer ${siz ? 'misiniz' : 'misin'}?`;
