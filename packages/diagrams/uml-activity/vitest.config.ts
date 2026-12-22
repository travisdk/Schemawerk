// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { defineProject } from 'vitest/config';

export default defineProject({
  test: {
    name: 'diagram-uml-activity',
    setupFiles: ['../../../vitest.setup.ts'],
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
