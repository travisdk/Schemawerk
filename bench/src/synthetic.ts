// Copyright (c) 2026 Henrik Juhl. All rights reserved.
/**
 * Syntetiske dokumenter til ydelsesmålinger. Filen har bevidst ingen
 * importer, så den også kan bruges fra Playwright (der sender dokumentet
 * som JSON til browseren). Alt er deterministisk (fast frø).
 */

interface Node {
  id: string;
  type: string;
  text: string;
  data: Record<string, unknown>;
}

interface Edge {
  id: string;
  type: string;
  source: string;
  target: string;
  data: Record<string, unknown>;
}

export interface SyntheticDocument {
  id: string;
  diagramType: string;
  schemaVersion: number;
  nodes: Node[];
  edges: Edge[];
  styles: Record<string, Record<string, unknown>>;
  metadata: { title: string; createdAt: string; modifiedAt: string };
}

const NOW = '2026-11-30T00:00:00.000Z';

/** Lille deterministisk PRNG (mulberry32). */
export function random(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function document(type: string, title: string, nodes: Node[], edges: Edge[]): SyntheticDocument {
  return {
    id: `bench-${type}-${nodes.length}`,
    diagramType: type,
    schemaVersion: 2,
    nodes,
    edges,
    styles: {},
    metadata: { title, createdAt: NOW, modifiedAt: NOW },
  };
}

const RELATIONS = ['uml.association', 'uml.directed-association', 'uml.generalization'];

/** Afstand mellem klassernes øverste venstre hjørner i gitteret. */
export const CLASS_SPACING = { x: 280, y: 220 };

/**
 * Et klassediagram med `count` klasser i et gitter og ca. 1,2 relationer pr.
 * klasse, mest til naboer, en del to-tre pladser væk (så linjer skal uden om
 * andre klasser).
 */
export function classDiagram(count: number, orthogonal = false): SyntheticDocument {
  const next = random(count);
  const columns = Math.ceil(Math.sqrt(count * 1.5));
  const nodes: Node[] = [];
  for (let i = 0; i < count; i++) {
    nodes.push({
      id: `c${i}`,
      type: 'uml.class',
      text: `Klasse${i}`,
      data: {
        x: (i % columns) * CLASS_SPACING.x,
        y: Math.floor(i / columns) * CLASS_SPACING.y,
        attributes: [`- id: int`, `- navn${i % 7}: String`],
        operations: [`+ hent${i % 5}(): void`],
      },
    });
  }
  const edges: Edge[] = [];
  const link = (a: number, b: number) => {
    if (b < 0 || b >= count || a === b) return;
    const type = RELATIONS[Math.floor(next() * RELATIONS.length)] ?? 'uml.association';
    edges.push({ id: `r${edges.length}`, type, source: `c${a}`, target: `c${b}`, data: {} });
  };
  for (let i = 0; i < count; i++) {
    const column = i % columns;
    if (column + 1 < columns && next() < 0.45) link(i, i + 1);
    if (next() < 0.45) link(i, i + columns);
    if (next() < 0.3) {
      const dx = Math.floor(next() * 5) - 2;
      const dy = Math.floor(next() * 3) + 1;
      if (column + dx >= 0 && column + dx < columns) link(i, i + dy * columns + dx);
    }
  }
  const doc = document('uml-class', `Klassediagram ${count}`, nodes, edges);
  // Altid et eget valg, så målingen ikke følger den automatiske standard (rette vinkler i små diagrammer).
  doc.styles['@document'] = { routing: orthogonal ? 'orthogonal' : 'straight' };
  return doc;
}

/** Et mind map med `count` noder: roden med otte grene, der forgrener sig 3-5 gange. */
export function mindMap(count: number): SyntheticDocument {
  const next = random(count + 7);
  const nodes: Node[] = [{ id: 'r', type: 'mindmap.root', text: 'Emne', data: {} }];
  const edges: Edge[] = [];
  const queue = ['r'];
  while (nodes.length < count) {
    const parent = queue.shift();
    if (!parent) break;
    const children = parent === 'r' ? 8 : 3 + Math.floor(next() * 3);
    for (let i = 0; i < children && nodes.length < count; i++) {
      const id = `${parent}.${i}`;
      nodes.push({ id, type: 'mindmap.topic', text: `Underemne ${nodes.length}`, data: {} });
      edges.push({ id: `e:${id}`, type: 'mindmap.branch', source: parent, target: id, data: {} });
      queue.push(id);
    }
  }
  return document('mindmap', `Mind map ${count}`, nodes, edges);
}

/** De første `count` klasser i læserækkefølge (en sammenhængende blok, som ved markering). */
export function firstClasses(count: number): string[] {
  return Array.from({ length: count }, (_, i) => `c${i}`);
}
