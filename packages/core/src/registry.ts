// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramType } from './diagram-type';

export interface DiagramTypeRegistry<TNodeComponent = unknown, TEdgeComponent = unknown> {
  readonly types: readonly DiagramType<TNodeComponent, TEdgeComponent>[];
  get(id: string): DiagramType<TNodeComponent, TEdgeComponent> | undefined;
  readonly defaultType: DiagramType<TNodeComponent, TEdgeComponent>;
}

export function createRegistry<TNodeComponent, TEdgeComponent = unknown>(
  types: readonly DiagramType<TNodeComponent, TEdgeComponent>[],
): DiagramTypeRegistry<TNodeComponent, TEdgeComponent> {
  const first = types[0];
  if (!first) throw new Error('Mindst én diagramtype skal registreres');
  const byId = new Map<string, DiagramType<TNodeComponent, TEdgeComponent>>();
  for (const type of types) {
    if (byId.has(type.id)) throw new Error(`Diagramtypen "${type.id}" er registreret to gange`);
    byId.set(type.id, type);
  }
  return {
    types,
    get: (id) => byId.get(id),
    defaultType: first,
  };
}
