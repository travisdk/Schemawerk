// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramType } from '@schemawerk/core';
import { fromMermaidClass, toMermaidClass } from './mermaid';
import { fromPlantUml, toPlantUml } from './plantuml';
import { t } from './messages';

/** Typens eksport til og import fra tekstformater. */
export const classTextFormats: Pick<DiagramType, 'textExports' | 'textImports'> = {
  textExports: [
    {
      id: 'plantuml',
      label: 'PlantUML',
      extension: 'puml',
      mimeType: 'text/plain',
      export: toPlantUml,
    },
    {
      id: 'mermaid',
      label: 'Mermaid',
      extension: 'mmd',
      mimeType: 'text/plain',
      export: toMermaidClass,
    },
  ],
  textImports: [
    {
      id: 'plantuml',
      label: t('import.plantuml'),
      extensions: ['puml', 'plantuml', 'txt'],
      placeholder: t('import.plantumlPlaceholder'),
      import: fromPlantUml,
    },
    {
      id: 'mermaid-class',
      label: t('import.mermaid'),
      extensions: ['mmd', 'mermaid', 'md', 'txt'],
      placeholder: t('import.mermaidPlaceholder'),
      import: fromMermaidClass,
    },
  ],
};
