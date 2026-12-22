// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { EditorContext, EditorEffect, KeyBinding } from '@schemawerk/core';
import { freeformKeyboard } from '@schemawerk/diagram-common';
import { PROCESS_NODE } from './constants';
import { deleteEffect, newElementEffect, openLevel, upLevel } from './effects';
import { t } from './messages';
import { nodesAt } from './model';

/** Tab går kun mellem elementerne på det åbne niveau. */
const cycle =
  (step: 1 | -1) =>
  (ctx: EditorContext): EditorEffect | null => {
    const nodes = nodesAt(ctx.doc, ctx.scope ?? null);
    const index = nodes.findIndex((n) => n.id === ctx.selection);
    const start = step === 1 ? 0 : nodes.length - 1;
    const next = index < 0 ? start : (index + step + nodes.length) % nodes.length;
    const node = nodes[next];
    return node ? { select: node.id } : null;
  };

export const dfdKeyboard: readonly KeyBinding[] = [
  // Før de fælles taster, så deres Tab (alle niveauer) ikke rammes.
  { key: 'Tab', description: t('key.next'), run: cycle(1) },
  { key: 'Tab', shift: true, description: t('key.previous'), run: cycle(-1) },
  ...freeformKeyboard({ remove: deleteEffect }),
  {
    key: 'Insert',
    description: t('key.newProcess'),
    run: (c) => newElementEffect(c, PROCESS_NODE),
  },
  { key: 'ArrowDown', mod: true, description: t('key.openLevel'), run: openLevel },
  { key: 'ArrowUp', mod: true, description: t('key.upLevel'), run: upLevel },
];
