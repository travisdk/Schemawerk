// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramAction, EditorContext, EditorEffect } from '@schemawerk/core';
import { addElse, setFragmentOperator, wrapInFragment } from './fragments';
import { insertEmptyFragment } from './fragments-empty';
import { FRAGMENT_NODE, FRAGMENT_OPERATORS, MESSAGES, REF_EDGE } from './constants';
import { t } from './messages';

/** En række i tiden: en besked eller en ref-ramme. */
export const selectedRow = (ctx: EditorContext) =>
  ctx.selection
    ? ctx.doc.edges.find(
        (e) => e.id === ctx.selection && (MESSAGES[e.type] !== undefined || e.type === REF_EDGE),
      )
    : undefined;
export const selectedFragment = (ctx: EditorContext) =>
  ctx.selection
    ? ctx.doc.nodes.find((n) => n.id === ctx.selection && n.type === FRAGMENT_NODE)
    : undefined;

/** Rammer den valgte besked ind, eller skifter typen på den valgte ramme. */
export function frameAction(operator: string): DiagramAction {
  const info = FRAGMENT_OPERATORS[operator];
  return {
    id: `frame-${operator}`,
    label: info?.label ?? operator,
    icon: 'frame',
    group: t('action.frameGroup'),
    isEnabled: (ctx) => {
      const fragment = selectedFragment(ctx);
      if (fragment) return setFragmentOperator(ctx.doc, fragment.id, operator) !== null;
      return true;
    },
    disabledReason: () => t('reason.frameType'),
    run(ctx) {
      const fragment = selectedFragment(ctx);
      if (fragment) {
        const command = setFragmentOperator(ctx.doc, fragment.id, operator);
        return command ? { command } : null;
      }
      const message = selectedRow(ctx);
      const result = message
        ? wrapInFragment(ctx.doc, message.id, operator)
        : insertEmptyFragment(operator);
      if (!result) return null;
      return {
        command: result.command,
        select: result.fragmentId,
        ...(info?.guard ? { edit: { nodeId: result.fragmentId } } : {}),
      };
    },
  };
}

export function newElse(ctx: EditorContext): EditorEffect | null {
  const message = selectedRow(ctx);
  const result = message ? addElse(ctx.doc, message.id) : null;
  return result
    ? {
        command: result.command,
        select: result.elseId,
        edit: { nodeId: result.elseId, fresh: true },
      }
    : null;
}
