import { defineConfig } from 'vitest/config';

// supabase/test/sunucu ayrı çalışır, Docker ister.
export default defineConfig({ test: { include: ['src/**/*.test.ts'] } });
