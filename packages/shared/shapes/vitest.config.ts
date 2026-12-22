// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { defineProject } from 'vitest/config';

export default defineProject({
  test: {
    name: 'shapes',
    setupFiles: ['../../../vitest.setup.ts'],
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
