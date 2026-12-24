// Tarayıcı deposu kapalıysa (gizli pencere, dolu disk) site çökmez, bellekle sürer.

const ON_EK = 'yn.';

function depo(alan: 'localStorage' | 'sessionStorage') {
  const bellek = new Map<string, string>();
  return {
    oku<T>(anahtar: string): T | null {
      let ham: string | null | undefined;
      try {
        ham = window[alan].getItem(ON_EK + anahtar);
      } catch {
        /* belleğe düş */
      }
      ham ??= bellek.get(anahtar);
      if (!ham) return null;
      try {
        return JSON.parse(ham) as T;
      } catch {
        return null;
      }
    },
    yaz(anahtar: string, deger: unknown) {
      const ham = JSON.stringify(deger);
      try {
        window[alan].setItem(ON_EK + anahtar, ham);
        bellek.delete(anahtar);
      } catch {
        bellek.set(anahtar, ham);
      }
    },
    sil(anahtar: string) {
      bellek.delete(anahtar);
      try {
        window[alan].removeItem(ON_EK + anahtar);
      } catch {
        /* zaten yok */
      }
    },
    hepsiniSil() {
      bellek.clear();
      try {
        for (const a of Object.keys(window[alan])) if (a.startsWith(ON_EK)) window[alan].removeItem(a);
      } catch {
        /* zaten yok */
      }
    },
  };
}

export type Depo = ReturnType<typeof depo>;
export const kalici = depo('localStorage');
/** Tarayıcı sekmesi kapanınca silinir. */
export const gecici = depo('sessionStorage');
