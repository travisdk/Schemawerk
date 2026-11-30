// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { defineConfig, devices } from '@playwright/test';

/** Ydelsesmålinger i browseren (pnpm bench), kun Chromium og én test ad gangen. */
const PORT = 4318;

export default defineConfig({
  testDir: './bench',
  testMatch: '**/*.bench.ts',
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${PORT}`,
    locale: 'en-US',
    ...devices['Desktop Chrome'],
    viewport: { width: 1400, height: 900 },
  },
  webServer: {
    command: `pnpm exec vite preview --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
