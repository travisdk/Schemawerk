import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Web, kommandolinjen og desktops hjælpere har unit-tests; selve desktop-appen testes ende-til-ende (apps/desktop/e2e).
    projects: ['packages/*', 'apps/web', 'apps/cli', 'apps/desktop', 'scripts'],
  },
});
