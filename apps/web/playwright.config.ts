// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { availableParallelism } from 'node:os';
import { defineConfig, devices } from '@playwright/test';

const PORT = 4317;
const DEMO_PORT = 4318;

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  globalSetup: './e2e/global-setup.ts',
  // Halvdelen af kernerne (Playwrights standard, sat her så det er et bevidst valg). Flere gav
  // ingen gevinst på 8 kerner og fik tidsfølsomme tests til at fejle.
  workers: Math.max(1, Math.floor(availableParallelism() / 2)),
  forbidOnly: Boolean(process.env.CI),
  // Ingen genforsøg, heller ikke i CI: en ustabil test har en årsag, der skal findes (CLAUDE.md).
  retries: 0,
  // I CI: GitHub-annotationer (fejlene vises på kørslen), listen i loggen og en HTML-rapport, der uploades ved fejl.
  reporter: process.env.CI ? [['github'], ['list'], ['html', { open: 'never' }]] : [['list']],
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'retain-on-failure',
    // Testene forventer engelske tekster, uanset maskinens sprog.
    locale: 'en-US',
    viewport: { width: 1400, height: 900 },
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1400, height: 900 } },
    },
    // Samme browsermotor som Tauri bruger på Linux (WebKitGTK) og macOS.
    // Køres serielt (--workers=1 i test:e2e): WebKit (WPE MiniBrowser) segfaulter ved parallelle workers på Linux.
    {
      name: 'webkit',
      use: { ...devices['Desktop Safari'], viewport: { width: 1400, height: 900 } },
    },
  ],
  // Testene kører mod produktionsbuildet (pnpm build køres af test:e2e-scriptet).
  // Demoen (pnpm build:demo) serveres under /app/, som på websitet; demo.spec.ts bruger den.
  webServer: [
    {
      command: `pnpm exec vite preview --port ${PORT} --strictPort`,
      url: `http://localhost:${PORT}`,
      reuseExistingServer: false,
      timeout: 60_000,
    },
    {
      command: `pnpm exec vite preview --port ${DEMO_PORT} --strictPort --base=/app/ --outDir ../../dist/demo`,
      url: `http://localhost:${DEMO_PORT}/app/`,
      reuseExistingServer: false,
      timeout: 60_000,
    },
  ],
});
