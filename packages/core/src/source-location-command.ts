// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { Command } from './commands';
import type { DiagramDocument } from './model';

/** Metadata med (eller uden) filens relative kildesti. */
export function withCodeSource(
  doc: DiagramDocument,
  codeSource: readonly string[] | undefined,
): DiagramDocument {
  const { codeSource: _old, ...metadata } = doc.metadata;
  return { ...doc, metadata: codeSource ? { ...metadata, codeSource } : metadata };
}

/** Sætter eller fjerner den relative kildesti som et fortrydeligt trin. */
export function setCodeSourceCommand(
  codeSource: readonly string[] | undefined,
  label: string,
): Command {
  return {
    label,
    apply(doc) {
      return {
        doc: withCodeSource(doc, codeSource),
        inverse: setCodeSourceCommand(doc.metadata.codeSource, label),
      };
    },
  };
}
