import '@fontsource-variable/figtree/wght.css';
import './stil.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { hatirlatmayiDinle } from './ortak/bildirim';
import { kurulumuDinle } from './ortak/kurulum';
import { oturumuIzle } from './ortak/oturum';

kurulumuDinle();
oturumuIzle();
hatirlatmayiDinle();

createRoot(document.getElementById('kok')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      /* Site çevrimdışı açılmaz ama çalışır. */
    });
  });
}
