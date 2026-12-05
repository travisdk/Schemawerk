// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  defaultEdge,
  defaultNodeMarks,
  type ColorChoice,
  type DiagramOverview,
  type LayoutResult,
  type OverviewTone,
  type ThemeName,
} from '@schemawerk/core';
import { choiceFor } from './minimap-visibility';

/** Én samlet sti: alt med samme udseende tegnes som ét element, så store diagrammer er billige. */
export interface MinimapPath {
  readonly d: string;
  /** Egen farve; null bruger temaets farve fra stylesheetet. */
  readonly color: string | null;
  readonly weight: number;
  readonly dashed: boolean;
}

/** Minikortets lag, nedefra: rammer, streger, forbindelser og udfyldte figurer. */
export interface MinimapDrawing {
  readonly frames: readonly MinimapPath[];
  readonly lines: readonly MinimapPath[];
  readonly edges: readonly MinimapPath[];
  readonly fills: readonly MinimapPath[];
}

export interface OverviewSource {
  readonly overview?: DiagramOverview;
  readonly colorChoices?: readonly ColorChoice[];
}

function batcher() {
  const batches = new Map<string, { d: string[] } & Omit<MinimapPath, 'd'>>();
  return {
    add(d: string, color: string | null, weight = 1, dashed = false) {
      const key = `${color}|${weight}|${dashed}`;
      const batch = batches.get(key);
      if (batch) batch.d.push(d);
      else batches.set(key, { d: [d], color, weight, dashed });
    },
    paths: (): MinimapPath[] => [...batches.values()].map((b) => ({ ...b, d: b.d.join('') })),
  };
}

/** Bygger minikortets tegning af layoutet i det givne tema. */
export function buildDrawing(
  type: OverviewSource,
  layout: LayoutResult,
  theme: ThemeName,
): MinimapDrawing {
  const [frames, lines, edges, fills] = [batcher(), batcher(), batcher(), batcher()];
  const colorOf = (tone: OverviewTone | undefined) => tone?.[theme] ?? null;
  const layers = { frame: frames, line: lines, fill: fills };
  const nodes = [...layout.nodes.values()].sort((a, b) => (a.zIndex ?? 0) - (b.zIndex ?? 0));
  for (const node of nodes) {
    // Elementets egen palet-farve bruges, når diagramtypen ikke selv bestemmer farven.
    const choice = choiceFor(node.data.color, type.colorChoices);
    for (const mark of type.overview?.node?.(node) ?? defaultNodeMarks(node)) {
      const tone = mark.tone ?? (mark.paint === 'fill' ? choice : undefined);
      layers[mark.paint].add(mark.path, colorOf(tone));
    }
  }
  for (const edge of layout.edges.values()) {
    const sketch = type.overview?.edge ? type.overview.edge(edge) : defaultEdge(edge);
    if (sketch) edges.add(sketch.path, colorOf(sketch.tone), sketch.weight, sketch.dashed);
  }
  return {
    frames: frames.paths(),
    lines: lines.paths(),
    edges: edges.paths(),
    fills: fills.paths(),
  };
}
