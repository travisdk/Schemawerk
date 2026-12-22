// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { defineProject } from 'vitest/config';

export default defineProject({
  test: {
    name: 'pdf',
    setupFiles: ['../../../vitest.setup.ts'],
    environment: 'node',
    include: ['src/**/*.test.ts'],
    testTimeout: 60000,
  },
});
