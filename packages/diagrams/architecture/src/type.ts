// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  type DiagramType,
  type EditorContext,
  type EditorEffect,
  type Point,
} from '@schemawerk/core';
import {
  bulkDelete,
  bulkMove,
  freeformClipboard,
  freeformKeyboard,
  freeformLineStylesWith,
  resizeMethods,
} from '@schemawerk/diagram-common';
import { architectureActions, newElementEffect, pickIconEffect, removeEffect } from './actions';
import { connectionMethods, createAt, createEmptyDocument, decorationMethods } from './type-parts';
import { deleteArchElement, editElementText, setLinkText } from './commands';
import { moveElement, zoneDroppedIn } from './move';
import { ARCHITECTURE_TYPE_ID, COMPONENT_NODE, JUNCTION_NODE, ZONE_NODE } from './constants';
import { layoutArchitecture } from './layout';
import { t } from './messages';
import { descendantsOf, isZone } from './model';
import { architectureOverview } from './overview';
import { architecturePanel } from './panel';
import { architectureResizable } from './resize';
import { renderArchitectureSvg } from './svg';
import { architectureTextFormats } from './text-formats';
import { validateArchitecture } from './validate';

function moveEffect(ctx: EditorContext, id: string, to: Point): EditorEffect | null {
  const command = moveElement(ctx.doc, id, to);
  return command ? { command, select: id } : { select: id };
}

const bulkEdits = {
  moveElements: bulkMove((doc, _layout, id, to) => moveElement(doc, id, to), {
    layout: (doc) => layoutArchitecture(doc),
    contents: (doc, id) =>
      isZone(doc.nodes.find((n) => n.id === id)) ? descendantsOf(doc, id).map((n) => n.id) : null,
  }),
  deleteElements: bulkDelete((doc, _layout, id) => deleteArchElement(doc, id)),
};

export function createArchitectureType<TNodeComponent, TEdgeComponent = unknown>(
  nodeComponents: Readonly<Record<string, TNodeComponent>>,
  edgeComponents?: Readonly<Record<string, TEdgeComponent>>,
): DiagramType<TNodeComponent, TEdgeComponent> {
  return {
    id: ARCHITECTURE_TYPE_ID,
    displayName: t('type.name'),
    description: t('type.description'),
    icon: 'frame',
    createEmptyDocument,
    layout: (doc, options) => layoutArchitecture(doc, options),
    validate: validateArchitecture,
    nodeComponents,
    ...(edgeComponents ? { edgeComponents } : {}),
    keyboard: [
      ...freeformKeyboard({ remove: removeEffect, move: moveEffect }),
      {
        key: 'Insert',
        description: t('key.newComponent'),
        run: (ctx) => newElementEffect(ctx, COMPONENT_NODE),
      },
      { key: 'i', alt: true, description: t('key.pickIcon'), run: pickIconEffect },
    ],
    actions: architectureActions,
    sidePanel: architecturePanel,
    hints: [t('hint.doubleClick'), t('hint.dragDot'), t('hint.zone'), t('hint.rename')],
    editText(ctx, id, text) {
      if (ctx.doc.nodes.some((n) => n.id === id)) return editElementText(ctx.doc, id, text);
      return setLinkText(ctx.doc, id, text);
    },
    canEditText: (doc, id) => doc.nodes.find((n) => n.id === id)?.type !== JUNCTION_NODE,
    defaultSelection: (doc) => doc.nodes.find((n) => n.type !== ZONE_NODE)?.id ?? null,
    canDrag: (doc, id) => doc.nodes.some((n) => n.id === id),
    movesAlong: (doc, id) => descendantsOf(doc, id).map((n) => n.id),
    ...freeformClipboard,
    ...freeformLineStylesWith(architectureActions, 'add-component', 'add-person'),
    ...resizeMethods(architectureResizable),
    moveNode: moveEffect,
    dropContainer: (ctx, id, position) => zoneDroppedIn(ctx.doc, id, position),
    ...bulkEdits,
    ...connectionMethods,
    createAt,
    ...decorationMethods,
    ...architectureTextFormats,
    renderSvg: renderArchitectureSvg,
    overview: architectureOverview,
  };
}
