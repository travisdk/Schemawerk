// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramDocument, DiagramNode, Point } from '@schemawerk/core';
import { snap } from '@schemawerk/diagram-common';
import { ACTOR_NODE, ASSOCIATION, SYSTEM_NODE, USECASE_NODE } from './constants';
import { measureUseCaseNode, SYSTEM_STYLE, systemOf } from './layout';

const GAP = { stack: 40, actorToSystem: 150, systems: 110, actors: 40, columns: 72 } as const;

type Sizes = ReadonlyMap<string, { width: number; height: number }>;

/** Stabler elementer lodret efter ønsket midte; skubber ned ved overlap. */
function stack(
  items: readonly { id: string; want: number; index: number }[],
  sizes: Sizes,
  top: number,
  gap: number,
): Map<string, number> {
  const sorted = [...items].sort((a, b) =>
    a.want === b.want ? a.index - b.index : a.want - b.want,
  );
  const result = new Map<string, number>();
  let next = top;
  for (const item of sorted) {
    const h = sizes.get(item.id)?.height ?? 0;
    const y = Math.max(next, Number.isFinite(item.want) ? item.want - h / 2 : next);
    result.set(item.id, y);
    next = y + h + gap;
  }
  return result;
}

const mean = (ys: readonly number[]) =>
  ys.length > 0 ? ys.reduce((p, c) => p + c, 0) / ys.length : Infinity;

/**
 * Aktørernes rækker: ud for deres use cases; en aktør uden use cases ved de aktører, den arver
 * fra eller til, så den linje ikke går gennem andre aktører i kolonnen.
 */
function actorRows(
  doc: DiagramDocument,
  list: readonly DiagramNode[],
  centerY: ReadonlyMap<string, number>,
  sizes: Sizes,
): Map<string, number> {
  const linked = (id: string, association: boolean) =>
    doc.edges
      .filter(
        (e) => (e.type === ASSOCIATION) === association && (e.source === id || e.target === id),
      )
      .map((e) => (e.source === id ? e.target : e.source));
  const own = new Map(
    list.map((a) => [a.id, mean(linked(a.id, true).flatMap((m) => centerY.get(m) ?? []))]),
  );
  const want = (a: DiagramNode) => {
    const direct = own.get(a.id) ?? Infinity;
    if (Number.isFinite(direct)) return direct;
    return mean(
      linked(a.id, false)
        .map((m) => own.get(m) ?? Infinity)
        .filter(Number.isFinite),
    );
  };
  return stack(
    list.map((a, index) => ({ id: a.id, index, want: want(a) })),
    sizes,
    0,
    GAP.actors,
  );
}

/**
 * Klassisk use case-opstilling: aktører til venstre, hvert systems use cases
 * i en kolonne med de inkluderede/udvidende i en kolonne ved siden af (ud for
 * den use case de hører til), use cases uden system til højre, og aktører der
 * kun bruger dem yderst til højre.
 */
export function arrangeUseCases(doc: DiagramDocument): Map<string, Point> {
  const sizes = new Map(doc.nodes.map((n) => [n.id, measureUseCaseNode(n)]));
  const positions = new Map<string, Point>();
  const centerY = new Map<string, number>();
  const byId = new Map(doc.nodes.map((n) => [n.id, n]));
  const systems = doc.nodes.filter((n) => n.type === SYSTEM_NODE);
  const systemIds = new Set(systems.map((s) => s.id));
  const inSystem = (n: DiagramNode) => systemIds.has(systemOf(n) ?? '');
  const neighbors = (id: string) =>
    doc.edges.flatMap((e) => (e.source === id ? [e.target] : e.target === id ? [e.source] : []));
  const hasActor = (id: string) => neighbors(id).some((m) => byId.get(m)?.type === ACTOR_NODE);

  const actors = doc.nodes.filter((n) => n.type === ACTOR_NODE);
  const rightActors = actors.filter((a) => {
    const cases = neighbors(a.id).filter((m) => byId.get(m)?.type === USECASE_NODE);
    return cases.length > 0 && cases.every((m) => !inSystem(byId.get(m) as DiagramNode));
  });
  const leftActors = actors.filter((a) => !rightActors.includes(a));
  const widest = (list: readonly DiagramNode[]) =>
    Math.max(0, ...list.map((n) => sizes.get(n.id)?.width ?? 0));

  const placeColumn = (
    list: readonly DiagramNode[],
    x: number,
    ys: ReadonlyMap<string, number>,
  ) => {
    const width = widest(list);
    for (const n of list) {
      const s = sizes.get(n.id);
      const y = ys.get(n.id);
      if (!s || y === undefined) continue;
      positions.set(n.id, { x: snap(x + (width - s.width) / 2), y: snap(y) });
      centerY.set(n.id, y + s.height / 2);
    }
    return width;
  };
  const top = SYSTEM_STYLE.title + SYSTEM_STYLE.padding;

  /** Use cases med aktør i første kolonne, de øvrige ud for deres naboer i anden. */
  const placeCases = (cases: readonly DiagramNode[], x: number): number => {
    const primary = cases.filter((n) => hasActor(n.id));
    const first = primary.length > 0 ? primary : cases;
    const second = cases.filter((n) => !first.includes(n));
    const firstYs = stack(
      first.map((n, index) => ({ id: n.id, want: Infinity, index })),
      sizes,
      top,
      GAP.stack,
    );
    const width1 = placeColumn(first, x, firstYs);
    if (second.length === 0) return width1;
    const wants = second.map((n, index) => {
      const ys = neighbors(n.id)
        .map((m) => centerY.get(m))
        .filter((v): v is number => v !== undefined);
      return {
        id: n.id,
        index,
        want: ys.length > 0 ? ys.reduce((a, b) => a + b, 0) / ys.length : Infinity,
      };
    });
    const width2 = placeColumn(
      second,
      x + width1 + GAP.columns,
      stack(wants, sizes, top, GAP.stack),
    );
    return width1 + GAP.columns + width2;
  };

  let x = leftActors.length > 0 ? widest(leftActors) + GAP.actorToSystem : 0;
  for (const system of systems) {
    const members = doc.nodes.filter((n) => n.type === USECASE_NODE && systemOf(n) === system.id);
    if (members.length === 0) {
      positions.set(system.id, { x: snap(x), y: 0 });
      x += SYSTEM_STYLE.emptyWidth + GAP.systems;
      continue;
    }
    positions.set(system.id, { x: snap(x), y: 0 });
    const width = placeCases(members, x + SYSTEM_STYLE.padding);
    x += width + 2 * SYSTEM_STYLE.padding + GAP.systems;
  }
  const free = doc.nodes.filter((n) => n.type === USECASE_NODE && !inSystem(n));
  if (free.length > 0) x += placeCases(free, x) + GAP.actorToSystem;

  const actorYs = (list: readonly DiagramNode[]) => actorRows(doc, list, centerY, sizes);
  placeColumn(leftActors, 0, actorYs(leftActors));
  placeColumn(rightActors, x, actorYs(rightActors));
  return positions;
}
