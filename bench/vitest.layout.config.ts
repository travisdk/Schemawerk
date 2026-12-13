// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { defineConfig } from 'vitest/config';

/** Målingen af layoutkvalitet (pnpm layout:report); ikke en del af pnpm verify. */
export default defineConfig({
  test: {
    root: 'bench',
    setupFiles: ['../vitest.setup.ts'],
    environment: 'node',
    include: ['src/**/*.report.ts'],
    testTimeout: 30 * 60_000,
  },
});
