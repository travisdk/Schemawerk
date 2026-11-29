// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { defineProject } from 'vitest/config';

export default defineProject({
  test: {
    name: 'diagram-uml-sequence',
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
