// Config próprio do worker: o vitest da app (raiz) só inclui `src/**`.
// Correr da raiz: `npx vitest run --config backend/google-calendar-worker/vitest.config.ts`
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    globals: true,
    include: ['backend/google-calendar-worker/src/**/*.test.ts'],
  },
});
