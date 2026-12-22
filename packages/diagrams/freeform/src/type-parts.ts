// Copyright (c) 2026 Henrik Juhl. All rights reserved.
// Grupper af typens metoder: forbindelser, tekst, farver, ikoner, linjeføring og flytning.
import { composite, type DiagramType, type EditorContext } from '@schemawerk/core';
import { colorOf, resizeMethods } from '@schemawerk/diagram-common';
import { setAppearance } from './appearance';
import { addLine, setLineData, setText } from './commands';
import { LINE_EDGE, LINE_KINDS } from './constants';
import { moveManyEffect, selectedOf, setIconEffect } from './effects';
import { COLOR_CHOICES } from './colors';
import { expandGroups, groupMembers, isFree } from './groups';
import { iconOf, isIcon, isLine, isShape, lineKindOf, nodeById, paintOf } from './model';
import { removeElements } from './commands';
import { t } from './messages';
import { freeformResizable } from './resize';

export const connectionMethods = {
  connectionKinds: [{ id: LINE_EDGE, label: t('line.name') }],
  connect(ctx, sourceId, targetId) {
    const result = addLine(ctx.doc, { node: sourceId }, { node: targetId }, {});
    return result ? { command: result.command, select: result.edgeId } : null;
  },
} satisfies Partial<DiagramType>;

export const textMethods = {
  editText(ctx, id, text) {
    if (ctx.doc.edges.some((e) => e.id === id)) {
      const label = text.replace(/\s+/g, ' ').trim();
      return setLineData(ctx.doc, id, 'label', label || undefined, t('command.setLine'));
    }
    return setText(ctx.doc, id, text);
  },
  canEditText: (doc, id) =>
    doc.nodes.some((n) => n.id === id && isShape(n) && !n.data.locked) ||
    doc.edges.some((e) => e.id === id && isLine(e)),
} satisfies Partial<DiagramType>;

/** Linjeføringen (lige, retvinklet, buet) for de markerede linjer. */
export const lineMethods = {
  lineStyles: LINE_KINDS.map((id) => ({ id, label: t(`line.${id}`) })),
  currentLineStyle(ctx) {
    const edge = ctx.doc.edges.find((e) => e.id === ctx.selection);
    return edge ? lineKindOf(edge) : 'straight';
  },
  setLineStyle(ctx, styleId) {
    const edges = selectedOf(ctx).filter((id) => ctx.doc.edges.some((e) => e.id === id));
    const commands = edges.flatMap((id) => setLineData(ctx.doc, id, 'kind', styleId) ?? []);
    const first = commands[0];
    return first ? { command: composite(first.label, commands) } : null;
  },
} satisfies Partial<DiagramType>;

export const colorMethods = {
  colorChoices: COLOR_CHOICES,
  currentColor: (ctx) => {
    const node = ctx.selection ? nodeById(ctx.doc, ctx.selection) : undefined;
    return colorOf(node?.data.fill);
  },
  canSetColor: (ctx) => selectedOf(ctx).length > 0,
  setColor(ctx: EditorContext, colorId: string | null) {
    const value = colorId && paintOf(colorId) ? colorId : undefined;
    const command = setAppearance(
      ctx.doc,
      selectedOf(ctx),
      value ? { fill: value, stroke: value } : {},
    );
    return command ? { command } : null;
  },
  iconSlot: {
    current: (doc, id) => {
      const node = nodeById(doc, id);
      return node ? iconOf(node) : null;
    },
    set: setIconEffect,
  },
} satisfies Partial<DiagramType>;

export const bulkMethods = {
  moveElements: moveManyEffect,
  deleteElements(ctx, ids) {
    const command = removeElements(ctx.doc, ids);
    return command ? { command, select: null } : null;
  },
  canDrag: (doc, id) => {
    const node = nodeById(doc, id);
    return Boolean(node && node.type !== 'freeform.point' && isFree(doc, id));
  },
  movesAlong: (doc, id) => groupMembers(doc, id).filter((m) => m !== id),
  selectionGroup: (doc, id) => expandGroups(doc, [id]),
} satisfies Partial<DiagramType>;

export const sizeMethods = resizeMethods(freeformResizable);
export { isIcon };
