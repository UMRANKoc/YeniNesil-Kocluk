import { defineConfig } from 'vitest/config';
import { BaseSequencer, type TestSpecification } from 'vitest/node';

/** Dosyalar aynı sunucuyu kullanır: hep numara sırasıyla koşar. */
class Sirayla extends BaseSequencer {
  async sort(l: TestSpecification[]) {
    return [...l].sort((x, y) => x.moduleId.localeCompare(y.moduleId));
  }
}


export default defineConfig({
  test: {
    sequence: { sequencer: Sirayla },
    include: [process.env.ILK_YONETICI ? 'supabase/test/sunucu/kurulum.test.ts' : 'supabase/test/sunucu/[0-9]*.test.ts'],
    fileParallelism: false,
    testTimeout: 20_000,
    env: { VITE_SUPABASE_URL: 'http://localhost:55421', VITE_SUPABASE_ANAHTARI: process.env.ACIK_ANAHTAR ?? '', SUNUCU_ANAHTARI: process.env.SUNUCU_ANAHTARI ?? '' },
  },
});
