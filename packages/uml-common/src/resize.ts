// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  patchNodes,
  type Command,
  type DiagramAction,
  type DiagramDocument,
  type DiagramNode,
  type DiagramType,
  type DragGuide,
  type EditorContext,
  type EditorEffect,
  type Rect,
  type ResizeEdges,
  type ResizeOptions,
  type TextMeasurer,
} from '@schemawerk/core';
import { snapResized } from './resize-snap';
import { t } from './messages';

/** Reglen for én node: hvad den kan skaleres i, og hvor lille den må blive. */
export interface Resizable {
  readonly axes: 'both' | 'width';
  /** Bredde = højde (cirkler). */
  readonly square?: boolean;
  /** Felterne der gemmer den valgte størrelse; udeladt: `width` og `height`. */
  readonly keys?: readonly string[];
  /** Egen måde at gemme størrelsen på (en ramme gemmer luft pr. side). */
  patch?(bounds: Rect, shown: Rect): Readonly<Record<string, number | undefined>>;
  /** Den mindste tilladte størrelse, der er mindst så stor som den ønskede. */
  fit(
    wanted: { width: number; height: number },
    measure?: TextMeasurer,
  ): {
    width: number;
    height: number;
  };
}

/** `fit` ud fra typens egen måling: noden måles med den ønskede størrelse. */
export function measuredFit(
  node: DiagramNode,
  size: (node: DiagramNode, measure?: TextMeasurer) => { width: number; height: number },
): Resizable['fit'] {
  return (wanted, measure) => {
    const { width, height } = size({ ...node, data: { ...node.data, ...wanted } }, measure);
    return { width, height };
  };
}

export type ResizableOf = (doc: DiagramDocument, node: DiagramNode) => Resizable | null;

/** Flytter kun de trukne kanter: den modsatte side bliver stående. */
function anchored(from: Rect, size: { width: number; height: number }, edges: ResizeEdges): Rect {
  return {
    x: edges.left ? from.x + from.width - size.width : from.x,
    y: edges.top ? from.y + from.height - size.height : from.y,
    ...size,
  };
}

/** Den ønskede størrelse med cirkel eller sideforhold bevaret, før mindstemålet. */
function shaped(rule: Resizable, start: Rect, wanted: Rect, { edges, keepRatio }: ResizeOptions) {
  let { width, height } = wanted;
  const sideways = Boolean(edges.left || edges.right);
  const upright = Boolean(edges.top || edges.bottom);
  const ratio = rule.square
    ? 1
    : keepRatio && rule.axes === 'both'
      ? start.width / start.height
      : 0;
  if (ratio) {
    const byWidth = sideways && (!upright || width / ratio >= height);
    if (byWidth) height = width / ratio;
    else width = height * ratio;
  }
  // Trukket forbi den modsatte side: mindst mulig, ikke «ingen valgt størrelse».
  return { width: Math.max(1, width), height: Math.max(1, height), ratio };
}

/** Størrelsen et træk giver: gitter og hjælpelinjer, form og mindstemål. */
export function assistResize(
  rule: Resizable,
  ctx: EditorContext,
  nodeId: string,
  wanted: Rect,
  options: ResizeOptions,
): { bounds: Rect; guides: readonly DragGuide[] } {
  const start = ctx.layout.nodes.get(nodeId) ?? wanted;
  const others = [...ctx.layout.nodes.values()].filter((n) => n.id !== nodeId && !n.virtual);
  const snapped = snapResized(wanted, others, options);
  const { width, height, ratio } = shaped(rule, start, snapped.bounds, options);
  let size = rule.fit({ width, height }, options.measureText);
  if (ratio) {
    const side = Math.max(size.width, size.height * ratio);
    size = rule.fit({ width: side, height: side / ratio }, options.measureText);
  }
  const bounds = anchored(start, size, options.edges);
  const kept = snapped.guides.filter(
    (g) =>
      g.at === bounds[g.axis] ||
      g.at === bounds[g.axis] + bounds[g.axis === 'x' ? 'width' : 'height'],
  );
  return { bounds, guides: kept };
}

/** Gemmer størrelsen (og positionen, når venstre eller øverste kant er flyttet). */
export function resizeCommand(
  rule: Resizable,
  nodeId: string,
  bounds: Rect,
  shown: Rect = bounds,
): Command {
  const size = rule.patch?.(bounds, shown) ?? {
    x: Math.round(bounds.x),
    y: Math.round(bounds.y),
    width: Math.round(bounds.width),
    ...(rule.axes === 'both' ? { height: Math.round(bounds.height) } : {}),
  };
  return patchNodes(new Map([[nodeId, size]]), t('command.resize'));
}

const keysOf = (rule: Resizable) => rule.keys ?? ['width', 'height'];

/** Højreklikpunktet «Automatisk størrelse»: størrelsen følger teksten igen. */
export function autoSizeAction(resizable: ResizableOf): DiagramAction {
  const sized = (ctx: EditorContext) => {
    const node = ctx.doc.nodes.find((n) => n.id === ctx.selection);
    const rule = node && resizable(ctx.doc, node);
    if (!node || !rule) return undefined;
    return keysOf(rule).some((key) => node.data[key] !== undefined) ? { node, rule } : undefined;
  };
  return {
    id: 'auto-size',
    label: t('action.autoSize'),
    icon: 'maximize',
    menu: 'element',
    toolbar: false,
    isEnabled: (ctx) => Boolean(sized(ctx)),
    run(ctx): EditorEffect | null {
      const found = sized(ctx);
      if (!found) return null;
      const reset = Object.fromEntries(keysOf(found.rule).map((key) => [key, undefined]));
      const patches = new Map([[found.node.id, reset]]);
      return { command: patchNodes(patches, t('command.resize')), select: found.node.id };
    },
  };
}

/** Typens skaleringsmetoder ud fra reglen for hver node. */
export function resizeMethods(
  resizable: ResizableOf,
): Required<Pick<DiagramType, 'resizeHandles' | 'resizeAssist' | 'resizeNode'>> {
  const ruleFor = (doc: DiagramDocument, id: string) => {
    const node = doc.nodes.find((n) => n.id === id);
    return node ? resizable(doc, node) : null;
  };
  return {
    resizeHandles(doc, id) {
      const rule = ruleFor(doc, id);
      return rule ? { axes: rule.axes } : null;
    },
    resizeAssist(ctx, id, bounds, options) {
      const rule = ruleFor(ctx.doc, id);
      return rule ? assistResize(rule, ctx, id, bounds, options) : { bounds, guides: [] };
    },
    resizeNode(ctx, id, bounds) {
      const rule = ruleFor(ctx.doc, id);
      const shown = ctx.layout.nodes.get(id);
      return rule ? { command: resizeCommand(rule, id, bounds, shown), select: id } : null;
    },
  };
}
