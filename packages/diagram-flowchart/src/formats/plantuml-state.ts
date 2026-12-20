// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { ShapeId } from '@schemawerk/shapes';
import { Flow } from './build';

/** En udgående ende, der skal forbindes til det næste element. */
export interface Open {
  readonly ref: string;
  readonly label: string;
}

export type Frame =
  | { kind: 'if'; decision: string; ends: Open[]; hasElse: boolean; otherwise: string }
  | { kind: 'while'; decision: string }
  | { kind: 'repeat'; first: string | null };

export interface State {
  readonly flow: Flow;
  open: Open[];
  lane: string | null;
  arrowLabel: string;
  readonly frames: Frame[];
  count: number;
}

export const createState = (): State => ({
  flow: new Flow(),
  open: [],
  lane: null,
  arrowLabel: '',
  frames: [],
  count: 0,
});

/** Forbinder de åbne ender til et element (eller lukker dem, når der intet mål er). */
export function link(state: State, target?: string): void {
  if (!target) return;
  for (const { ref, label } of state.open)
    state.flow.edges.push({ source: ref, target, label: state.arrowLabel || label });
  state.arrowLabel = '';
}

/** Nyt element, forbundet fra de åbne ender; det bliver selv den næste åbne ende. */
export function addNode(
  state: State,
  shape: ShapeId,
  text: string,
  role?: 'start' | 'end',
): string {
  const ref = `p${++state.count}`;
  state.flow.nodes.set(ref, { shape, text, lane: state.lane, ...(role ? { role } : {}) });
  link(state, ref);
  state.open = [{ ref, label: '' }];
  for (const frame of state.frames) if (frame.kind === 'repeat' && !frame.first) frame.first = ref;
  return ref;
}
