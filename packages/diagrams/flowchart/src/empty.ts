// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { createDocument, createId, type DiagramDocument, type DiagramType } from '@schemawerk/core';
import type { ShapeId } from '@schemawerk/shapes';
import { addShape, connectFlow } from './commands';
import { FLOWCHART_TYPE_ID } from './constants';
import { t } from './messages';

/** Start, et trin, en beslutning med «Ja» og «Nej», og en slut. */
function starter(doc: DiagramDocument): DiagramDocument {
  const steps: [ShapeId, string, 'start' | 'end' | null, number][] = [
    ['terminator', t('default.start'), 'start', 0],
    ['process', t('default.process'), null, 112],
    ['decision', t('default.decision'), null, 224],
    ['terminator', t('default.end'), 'end', 384],
  ];
  let current = doc;
  const ids: string[] = [];
  for (const [shape, text, role, y] of steps) {
    // Centreret om en fælles akse (x = 95), så forløbet står lige.
    const width = shape === 'decision' ? 190 : 110;
    const added = addShape(shape, text, { x: 95 - width / 2, y }, { role });
    current = added.command.apply(current).doc;
    ids.push(added.nodeId);
  }
  const pairs: [number, number, string | null][] = [
    [0, 1, null],
    [1, 2, null],
    [2, 3, t('relation.yes')],
    [2, 1, t('relation.no')],
  ];
  for (const [from, to, label] of pairs) {
    const link = connectFlow(current, ids[from] ?? '', ids[to] ?? '', label);
    if (link) current = link.command.apply(current).doc;
  }
  return current;
}

export const createEmptyDocument: DiagramType['createEmptyDocument'] = (options = {}) =>
  starter(
    createDocument({
      id: options.id ?? createId('doc'),
      diagramType: FLOWCHART_TYPE_ID,
      title: options.title ?? t('type.untitled'),
      ...(options.now ? { now: options.now } : {}),
    }),
  );
