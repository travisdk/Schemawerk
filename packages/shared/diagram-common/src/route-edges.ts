// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { AUTO_ORTHOGONAL_LIMIT } from '@schemawerk/core';
import type { DiagramDocument, DiagramEdge, EdgeLayout, Point } from '@schemawerk/core';
import { routeOrthogonalEdges } from './ortho-router';
import { freeLoopSides, routeLoop, type LoopSide } from './loops';
import {
  parallelOffsets,
  exitPoint,
  finishPath,
  routeOrthogonal,
  routeSelfLoop,
  type Routing,
  type Outline,
  type RelationGeometry,
  type RelationLabels,
  type RelationStyle,
} from './relations';
import { straightRouter } from './route-straight';

/** Hvordan en kanttype tegnes, og hvilke (evt. faste) tekster den viser. */
export interface EdgeAppearance {
  readonly style: RelationStyle;
  /** Fast tekst der altid vises, fx «include». */
  readonly fixedLabel?: string;
}

const text = (edge: DiagramEdge, key: string) =>
  typeof edge.data[key] === 'string' ? (edge.data[key] as string) : '';

/** Tekster for en kant, ud fra hvad dens relationstype tillader. */
export function labelsOf(edge: DiagramEdge, appearance: EdgeAppearance): RelationLabels {
  const { labels } = appearance.style;
  return {
    label: appearance.fixedLabel ?? (labels === 'none' ? '' : text(edge, 'label')),
    sourceLabel: labels === 'all' ? text(edge, 'sourceLabel') : '',
    targetLabel: labels === 'all' ? text(edge, 'targetLabel') : '',
  };
}

/** Stilnøglen for dokumentets standarder (fx linjeføring), ved siden af elementernes stilarter. */
export const DOCUMENT_STYLE = '@document';

/** Brugerens eget valg for diagrammet; undefined når det er automatisk. */
export function chosenRouting(doc: DiagramDocument): Routing | undefined {
  const own = doc.styles[DOCUMENT_STYLE]?.routing;
  return own === 'orthogonal' || own === 'straight' ? own : undefined;
}

/** Diagrammets linjeføring: dets eget valg, ellers automatisk ud fra størrelsen. */
export function documentRouting(doc: DiagramDocument): Routing {
  const own = chosenRouting(doc);
  if (own) return own;
  return doc.nodes.length <= AUTO_ORTHOGONAL_LIMIT ? 'orthogonal' : 'straight';
}

/** Linjeføringen for en kant: kantens egen, ellers diagrammets. */
export function routingOf(doc: DiagramDocument): (edge: DiagramEdge) => Routing {
  const fallback = documentRouting(doc);
  return (edge) => {
    const own = doc.styles[edge.id]?.routing;
    return own === 'orthogonal' || own === 'straight' ? own : fallback;
  };
}

/** Retvinklede forbindelser mellem samme to noder: navnene lægges på hver sin yderside. */
function awayFromPartners(
  routable: readonly DiagramEdge[],
  orthogonal: ReadonlyMap<string, Point[]>,
  appearanceOf: (edge: DiagramEdge) => EdgeAppearance | undefined,
) {
  const pairKey = (e: DiagramEdge) =>
    e.source < e.target ? `${e.source}\u0000${e.target}` : `${e.target}\u0000${e.source}`;
  const middles = new Map<string, { id: string; mid: Point }[]>();
  for (const edge of routable) {
    const path = orthogonal.get(edge.id);
    const appearance = appearanceOf(edge);
    if (!path || !appearance) continue;
    const mid = finishPath(appearance.style, labelsOf(edge, appearance), path).midPoint;
    const key = pairKey(edge);
    middles.set(key, [...(middles.get(key) ?? []), { id: edge.id, mid }]);
  }
  return (edge: DiagramEdge): Point | undefined => {
    const others = (middles.get(pairKey(edge)) ?? []).filter((m) => m.id !== edge.id);
    if (others.length === 0) return undefined;
    return {
      x: others.reduce((sum, m) => sum + m.mid.x, 0) / others.length,
      y: others.reduce((sum, m) => sum + m.mid.y, 0) / others.length,
    };
  };
}

/**
 * Løkkers udseende. Med denne indstilling går en løkke ud af den side af noden, der har mest plads
 * (væk fra naboerne), og størrelsen er `size` (plus lidt pr. løkke på samme node).
 */
export interface LoopOptions {
  readonly size: number;
}

