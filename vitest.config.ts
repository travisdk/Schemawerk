import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Kun web-appen har unit-tests; desktop testes ende-til-ende (apps/desktop/e2e).
    projects: ['packages/*', 'apps/web', 'bench'],
  },
});
