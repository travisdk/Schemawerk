// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramType } from '@schemawerk/core';
import { fromMermaidSequence, toMermaidSequence } from './mermaid';
import { fromPlantUmlSequence, toPlantUmlSequence } from './plantuml';
import { t } from './messages';

/** Typens eksport til og import fra tekstformater. */
export const sequenceTextFormats: Pick<DiagramType, 'textExports' | 'textImports'> = {
  textExports: [
    {
      id: 'plantuml',
      label: 'PlantUML',
      extension: 'puml',
      mimeType: 'text/plain',
      export: toPlantUmlSequence,
    },
    {
      id: 'mermaid',
      label: 'Mermaid',
      extension: 'mmd',
      mimeType: 'text/plain',
      export: toMermaidSequence,
    },
  ],
  textImports: [
    {
      id: 'plantuml-sequence',
      label: t('import.plantuml'),
      extensions: ['puml', 'plantuml', 'txt'],
      placeholder: t('import.plantumlPlaceholder'),
      import: fromPlantUmlSequence,
    },
    {
      id: 'mermaid-sequence',
      label: t('import.mermaid'),
      extensions: ['mmd', 'mermaid', 'md', 'txt'],
      placeholder: t('import.mermaidPlaceholder'),
      import: fromMermaidSequence,
    },
  ],
};
