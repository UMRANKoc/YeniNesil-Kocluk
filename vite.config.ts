import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  // Göreli adres: site hangi klasörden yayımlanırsa yayımlansın çalışır.
  base: './',
  plugins: [
    react(),
    VitePWA({
      // Yeni sürüm, site bir sonraki açılışta gelir. Açık sayfa yenilenip yazılanlar silinmez.
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['simge.svg', 'apple-touch-icon.png'],
      workbox: {
        globPatterns: ['**/*.{js,css,html,woff2}'],
        // PDF okuyucu yalnız karne yüklerken, internetten iner.
        globIgnores: ['**/pdf*', 'bildirim.js'],
        // Hatırlatma bildirimini gösterir (public/bildirim.js).
        importScripts: ['bildirim.js'],
      },
      manifest: {
        id: './',
        name: 'Yeni Nesil Koçluk',
        short_name: 'Yeni Nesil',
        description: 'LGS ve YKS öğrencileri için koçluk',
        lang: 'tr',
        start_url: './',
        scope: './',
        display: 'standalone',
        orientation: 'portrait',
        theme_color: '#0B5563',
        background_color: '#EDF2F4',
        icons: [
          { src: 'simge-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'simge-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'simge-maske-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
});
