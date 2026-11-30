// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { defineConfig } from 'vitest/config';

/**
 * Regressionstests for ydelse (pnpm test:perf, en del af pnpm verify). De kører
 * for sig selv og én fil ad gangen, så andre tests ikke forstyrrer tidsmålingerne.
 */
export default defineConfig({
  test: {
    root: 'bench',
    setupFiles: ['../vitest.setup.ts'],
    fileParallelism: false,
    environment: 'node',
    include: ['src/**/*.test.ts'],
    testTimeout: 60_000,
  },
});
