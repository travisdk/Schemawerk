import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';

export default tseslint.config(
  {
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      '**/coverage/**',
      '**/test-results/**',
      '**/playwright-report/**',
      'apps/desktop/src-tauri/**',
      // Hentede eksempelprojekter (pnpm fetch:samples); ikke vores kode.
      '.samples/**',
      // Kildekode som testdata til kodeimporten; den skal ikke selv overholde reglerne.
      'packages/code-sync/fixtures/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.strict,
  {
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: { ...globals.browser, ...globals.node },
    },
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      '@typescript-eslint/consistent-type-imports': 'error',
    },
  },
  {
    files: [
      'packages/editor/**/*.{ts,tsx}',
      'packages/*/src/react/**/*.{ts,tsx}',
      'packages/*/*/src/react/**/*.{ts,tsx}',
      'apps/**/*.{ts,tsx}',
    ],
    plugins: { 'react-hooks': reactHooks },
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'error',
    },
  },
  {
    // Størrelse og kompleksitet (se CLAUDE.md): advarsler, ikke fejl. `pnpm size:report` lister dem.
    rules: {
      'max-lines': ['warn', { max: 250, skipBlankLines: true, skipComments: true }],
      'max-lines-per-function': ['warn', { max: 60, skipBlankLines: true, skipComments: true }],
      complexity: ['warn', 15],
    },
  },
  {
    // Undtaget: tests, e2e, genererede filer og rene datatabeller (oversættelser).
    files: [
      '**/*.test.{ts,tsx,js,mjs}',
      '**/*.spec.{ts,tsx,js,mjs}',
      '**/e2e/**',
      '**/gen/**',
      '**/locales/**',
      // Søgeordene til ikonerne: en ren datatabel, som locales.
      'packages/shared/icons/src/keywords.ts',
    ],
    rules: { 'max-lines': 'off', 'max-lines-per-function': 'off', complexity: 'off' },
  },
  {
    // Kernen og de rene diagram-dele må ikke afhænge af React, DOM eller editoren.
    files: [
      'packages/core/src/**/*.ts',
      'packages/shared/diagram-common/src/*.ts',
      'packages/diagrams/*/src/*.ts',
    ],
    languageOptions: { globals: {} },
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            'react',
            'react-dom',
            '@xyflow/*',
            '@schemawerk/editor',
            '@schemawerk/editor/*',
          ],
        },
      ],
    },
  },
  {
    // Kernen kender ingen diagramtyper.
    files: ['packages/core/src/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            'react',
            'react-dom',
            '@xyflow/*',
            '@schemawerk/editor',
            '@schemawerk/editor/*',
            '@schemawerk/diagram-common',
            '@schemawerk/diagram-common/*',
            '@schemawerk/diagram-*',
          ],
        },
      ],
    },
  },
  {
    // Editoren taler kun med diagramtyper gennem DiagramType og importerer dem aldrig.
    files: ['packages/editor/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            '@schemawerk/diagram-*',
            '@schemawerk/diagram-common',
            '@schemawerk/diagram-common/*',
          ],
        },
      ],
    },
  },
);
