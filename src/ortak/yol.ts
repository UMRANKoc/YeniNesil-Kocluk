import { useSyncExternalStore } from 'react';

// Adres '#' ile tutulur: giriş bağlantısındaki kod sunucu kayıtlarına düşmez.

const oku = () => location.hash.replace(/^#\/?/, '');

export function useYol() {
  return useSyncExternalStore(
    (f) => {
      window.addEventListener('hashchange', f);
      return () => window.removeEventListener('hashchange', f);
    },
    oku,
  );
}

/** Geri tuşuyla önceki sayfaya (örneğin kullanılmış bağlantıya) dönülmez. */
export const yerineGit = (yol: string) => location.replace('#/' + yol);

export const git = (yol: string) => void (location.hash = '/' + yol);
