// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { defineProject } from 'vitest/config';

export default defineProject({
  test: {
    name: 'cli',
    environment: 'node',
    include: ['src/**/*.test.ts'],
    testTimeout: 30000,
    setupFiles: ['src/testing/config-dir.ts'],
  },
});
