// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramType } from '@schemawerk/core';
import {
  freeformClipboard,
  freeformKeyboard,
  freeformLineStylesWith,
} from '@schemawerk/diagram-common';
import { flowchartActions } from './actions';
import { addAfter } from './add';
import { FLOWCHART_TYPE_ID } from './constants';
import { moveEffect, pickIconEffect, removeEffect } from './effects';
import { createEmptyDocument } from './empty';
import { flowchartLanes } from './lanes';
import { layoutFlowchart } from './layout';
import { t } from './messages';
import { roleOf } from './model';
import { flowchartOverview } from './overview';
import { flowchartPanel } from './panel';
import { flowchartTextFormats } from './formats/text-formats';
import { renderFlowchartSvg } from './svg';
import {
  bulkMethods,
  connectionMethods,
  createAt,
  decorationMethods,
  sizeMethods,
  textMethods,
} from './type-parts';
import { validateFlowchart } from './validate';

export function createFlowchartType<TNodeComponent, TEdgeComponent = unknown>(
  nodeComponents: Readonly<Record<string, TNodeComponent>>,
  edgeComponents?: Readonly<Record<string, TEdgeComponent>>,
): DiagramType<TNodeComponent, TEdgeComponent> {
  return {
    id: FLOWCHART_TYPE_ID,
    displayName: t('type.name'),
    description: t('type.description'),
    icon: 'diamond',
    createEmptyDocument,
    layout: (doc, options) => layoutFlowchart(doc, options),
    validate: validateFlowchart,
    nodeComponents,
    ...(edgeComponents ? { edgeComponents } : {}),
    keyboard: [
      ...freeformKeyboard({ remove: removeEffect, move: moveEffect }),
      { key: 'Insert', description: t('key.newStep'), run: (ctx) => addAfter(ctx, 'process') },
      { key: 'i', alt: true, description: t('key.pickIcon'), run: pickIconEffect },
    ],
    actions: flowchartActions,
    sidePanel: flowchartPanel,
    hints: [t('hint.connect'), t('hint.dragIntoLane'), t('hint.edit')],
    defaultSelection: (doc) =>
      doc.nodes.find((n) => roleOf(n) === 'start')?.id ?? doc.nodes[0]?.id ?? null,
    canDrag: (doc, id) => doc.nodes.some((n) => n.id === id),
    moveNode: moveEffect,
    dropContainer: (ctx, id, position) => flowchartLanes.droppedIn(ctx.doc, id, position),
    ...freeformClipboard,
    ...freeformLineStylesWith(flowchartActions, 'add-process', 'add-decision', 'add-end'),
    ...bulkMethods,
    ...sizeMethods,
    ...connectionMethods,
    ...textMethods,
    ...decorationMethods,
    createAt,
    ...flowchartTextFormats,
    renderSvg: renderFlowchartSvg,
    overview: flowchartOverview,
  };
}
