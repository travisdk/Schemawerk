import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Tauri forventer en fast port og skal ikke have skærmen ryddet.
export default defineConfig({
  plugins: [react()],
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
    watch: { ignored: ['**/src-tauri/**'] },
  },
  envPrefix: ['VITE_', 'TAURI_ENV_'],
  build: {
    target: 'es2022',
    sourcemap: true,
  },
});
