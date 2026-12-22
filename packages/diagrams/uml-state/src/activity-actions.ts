// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { type DiagramAction, type EditorContext, type EditorEffect } from '@schemawerk/core';
import { selectedNode } from '@schemawerk/diagram-common';
import { formatStateText, setStateText } from './commands';
import { STATE_NODE } from './constants';
import { activitiesOf } from './layout';
import { t } from './messages';

/** Aktivitetsknapperne «Aktivitet ▾»: entry, do og exit på den valgte tilstand. */

/**
 * Indsætter en aktivitet (`entry /`, `do /` eller `exit /`) sidst i den valgte tilstand og åbner
 * redigeringen med markøren på den nye linje, så handlingen kan skrives med det samme.
 */
function activityEffect(kind: string) {
  return (ctx: EditorContext): EditorEffect | null => {
    const node = selectedNode(ctx);
    if (node?.type !== STATE_NODE) return null;
    const activities = activitiesOf(node);
    const command = setStateText(
      ctx.doc,
      node.id,
      formatStateText({ name: node.text, activities: [...activities, `${kind} /`] }),
    );
    if (!command) return null;
    return {
      command,
      edit: { nodeId: node.id, focus: `list:activities:${activities.length}:end` },
    };
  };
}

const ACTIVITY_KINDS = ['entry', 'do', 'exit'] as const;

export const activityActions: readonly DiagramAction[] = ACTIVITY_KINDS.map((kind) => ({
  id: `activity-${kind}`,
  group: t('action.activity'),
  label: kind,
  isEnabled: (ctx: EditorContext) => selectedNode(ctx)?.type === STATE_NODE,
  run: activityEffect(kind),
}));
