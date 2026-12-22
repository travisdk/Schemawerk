// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramType } from '@schemawerk/core';
import { t } from '../messages';
import { mermaidExportWarnings, toMermaidFlowchart } from './mermaid-export';
import { fromMermaidFlowchart } from './mermaid-import';
import { plantUmlExportWarnings, toPlantUmlFlowchart } from './plantuml-export';
import { fromPlantUmlFlowchart } from './plantuml-import';

/** Typens eksport til og import fra tekstformater. */
export const flowchartTextFormats: Pick<DiagramType, 'textExports' | 'textImports'> = {
  textExports: [
    {
      id: 'mermaid',
      label: 'Mermaid',
      extension: 'mmd',
      mimeType: 'text/plain',
      export: toMermaidFlowchart,
      exportWarnings: mermaidExportWarnings,
    },
    {
      id: 'plantuml',
      label: 'PlantUML',
      extension: 'puml',
      mimeType: 'text/plain',
      export: toPlantUmlFlowchart,
      exportWarnings: plantUmlExportWarnings,
    },
  ],
  textImports: [
    {
      id: 'mermaid-flowchart',
      label: t('import.mermaid'),
      extensions: ['mmd', 'mermaid', 'md', 'txt'],
      placeholder: t('import.mermaidPlaceholder'),
      import: fromMermaidFlowchart,
    },
    {
      id: 'plantuml-flowchart',
      label: t('import.plantuml'),
      extensions: ['puml', 'plantuml', 'pu', 'txt'],
      placeholder: t('import.plantumlPlaceholder'),
      import: fromPlantUmlFlowchart,
    },
  ],
};