/** Løkke på en node: med `loops` går den ud af den frie side, ellers som før. */
function selfLoop(
  edge: DiagramEdge,
  node: Outline,
  style: RelationStyle,
  labels: RelationLabels,
  offsets: ReadonlyMap<string, number>,
  loops: LoopOptions | undefined,
  sides: ReadonlyMap<string, LoopSide> | null,
): RelationGeometry {
  const offset = offsets.get(edge.id) ?? 0;
  if (!loops || !sides) return routeSelfLoop(node, style, labels, offset);
  return routeLoop(node, sides.get(edge.source) ?? 'top', style, labels, loops.size + offset * 18);
}

/** Det navnets placering skal vide ud over selve linjen. */
function nameHints(edge: DiagramEdge, source: Outline) {
  const at = edge.data.labelAt;
  return {
    ...(typeof at === 'number' && Number.isFinite(at)
      ? { labelAt: Math.min(1, Math.max(0, at)) }
      : {}),
    ...(source.shape === 'diamond' ? { labelNearSource: true } : {}),
  };
}

/**
 * Lægger alle kanter: lige linjer klippet til nodernes omrids, side om side
 * når flere går mellem samme par, og løkker når kilde og mål er den samme.
 */
export function routeEdges(
  edges: readonly DiagramEdge[],
  outlines: ReadonlyMap<string, Outline>,
  appearanceOf: (edge: DiagramEdge) => EdgeAppearance | undefined,
  routing: (edge: DiagramEdge) => Routing = () => 'straight',
  /** Noder en forbindelse må krydse med rette vinkler (fx rammer der omslutter dens ender). */
  passable?: (edge: DiagramEdge) => ReadonlySet<string>,
  loops?: LoopOptions,
): Map<string, EdgeLayout> {
  const routable = edges.filter(
    (e) => outlines.has(e.source) && outlines.has(e.target) && appearanceOf(e),
  );
  const offsets = parallelOffsets(routable);
  // Rette vinkler: alle sådanne forbindelser planlægges samlet uden om noderne.
  const orthogonal = routeOrthogonalEdges(
    routable.filter((e) => e.source !== e.target && routing(e) === 'orthogonal'),
    outlines,
    // Router-kanterne er netop de DiagramEdge-objekter der sendes ind.
    passable ? (e) => passable(e as DiagramEdge) : undefined,
  );
  const awayFrom = awayFromPartners(routable, orthogonal, appearanceOf);
  const loopSides = loops ? freeLoopSides(routable, outlines) : null;
  const straight = straightRouter(
    routable.filter((e) => e.source !== e.target && routing(e) === 'straight'),
    outlines,
    offsets,
    passable,
  );
  const result = new Map<string, EdgeLayout>();
  for (const edge of routable) {
    const appearance = appearanceOf(edge);
    const source = outlines.get(edge.source);
    const target = outlines.get(edge.target);
    if (!appearance || !source || !target) continue;
    const labels = labelsOf(edge, appearance);
    const path = orthogonal.get(edge.id);
    const geometry = path
      ? finishPath(appearance.style, labels, onOutlines(path, source, target), awayFrom(edge))
      : edge.source === edge.target
        ? selfLoop(edge, source, appearance.style, labels, offsets, loops, loopSides)
        : routing(edge) === 'straight'
          ? straight(edge, appearance.style, labels, source, target)
          : routeOrthogonal(source, target, appearance.style, labels, {
              offset: offsets.get(edge.id) ?? 0,
            });
    result.set(edge.id, {
      id: edge.id,
      source: edge.source,
      target: edge.target,
      sourcePoint: geometry.sourcePoint,
      targetPoint: geometry.targetPoint,
      data: { ...geometry, ...nameHints(edge, source) } as unknown as Record<string, unknown>,
    });
  }
  return result;
}

/**
 * Flytter vejens endepunkter ind på selve figuren (ellipser og romber er
 * mindre end deres omsluttende rektangel); første og sidste stykke forlænges
 * langs deres egen retning.
 */
function onOutlines(points: readonly Point[], source: Outline, target: Outline): Point[] {
  const result = [...points];
  const fix = (end: number, neighbour: number, outline: Outline) => {
    const p = result[end];
    const q = result[neighbour];
    if (!p || !q || !outline.shape || outline.shape === 'rect') return;
    const inward = {
      x: p.x === q.x ? p.x : outline.x + outline.width / 2,
      y: p.y === q.y ? p.y : outline.y + outline.height / 2,
    };
    result[end] = exitPoint(outline, inward, q);
  };
  fix(0, 1, source);
  fix(result.length - 1, result.length - 2, target);
  return result;
}
