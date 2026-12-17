// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramType } from '@schemawerk/core';
import { fromMermaidState, toMermaidState } from './mermaid';
import { fromPlantUmlState, toPlantUmlState } from './plantuml';
import { t } from './messages';

/** Typens eksport til og import fra tekstformater. */
export const stateTextFormats: Pick<DiagramType, 'textExports' | 'textImports'> = {
  textExports: [
    {
      id: 'plantuml',
      label: 'PlantUML',
      extension: 'puml',
      mimeType: 'text/plain',
      export: toPlantUmlState,
    },
    {
      id: 'mermaid',
      label: 'Mermaid',
      extension: 'mmd',
      mimeType: 'text/plain',
      export: toMermaidState,
    },
  ],
  textImports: [
    {
      id: 'plantuml-state',
      label: t('import.plantuml'),
      extensions: ['puml', 'plantuml', 'txt'],
      placeholder: t('import.plantumlPlaceholder'),
      import: fromPlantUmlState,
    },
    {
      id: 'mermaid-state',
      label: t('import.mermaid'),
      extensions: ['mmd', 'mermaid', 'md', 'txt'],
      placeholder: t('import.mermaidPlaceholder'),
      import: fromMermaidState,
    },
  ],
};
