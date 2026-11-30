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
  if (!first) throw new Error('At least one diagram type must be registered');
  const byId = new Map<string, DiagramType<TNodeComponent, TEdgeComponent>>();
  for (const type of types) {
    if (byId.has(type.id)) throw new Error(`Diagram type "${type.id}" is registered twice`);
    byId.set(type.id, type);
  }
  // Editoren finder en importør på id'et alene, så det skal være unikt på tværs af typerne.
  const importerIds = new Set<string>();
  for (const importer of types.flatMap((type) => type.textImports ?? [])) {
    if (importerIds.has(importer.id))
      throw new Error(`Text importer "${importer.id}" is registered twice`);
    importerIds.add(importer.id);
  }
  return {
    types,
    get: (id) => byId.get(id),
    defaultType: first,
  };
}
