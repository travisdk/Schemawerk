// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramType } from '@schemawerk/core';
import { fromMermaidArchitecture } from './mermaid-import';
import { mermaidWarnings, toMermaidArchitecture } from './mermaid';
import { t } from './messages';

export const architectureTextFormats: Pick<DiagramType, 'textExports' | 'textImports'> = {
  textExports: [
    {
      id: 'mermaid',
      label: 'Mermaid',
      extension: 'mmd',
      mimeType: 'text/plain',
      export: toMermaidArchitecture,
      exportWarnings: mermaidWarnings,
    },
  ],
  textImports: [
    {
      id: 'mermaid-architecture',
      label: t('import.mermaid'),
      extensions: ['mmd', 'mermaid', 'md', 'txt'],
      placeholder: t('import.placeholder'),
      detect: (text) => /^\s*architecture(-beta)?\s*$/m.test(text),
      import: fromMermaidArchitecture,
    },
  ],
};
