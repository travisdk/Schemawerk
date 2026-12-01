// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { Command } from './commands';
import type { DiagramDocument } from './model';

/**
 * Erstatter hele dokumentets indhold (noder, kanter, stilarter og metadata) i ét trin, så en
 * ændring udefra (fx en AI der redigerer filen) kan fortrydes med ét undo. Dokumentets id og
 * diagramtype bevares; skifter typen, indlæses filen som et nyt dokument i stedet.
 */
export function replaceDocument(next: DiagramDocument, label: string): Command {
  return {
    label,
    apply(doc) {
      const replaced: DiagramDocument = {
        ...next,
        id: doc.id,
        diagramType: doc.diagramType,
      };
      return { doc: replaced, inverse: replaceDocument(doc, label) };
    },
  };
}
