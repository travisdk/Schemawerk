// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { composite, type Command, type DiagramDocument, type Rect } from '@schemawerk/core';
import { moveNodeTo, pushOutside, rectsOverlap } from '@schemawerk/diagram-common';
import { c4Levels } from './levels';
import { layoutC4 } from './layout';
import { boundariesOf, isBoundary } from './model';
import { t } from './messages';

/** Et element på niveauet, der overlapper en grænse det ikke er medlem af. */
export interface FrameClash {
  readonly id: string;
  readonly frame: string;
}

/** Grænsernes og elementernes rektangler på niveauet, som layoutet tegner dem. */
function rectsAt(doc: DiagramDocument, scope: string | null) {
  const byId = new Map(doc.nodes.map((n) => [n.id, n]));
  const frames = new Map<string, Rect>();
  const elements = new Map<string, Rect>();
  for (const [id, rect] of layoutC4(doc, { scope }).nodes) {
    const node = byId.get(id);
    if (!node) continue;
    (isBoundary(node) ? frames : elements).set(id, rect);
  }
  return { frames, elements };
}

/**
 * Elementer, der står delvist eller helt inde i en grænse, de ikke er medlem af. Et medlems egen grænse
 * og de grænser den ligger i, tæller ikke med.
 */
export function frameClashes(doc: DiagramDocument, scope: string | null): FrameClash[] {
  const { frames, elements } = rectsAt(doc, scope);
  const clashes: FrameClash[] = [];
  for (const [id, rect] of elements) {
    const own = boundariesOf(doc, id);
    for (const [frame, frameRect] of frames) {
      if (frame === id || own.includes(frame)) continue;
      if (rectsOverlap(rect, frameRect)) clashes.push({ id, frame });
    }
  }
  return clashes;
}

/**
 * Grænserne på alle niveauer. Elementer på flere niveauer (personer og systemer) står ét sted i dokumentet,
 * så de skal holde sig uden for grænser på alle niveauer, ikke kun det de vises på nu. En grænse flytter
 * ikke sine medlemmer ved at skubbe andre elementer, så rækkefølgen af niveauerne ikke betyder noget.
 */
function framesOnAllLevels(doc: DiagramDocument): Map<string, Rect> {
  const all = new Map<string, Rect>();
  for (const scope of c4Levels.scopes(doc))
    for (const [id, rect] of rectsAt(doc, scope).frames) all.set(id, rect);
  return all;
}

/**
 * Skubber de ikke-medlemmer, der overlapper en grænse på niveauet, helt ud over kanten (den korteste vej,
 * uden at havne i en anden grænse på noget niveau). Medlemmer og grænsernes størrelse ændres ikke.
 * null hvis intet overlapper.
 */
export function clearFrames(doc: DiagramDocument, scope: string | null): Command | null {
  const clashing = [...new Set(frameClashes(doc, scope).map((c) => c.id))];
  if (clashing.length === 0) return null;
  const { elements } = rectsAt(doc, scope);
  const frames = framesOnAllLevels(doc);
  const moves: Command[] = [];
  for (const id of clashing) {
    const rect = elements.get(id);
    if (!rect) continue;
    const own = boundariesOf(doc, id);
    const foreign = [...frames]
      .filter(([frame]) => frame !== id && !own.includes(frame))
      .map(([, frameRect]) => frameRect);
    const command = moveNodeTo(doc, id, pushOutside(rect, foreign));
    if (command) moves.push(command);
  }
  return moves.length > 0 ? composite(t('command.arrange'), moves) : null;
}

/** Højst så mange gennemgange; et dokument der ikke falder til ro her, fanges af testene i stedet. */
const MAX_ROUNDS = 8;

/**
 * Rydder på alle niveauer, skiftevis, indtil intet mere flytter sig. Et niveau kan flytte søskende der kun
 * vises der (containere på et komponentniveau), og det ændrer grænsen på et andet niveau, så det kan
 * kræve flere gennemgange.
 */
export function settleFrames(doc: DiagramDocument): Command | null {
  const commands: Command[] = [];
  let current = doc;
  for (let round = 0; round < MAX_ROUNDS; round++) {
    let changed = false;
    for (const scope of c4Levels.scopes(current)) {
      const command = clearFrames(current, scope);
      if (!command) continue;
      commands.push(command);
      current = command.apply(current).doc;
      changed = true;
    }
    if (!changed) break;
  }
  return commands.length > 0 ? composite(t('command.arrange'), commands) : null;
}
