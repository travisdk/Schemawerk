// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramType } from '@schemawerk/core';
import { t } from './messages';
import { fromMermaidActivity, toMermaidActivity } from './mermaid';

/** Typens eksport til og import fra tekstformater. */
export const activityTextFormats: Pick<DiagramType, 'textExports' | 'textImports'> = {
  textExports: [
    {
      id: 'mermaid',
      label: 'Mermaid',
      extension: 'mmd',
      mimeType: 'text/plain',
      export: toMermaidActivity,
    },
  ],
  textImports: [
    {
      id: 'mermaid-activity',
      label: t('import.mermaid'),
      extensions: ['mmd', 'mermaid', 'md', 'txt'],
      placeholder: t('import.mermaidPlaceholder'),
      import: fromMermaidActivity,
    },
  ],
};
