import { defineConfig } from 'vite';

const ad = process.env.ISLEV_ADI ?? 'giris';

export default defineConfig({
  ssr: { noExternal: true, target: 'webworker' },
  build: { ssr: `supabase/functions/${ad}/index.ts`, outDir: `/tmp/kocluk-deneme/${ad}`, emptyOutDir: true, rollupOptions: { output: { entryFileNames: 'index.js' } } },
});
