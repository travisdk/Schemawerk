// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defineProject } from 'vitest/config';

export default defineProject({
  test: {
    name: 'cli',
    environment: 'node',
    include: ['src/**/*.test.ts'],
    testTimeout: 30000,
    // Testene må aldrig skrive i brugerens egne indstillinger.
    env: { SCHEMAWERK_CONFIG_DIR: join(tmpdir(), `schemawerk-cli-test-${process.pid}`) },
  },
});
