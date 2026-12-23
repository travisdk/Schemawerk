// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramType, EditorContext, EditorEffect, KeyBinding, Point } from '@schemawerk/core';
import {
  bulkDelete,
  bulkMove,
  freeformClipboard,
  freeformKeyboard,
  freeformLineStylesWith,
} from '@schemawerk/diagram-common';
import {
  c4Actions,
  newElementEffect,
  openLevel,
  pickIconEffect,
  removeEffect,
  upLevel,
} from './actions';
import { deleteC4Element, editElementText, setLinkText } from './commands';
import { C4_TYPE_ID } from './constants';
import { c4Levels } from './levels';
import { layoutC4 } from './layout';
import { t } from './messages';
import { moveElement, boundaryUnder } from './move';
import { isBoundary, isElement, membersOf } from './model';
import { c4Overview } from './overview';
import { c4Panel } from './panel';
import { defaultTypeAt, levelKindOf } from './rules';
import { renderC4Svg } from './svg';
import { c4TextFormats } from './text-formats';
import { validateC4 } from './validate';
import { connectionMethods, createAt, createEmptyDocument, decorationMethods } from './type-parts';

function moveEffect(ctx: EditorContext, id: string, to: Point): EditorEffect | null {
  const command = moveElement(ctx, id, to);
  return command ? { command, select: id } : { select: id };
}

const allIds = (doc: { readonly nodes: readonly { readonly id: string }[] }) =>
  new Set(doc.nodes.map((n) => n.id));

const bulkEdits = {
  moveElements: bulkMove(
    (doc, layout, id, to) => moveElement({ doc, layout, selection: null }, id, to),
    {
      layout: (doc) => layoutC4(doc),
      contents: (doc, id) =>
        isBoundary(doc.nodes.find((n) => n.id === id))
          ? membersOf(doc, id, allIds(doc)).map((n) => n.id)
          : null,
    },
  ),
  deleteElements: bulkDelete((doc, _layout, id) => deleteC4Element(doc, id)),
};

/** Insert: et element af det hyppigste slags på niveauet. */
const insertKey: KeyBinding = {
  key: 'Insert',
  description: t('key.newComponent'),
  run: (ctx) => newElementEffect(ctx, defaultTypeAt(levelKindOf(ctx.doc, ctx.scope ?? null))),
};

const levelKeys: readonly KeyBinding[] = [
  { key: 'ArrowDown', mod: true, description: t('key.levelDown'), run: openLevel },
  { key: 'ArrowUp', mod: true, description: t('key.levelUp'), run: upLevel },
];

/** Alt+I: ikonvælgeren for det markerede element (samme genvej som i Arkitekturoversigten). */
const iconKey: KeyBinding = {
  key: 'i',
  alt: true,
  description: t('key.pickIcon'),
  run: pickIconEffect,
};

const keyboard: readonly KeyBinding[] = [
  ...levelKeys,
  iconKey,
  insertKey,
  ...freeformKeyboard({ remove: removeEffect, move: moveEffect }),
];

export function createC4Type<TNodeComponent, TEdgeComponent = unknown>(
  nodeComponents: Readonly<Record<string, TNodeComponent>>,
  edgeComponents?: Readonly<Record<string, TEdgeComponent>>,
): DiagramType<TNodeComponent, TEdgeComponent> {
  return {
    id: C4_TYPE_ID,
    displayName: t('type.name'),
    description: t('type.description'),
    icon: 'frame',
    createEmptyDocument,
    layout: (doc, options) => layoutC4(doc, options),
    validate: validateC4,
    nodeComponents,
    ...(edgeComponents ? { edgeComponents } : {}),
    keyboard,
    actions: c4Actions,
    sidePanel: c4Panel,
    hints: [t('hint.doubleClick'), t('hint.dragDot'), t('hint.boundary'), t('hint.rename')],
    editText(ctx, id, text) {
      if (ctx.doc.nodes.some((n) => n.id === id)) return editElementText(ctx.doc, id, text);
      return setLinkText(ctx.doc, id, text);
    },
    canEditText: (doc, id) => {
      const node = doc.nodes.find((n) => n.id === id);
      if (node) return isElement(node) || isBoundary(node);
      return doc.edges.some((e) => e.id === id);
    },
    defaultSelection: (doc) => doc.nodes.find((n) => isElement(n))?.id ?? null,
    canDrag: (doc, id) => doc.nodes.some((n) => n.id === id),
    movesAlong: (doc, id) => membersOf(doc, id, allIds(doc)).map((n) => n.id),
    ...freeformClipboard,
    ...freeformLineStylesWith(c4Actions, 'add-container', 'add-person'),
    moveNode: moveEffect,
    dropContainer: (ctx, id, position) => boundaryUnder(ctx, id, position),
    ...bulkEdits,
    ...connectionMethods,
    createAt,
    ...decorationMethods,
    ...c4TextFormats,
    renderSvg: renderC4Svg,
    overview: c4Overview,
    levels: c4Levels,
  };
}
