import { useSyncExternalStore } from 'react';

// Android'de Chrome, siteyi ana ekrana eklemek için kendi penceresini verir.
// iPhone'da böyle bir pencere yok, öğrenci tarifi okur.

interface KurulumOlayi extends Event {
  prompt(): Promise<void>;
}

let olay: KurulumOlayi | null = null;
const dinleyen = new Set<() => void>();
const kur = (o: KurulumOlayi | null) => {
  olay = o;
  dinleyen.forEach((f) => f());
};

export function kurulumuDinle() {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    kur(e as KurulumOlayi);
  });
  window.addEventListener('appinstalled', () => kur(null));
}

export function useKurulum() {
  const o = useSyncExternalStore(
    (f) => {
      dinleyen.add(f);
      return () => dinleyen.delete(f);
    },
    () => olay,
  );
  return o && (() => void o.prompt().finally(() => kur(null)));
}
