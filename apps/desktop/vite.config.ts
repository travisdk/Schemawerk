// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { legalFiles } from '../../scripts/legal-files.mjs';
import pkg from './package.json' with { type: 'json' };

// Tauri forventer en fast port (samme som devUrl i tauri.conf.json) og skal ikke have skærmen ryddet.
// 1420 er Tauris standard, som andre projekter også bruger.
export default defineConfig({
  plugins: [react(), legalFiles()],
  // Versionen vises i Om-dialogen.
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  clearScreen: false,
  server: {
    port: 1450,
    strictPort: true,
    watch: { ignored: ['**/src-tauri/**'] },
  },
  envPrefix: ['VITE_', 'TAURI_ENV_'],
  build: {
    target: 'es2022',
    sourcemap: false,
  },
});
