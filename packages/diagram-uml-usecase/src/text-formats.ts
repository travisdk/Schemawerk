// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramType } from '@schemawerk/core';
import { fromPlantUmlUseCase, toPlantUmlUseCase } from './plantuml';
import { t } from './messages';

/** Typens eksport til og import fra tekstformater. */
export const useCaseTextFormats: Pick<DiagramType, 'textExports' | 'textImports'> = {
  textExports: [
    {
      id: 'plantuml',
      label: 'PlantUML',
      extension: 'puml',
      mimeType: 'text/plain',
      export: toPlantUmlUseCase,
    },
  ],
  textImports: [
    {
      id: 'plantuml-usecase',
      label: t('import.plantuml'),
      extensions: ['puml', 'plantuml', 'txt'],
      placeholder: t('import.plantumlPlaceholder'),
      import: fromPlantUmlUseCase,
    },
  ],
};
