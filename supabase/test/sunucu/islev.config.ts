import { defineConfig } from 'vite';

export default defineConfig({
  ssr: { noExternal: true, target: 'webworker' },
  build: { ssr: 'supabase/functions/giris/index.ts', outDir: '/tmp/kocluk-deneme/islev', emptyOutDir: true, rollupOptions: { output: { entryFileNames: 'index.js' } } },
});
