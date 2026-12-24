import { useEffect, useState } from 'react';

// Ekranda öğrenci adları var. Uygulamadan çıkılınca içerik hemen gizlenir,
// uzun süre dokunulmazsa kilitlenir.

export function useKilit(dakika: number) {
  const [kilitli, setKilitli] = useState(false);
  useEffect(() => {
    if (kilitli) return;
    let son = Date.now();
    const kok = document.documentElement;
    const bak = () => Date.now() - son >= dakika * 60_000 && setKilitli(true);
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
  }, [kilitli, dakika]);
  return [kilitli, () => setKilitli(false)] as const;
}
