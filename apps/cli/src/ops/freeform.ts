// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { group, setAppearance, ungroup, type Appearance } from '@schemawerk/diagram-freeform';
import type { DiagramDocument } from '@schemawerk/core';
import { UserError } from '../types';
import { applyCommand } from './context';
import { resolveNode } from './resolve';

function requireFreeform(doc: DiagramDocument): void {
  if (doc.diagramType !== 'freeform')
    throw new UserError(`This works only on freeform diagrams, not ${doc.diagramType}.`);
}

/** Elementer og linjer ud fra id eller tekst; linjer kun på id. */
function idsOf(doc: DiagramDocument, refs: readonly string[]): string[] {
  return refs.map((ref) => (doc.edges.some((e) => e.id === ref) ? ref : resolveNode(doc, ref)));
}

/** Sætter udseendet (fyld, streg, stiplet, skrift, justering, gennemsigtighed) på figurer og linjer. */
export function setFreeformAppearance(
  doc: DiagramDocument,
  refs: readonly string[],
  appearance: Appearance,
): DiagramDocument {
  requireFreeform(doc);
  const command = setAppearance(doc, idsOf(doc, refs), appearance);
  if (!command) throw new UserError('Nothing to change: no valid property for these elements.');
  return applyCommand(doc, command, 'Appearance');
}

/** Samler elementer i en gruppe, eller opløser grupperne. */
export function groupFreeform(
  doc: DiagramDocument,
  refs: readonly string[],
  on: boolean,
): DiagramDocument {
  requireFreeform(doc);
  const ids = idsOf(doc, refs);
  const command = on ? group(doc, ids) : ungroup(doc, ids);
  if (!command) throw new UserError(on ? 'A group needs at least two elements.' : 'No group.');
  return applyCommand(doc, command, on ? 'Group' : 'Ungroup');
}

const NUMBERS = new Set(['strokeWidth', 'fontSize', 'opacity']);
const FLAGS = new Set(['bold', 'italic']);

/** `fill=#ff8800 dash=dashed bold=true` → et udseende; ukendte nøgler afvises. */
export function appearanceArgs(pairs: readonly string[]): Appearance {
  const out: Record<string, string | number | boolean> = {};
  const keys = 'fill, stroke, strokeWidth, dash, fontSize, bold, italic, align, valign, opacity';
  for (const pair of pairs) {
    const [key = '', ...rest] = pair.split('=');
    const value = rest.join('=');
    if (!keys.split(', ').includes(key) || value === '')
      throw new UserError(`"${pair}" is not key=value. Keys: ${keys}.`);
    if (NUMBERS.has(key)) {
      const number = Number(value);
      if (!Number.isFinite(number)) throw new UserError(`${key} must be a number.`);
      out[key] = number;
    } else out[key] = FLAGS.has(key) ? value === 'true' : value;
  }
  return out;
}
