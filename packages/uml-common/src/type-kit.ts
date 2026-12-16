// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  composite,
  createId,
  insertEdge,
  insertNode,
  setStyle,
  type Command,
  type DiagramDocument,
  type DiagramAction,
  type DiagramFragment,
  type EditorContext,
  type EditorEffect,
  type ElementStyle,
  type JsonObject,
  type JsonValue,
  type KeyBinding,
  type Point,
} from '@schemawerk/core';
import { assistDrag } from './drag-assist';
import { autoPlacementAction, edgeEnds } from './edge-sides';
import { deleteElement, isFiniteNumber, moveNodeTo, nodePosition } from './freeform';
import { DOCUMENT_STYLE, chosenRouting, documentRouting, routingOf } from './route-edges';
import { GRID, snap } from './geometry';
import { t } from './messages';

/** Er markeringen en node (og ikke en kant)? */
export function selectedNode(ctx: EditorContext) {
  return ctx.selection ? ctx.doc.nodes.find((n) => n.id === ctx.selection) : undefined;
}

export function deleteSelection(ctx: EditorContext): EditorEffect | null {
  if (!ctx.selection) return null;
  const command = deleteElement(ctx.doc, ctx.selection);
  return command ? { command, select: null } : null;
}

export function editSelection(ctx: EditorContext): EditorEffect | null {
  if (!ctx.selection) return null;
  const exists =
    ctx.doc.nodes.some((n) => n.id === ctx.selection) ||
    ctx.doc.edges.some((e) => e.id === ctx.selection);
  return exists ? { edit: { nodeId: ctx.selection } } : null;
}

/** Træk i frit placerede diagrammer: kanter og midter på linje med andre elementer, ellers gitteret. */
export const freeformDragAssist = (
  ctx: EditorContext,
  id: string,
  position: Point,
  options: { readonly alt: boolean },
) => assistDrag(ctx, id, position, options);

export type MoveHandler = (ctx: EditorContext, id: string, to: Point) => EditorEffect | null;

const defaultMove: MoveHandler = (ctx, id, to) => {
  const command = moveNodeTo(ctx.doc, id, to);
  return command ? { command } : null;
};

const nudge =
  (dx: number, dy: number, move: MoveHandler) =>
  (ctx: EditorContext): EditorEffect | null => {
    const node = selectedNode(ctx);
    if (!node) return null;
    // Udgangspunktet er layoutets position (rammer kan have en afledt position).
    const shown = ctx.layout.nodes.get(node.id);
    const p = shown ? { x: shown.x, y: shown.y } : nodePosition(node);
    return move(ctx, node.id, { x: p.x + dx, y: p.y + dy });
  };

/** Vælger næste/forrige node i dokumentets rækkefølge (Tab / Shift+Tab). */
const cycle =
  (step: 1 | -1) =>
  (ctx: EditorContext): EditorEffect | null => {
    const nodes = ctx.doc.nodes;
    if (nodes.length === 0) return null;
    const index = nodes.findIndex((n) => n.id === ctx.selection);
    const next =
      index < 0
        ? step === 1
          ? 0
          : nodes.length - 1
        : (index + step + nodes.length) % nodes.length;
    return { select: nodes[next]?.id ?? null };
  };

/**
 * Standardtaster for frit placerede diagrammer: slet, redigér, skub med
 * piletaster (Shift = større skridt) og gå mellem elementer med Tab.
 */
