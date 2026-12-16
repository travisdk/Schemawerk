// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramType, DiagramDocument, LevelStep, PrintLevel } from '@schemawerk/core';

/** Det sidste trin på stien: navnet på niveauet, fx «1.1 Tag ordre». */
export const levelTitle = (path: readonly LevelStep[]): string => path.at(-1)?.label ?? '';

/** Alle niveauer til en udskrift eller eksport; null for diagramtyper uden niveauer. */
export function levelSheets(type: DiagramType, doc: DiagramDocument): PrintLevel[] | null {
  const levels = type.levels;
  if (!levels) return null;
  return levels.scopes(doc).map((scope) => ({ scope, title: levelTitle(levels.path(doc, scope)) }));
}
