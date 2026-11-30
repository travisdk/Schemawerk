// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { defineConfig } from 'vitest/config';

/** Målingerne bag pnpm bench (ikke en del af pnpm verify). Kører én fil ad gangen, uden parallelitet. */
export default defineConfig({
  test: {
    root: 'bench',
    setupFiles: ['../vitest.setup.ts'],
    environment: 'node',
    include: ['src/**/*.bench.ts'],
    testTimeout: 60 * 60_000,
    hookTimeout: 60_000,
    fileParallelism: false,
    // Lange synkrone målinger (fx før optimering) blokerer arbejderen så længe, at vitests
    // interne statusbeskeder får timeout; det er ikke fejl i målingerne.
    dangerouslyIgnoreUnhandledErrors: true,
  },
});
