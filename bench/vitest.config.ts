// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { defineProject } from 'vitest/config';

/** Regressionstests for ydelse (en del af pnpm verify). */
export default defineProject({
  test: {
    name: 'bench',
    setupFiles: ['../vitest.setup.ts'],
    environment: 'node',
    include: ['src/**/*.test.ts'],
    testTimeout: 60_000,
  },
});
