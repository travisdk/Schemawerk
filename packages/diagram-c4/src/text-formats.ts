// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramType } from '@schemawerk/core';
import { exportMermaid, exportNotes, exportPlantUml } from './text-export';
import { importMacros, isMermaidC4, isPlantUml } from './text-import';
import { t } from './messages';

/** Tekstformaterne: C4-PlantUML og Mermaid C4. Det der ikke kan vises, nævnes før eksporten. */
export const c4TextFormats: Pick<DiagramType, 'textExports' | 'textImports'> = {
  textExports: [
    {
      id: 'c4plantuml',
      label: 'C4-PlantUML',
      extension: 'puml',
      mimeType: 'text/plain',
      export: exportPlantUml,
      exportWarnings: (doc) => exportNotes(doc, false),
    },
    {
      id: 'mermaid-c4',
      label: 'Mermaid C4',
      extension: 'mmd',
      mimeType: 'text/plain',
      export: exportMermaid,
      exportWarnings: (doc) => exportNotes(doc, true),
    },
  ],
  textImports: [
    {
      id: 'c4plantuml',
      label: t('import.c4plantuml'),
      extensions: ['puml', 'plantuml', 'txt', 'md'],
      placeholder: t('import.placeholder'),
      detect: isPlantUml,
      import: importMacros,
    },
    {
      id: 'mermaid-c4',
      label: t('import.mermaid'),
      extensions: ['mmd', 'mermaid', 'md', 'txt'],
      placeholder: t('import.placeholder'),
      detect: isMermaidC4,
      import: importMacros,
    },
  ],
};
