// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { MindMapNodeData } from '../layout';

/** Klasserne på nodens rod: form, side, tilstand og fremhævning (match/dim). */
export function nodeClassName(
  d: MindMapNodeData,
  state: {
    readonly selected: boolean;
    readonly dropTarget: boolean;
    readonly highlight: 'match' | 'dim' | null;
  },
): string {
  const side = d.side ?? 'center';
  return [
    'mm-node',
    `mm-${d.variant}`,
    `mm-side-${side}`,
    state.selected ? 'mm-selected' : '',
    state.dropTarget ? 'mm-drop' : '',
    d.collapsed ? 'mm-collapsed' : '',
    state.highlight === 'match' ? 'mm-match' : '',
    state.highlight === 'dim' ? 'mm-dimmed' : '',
  ]
    .filter(Boolean)
    .join(' ');
}
