import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['supabase/test/sunucu/*.test.ts'],
    fileParallelism: false,
    testTimeout: 20_000,
    env: { VITE_SUPABASE_URL: 'http://localhost:55421', VITE_SUPABASE_ANAHTARI: process.env.ACIK_ANAHTAR ?? '', SUNUCU_ANAHTARI: process.env.SUNUCU_ANAHTARI ?? '' },
  },
});
