// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { freeformLineStylesWith } from '@schemawerk/diagram-common';
import type { DiagramAction, EditorContext, EditorEffect } from '@schemawerk/core';
import { addClass } from './commands';
import { t } from './messages';

/** Et nyt element af en stereotype; editoren flytter det hen til slippunktet. */
const newWith =
  (stereotype: 'interface' | 'enumeration') =>
  (ctx: EditorContext): EditorEffect => {
    const { command, nodeId } = addClass(ctx.doc, { at: { x: 0, y: 0 }, spec: { stereotype } });
    return { command, select: nodeId, edit: { nodeId, fresh: true } };
  };

const stereotyped: readonly DiagramAction[] = [
  {
    id: 'add-interface',
    label: t('action.newInterface'),
    icon: 'square-plus',
    isEnabled: () => true,
    run: newWith('interface'),
  },
  {
    id: 'add-enum',
    label: t('action.newEnum'),
    icon: 'square-plus',
    isEnabled: () => true,
    run: newWith('enumeration'),
  },
];

/** Klasse (typens egen handling), interface og enum. */
export const classDropChoices = (actions: readonly DiagramAction[]) =>
  freeformLineStylesWith([...actions, ...stereotyped], 'add-class', 'add-interface', 'add-enum');
