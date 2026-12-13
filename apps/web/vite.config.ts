// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { legalFiles } from '../../scripts/legal-files.mjs';
import pkg from './package.json' with { type: 'json' };

export default defineConfig({
  plugins: [react(), legalFiles()],
  // Versionen vises i Om-dialogen.
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  server: { port: 5173 },
  preview: { port: 4317, strictPort: true },
  build: { target: 'es2022', sourcemap: false },
});
