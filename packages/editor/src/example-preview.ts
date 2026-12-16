// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { exampleDocument, getLocale, type DiagramExample } from '@schemawerk/core';
import { currentTheme } from './export-actions';
import type { EditorDiagramType } from './types';

/** Et lille forhåndsbillede: eksemplet tegnet med typens egen SVG-eksport i det aktuelle tema. */
export function examplePreview(
  type: EditorDiagramType | undefined,
  example: DiagramExample,
): string | null {
  if (!type?.renderSvg) return null;
  try {
    const doc = exampleDocument(example, getLocale());
    const svg = type.renderSvg(doc, type.layout(doc), { theme: currentTheme(), padding: 16 });
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  } catch {
    return null;
  }
}
