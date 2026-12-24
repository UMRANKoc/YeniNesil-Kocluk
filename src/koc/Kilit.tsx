import { useEffect, useState } from 'react';
import { oturumKapat, type Oturum } from '../ortak/oturum';
import { Bag, Dugme, useIslem } from '../ortak/parcalar';
import { servis } from '../servis';

// Ekranda öğrenci adları var. Uygulamadan çıkılınca içerik hemen gizlenir,
// uzun süre dokunulmazsa kilitlenir.
const KILIT_DAKIKA = 10;

/** Kilitliyken ekranın yerine çizilecek parça. */
export function useKilit(oturum: Oturum) {
  const [kilitli, setKilitli] = useState(false);
  useEffect(() => {
    if (kilitli) return;
    let son = Date.now();
    const kok = document.documentElement;
    const bak = () => Date.now() - son >= KILIT_DAKIKA * 60_000 && setKilitli(true);
    const dokundu = () => {
      bak();
      son = Date.now();
    };
    const gorunum = () => {
      bak();
      kok.classList.toggle('gizli', document.visibilityState === 'hidden');
    };
    const t = setInterval(bak, 5000);
    for (const o of ['pointerdown', 'keydown']) window.addEventListener(o, dokundu, true);
    document.addEventListener('visibilitychange', gorunum);
    return () => {
      clearInterval(t);
      kok.classList.remove('gizli');
      for (const o of ['pointerdown', 'keydown']) window.removeEventListener(o, dokundu, true);
      document.removeEventListener('visibilitychange', gorunum);
    };
  }, [kilitli]);
  return kilitli ? <Kilit oturum={oturum} ac={() => setKilitli(false)} /> : null;
}

function Kilit({ oturum, ac }: { oturum: Oturum; ac: () => void }) {
  const is = useIslem();
  return (
    <main className="kilit">
      <svg aria-hidden="true" width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4" /></svg>
      <h1>Ekran gizlendi</h1>
      <p>Yarım kalan yazın duruyor.</p>
      {is.uyari && <p role="alert" className="uyari">{is.uyari.metin}</p>}
      <Dugme bos kapali={is.mesgul} onClick={() => is.calistir(() => servis.yenidenDogrula(oturum), (oldu) => (oldu ? ac() : is.uyar('Doğrulanamadı. Yeniden dene.')))}>Kilidi aç</Dugme>
      <Bag onClick={oturumKapat}>Çıkış yap</Bag>
    </main>
  );
}