export function freeformKeyboard(
  options: {
    readonly remove?: (ctx: EditorContext) => EditorEffect | null;
    readonly move?: MoveHandler;
  } = {},
): KeyBinding[] {
  const big = GRID * 5;
  const remove = options.remove ?? deleteSelection;
  const move = options.move ?? defaultMove;
  return [
    { key: 'Delete', description: t('key.delete'), run: remove },
    { key: 'Backspace', description: t('key.delete'), run: remove },
    { key: 'F2', description: t('key.edit'), run: editSelection },
    { key: 'Enter', description: t('key.edit'), run: editSelection },
    { key: 'ArrowLeft', description: t('key.moveLeft'), run: nudge(-GRID, 0, move) },
    { key: 'ArrowRight', description: t('key.moveRight'), run: nudge(GRID, 0, move) },
    { key: 'ArrowUp', description: t('key.moveUp'), run: nudge(0, -GRID, move) },
    { key: 'ArrowDown', description: t('key.moveDown'), run: nudge(0, GRID, move) },
    {
      key: 'ArrowLeft',
      shift: true,
      description: t('key.moveFarLeft'),
      run: nudge(-big, 0, move),
    },
    {
      key: 'ArrowRight',
      shift: true,
      description: t('key.moveFarRight'),
      run: nudge(big, 0, move),
    },
    { key: 'ArrowUp', shift: true, description: t('key.moveFarUp'), run: nudge(0, -big, move) },
    { key: 'ArrowDown', shift: true, description: t('key.moveFarDown'), run: nudge(0, big, move) },
    { key: 'Tab', description: t('key.next'), run: cycle(1) },
    { key: 'Tab', shift: true, description: t('key.previous'), run: cycle(-1) },
  ];
}

/** Hvor nye elementer skal placeres: midt i det synlige område, ellers ved origo. */
export function placementPoint(ctx: EditorContext, size: { width: number; height: number }) {
  const v = ctx.viewport;
  return v
    ? { x: v.x + v.width / 2 - size.width / 2, y: v.y + v.height / 2 - size.height / 2 }
    : { x: 0, y: 0 };
}

/**
 * Kopiér: de valgte noder og forbindelserne mellem dem (kanter med begge
 * ender i udsnittet), plus deres stilarter.
 */
export function copyElements(doc: DiagramDocument, ids: readonly string[]): DiagramFragment | null {
  const wanted = new Set(ids);
  const nodes = doc.nodes.filter((n) => wanted.has(n.id));
  if (nodes.length === 0) return null;
  const inside = new Set(nodes.map((n) => n.id));
  const edges = doc.edges.filter((e) => inside.has(e.source) && inside.has(e.target));
  const styles: Record<string, ElementStyle> = {};
  for (const id of [...inside, ...edges.map((e) => e.id)]) {
    const style = doc.styles[id];
    if (style) styles[id] = style;
  }
  return { diagramType: doc.diagramType, nodes, edges, styles };
}

/** Indlejrede referencer (fx en ER-attributs relation) peger også på kopierne. */
function remapIds(value: JsonValue, ids: ReadonlyMap<string, string>): JsonValue {
  if (typeof value === 'string') return ids.get(value) ?? value;
  if (Array.isArray(value)) return value.map((v) => remapIds(v, ids));
  if (value && typeof value === 'object')
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, remapIds(v, ids)]));
  return value;
}

/**
 * Indsæt: nye id'er, positioner forskudt med `offset`. Referencer i data til
 * kopierede noder (fx en use cases system) peger på kopierne; referencer til
 * noder der ikke findes i dokumentet fjernes, andre bevares.
 */
