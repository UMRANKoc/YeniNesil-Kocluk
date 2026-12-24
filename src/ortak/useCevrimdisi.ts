import { useSyncExternalStore } from 'react';

export const useCevrimdisi = () =>
  useSyncExternalStore(
    (f) => {
      for (const o of ['online', 'offline']) window.addEventListener(o, f);
      return () => {
        for (const o of ['online', 'offline']) window.removeEventListener(o, f);
      };
    },
    () => !navigator.onLine,
  );
