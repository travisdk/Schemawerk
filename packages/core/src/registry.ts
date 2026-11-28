import type { DiagramType } from './diagram-type';

export interface DiagramTypeRegistry<TNodeComponent = unknown> {
  readonly types: readonly DiagramType<TNodeComponent>[];
  get(id: string): DiagramType<TNodeComponent> | undefined;
  readonly defaultType: DiagramType<TNodeComponent>;
}

export function createRegistry<TNodeComponent>(
  types: readonly DiagramType<TNodeComponent>[],
): DiagramTypeRegistry<TNodeComponent> {
  const first = types[0];
  if (!first) throw new Error('Mindst én diagramtype skal registreres');
  const byId = new Map<string, DiagramType<TNodeComponent>>();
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