export function pasteElements(
  ctx: EditorContext,
  fragment: DiagramFragment,
  offset: Point,
): EditorEffect | null {
  if (fragment.diagramType !== ctx.doc.diagramType || fragment.nodes.length === 0) return null;
  const existing = new Set(ctx.doc.nodes.map((n) => n.id));
  const ids = new Map<string, string>();
  for (const n of fragment.nodes) ids.set(n.id, createId('n'));
  for (const e of fragment.edges) ids.set(e.id, createId('e'));
  const remap = (data: JsonObject): JsonObject => {
    const result: Record<string, JsonValue> = {};
    for (const [key, value] of Object.entries(data)) {
      if (typeof value === 'string' && ids.has(value)) result[key] = ids.get(value) ?? value;
      else if (typeof value === 'string' && /^n_/.test(value) && !existing.has(value)) continue;
      else result[key] = remapIds(value, ids);
    }
    // Forskydningen snappes for sig, så gentagne indsættelser rykker lige langt hver gang.
    if (isFiniteNumber(result.x)) result.x = snap(result.x + snap(offset.x));
    if (isFiniteNumber(result.y)) result.y = snap(result.y + snap(offset.y));
    return result;
  };
  const commands: Command[] = [];
  for (const n of fragment.nodes) {
    commands.push(
      insertNode(
        { ...n, id: ids.get(n.id) ?? n.id, data: remap(n.data) },
        undefined,
        t('command.paste'),
      ),
    );
  }
  for (const e of fragment.edges) {
    const source = ids.get(e.source);
    const target = ids.get(e.target);
    if (!source || !target) continue;
    commands.push(
      insertEdge(
        { ...e, id: ids.get(e.id) ?? e.id, source, target, data: remap(e.data) },
        undefined,
        t('command.paste'),
      ),
    );
  }
  for (const [id, style] of Object.entries(fragment.styles ?? {})) {
    const newId = ids.get(id);
    if (newId) commands.push(setStyle(newId, style, t('command.paste')));
  }
  const pasted = fragment.nodes.map((n) => ids.get(n.id) ?? n.id);
  const [first, ...rest] = pasted;
  return {
    command: composite(t('command.paste'), commands),
    select: first ?? null,
    selectAlso: rest,
  };
}

/** Kopiér/indsæt for frit placerede typer: `...freeformClipboard` i typen. */
export const freeformClipboard = {
  copy: copyElements,
  paste: pasteElements,
} as const;

/** Linjeføring, træk og sider for frit placerede typer: `...freeformLineStyles` i typen. */
export const freeformLineStyles = {
  dragAssist: freeformDragAssist,
  edgeEnds: edgeEnds(),
  actionsFor: (): readonly DiagramAction[] => [autoPlacementAction],
  lineStyles: [
    { id: 'straight', label: t('lineStyle.straight') },
    { id: 'orthogonal', label: t('lineStyle.orthogonal') },
  ],
  usesLineFallback(doc: DiagramDocument): boolean {
    return !chosenRouting(doc) && documentRouting(doc) === 'straight';
  },
  currentLineStyle(ctx: EditorContext): string | null {
    const edge = ctx.selection ? ctx.doc.edges.find((e) => e.id === ctx.selection) : undefined;
    return edge ? routingOf(ctx.doc)(edge) : documentRouting(ctx.doc);
  },
  setLineStyle(ctx: EditorContext, styleId: string): EditorEffect | null {
    if (styleId !== 'straight' && styleId !== 'orthogonal') return null;
    const edge = ctx.selection ? ctx.doc.edges.find((e) => e.id === ctx.selection) : undefined;
    const key = edge ? edge.id : DOCUMENT_STYLE;
    const current = ctx.doc.styles[key] ?? {};
    const { routing: previous, ...rest } = current;
    // Et bevidst valg må aldrig skifte af sig selv. Diagrammet gemmer derfor altid sit valg, og
    // en forbindelse gemmer sit, medmindre den følger et valg, diagrammet selv har gemt.
    const store = !edge || styleId !== chosenRouting(ctx.doc);
    if ((previous ?? null) === (store ? styleId : null)) return null;
    const next: ElementStyle = store ? { ...rest, routing: styleId } : rest;
    return { command: setStyle(key, next, t('command.lineStyle')) };
  },
} as const;

/**
 * `freeformLineStyles` plus de nodetyper (typens egne oprettelseshandlinger), der tilbydes, når en linje
 * slippes på tom plads.
 */
export const freeformLineStylesWith = (
  actions: readonly DiagramAction[],
  ...ids: readonly string[]
) => ({
  ...freeformLineStyles,
  dropChoices: (): readonly DiagramAction[] =>
    ids.flatMap((id) => actions.filter((a) => a.id === id)),
});
