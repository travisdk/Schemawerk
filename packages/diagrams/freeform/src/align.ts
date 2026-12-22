// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { patchNodes, type Command, type DataPatch, type Rect } from '@schemawerk/core';
import { t } from './messages';

export type Alignment = 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom';
export type Axis = 'horizontal' | 'vertical';
export type Equalize = 'width' | 'height' | 'size';

type Frames = ReadonlyMap<string, Rect>;

const patchOf = (
  moves: ReadonlyMap<string, DataPatch>,
  frames: Frames,
  label: string,
): Command | null => {
  const changed = new Map([...moves].filter(([id, p]) => hasChange(frames.get(id), p)));
  return changed.size > 0 ? patchNodes(changed, label) : null;
};

const hasChange = (frame: Rect | undefined, patch: DataPatch): boolean =>
  Object.entries(patch).some(([key, value]) => {
    if (key === 'x') return frame?.x !== value;
    if (key === 'y') return frame?.y !== value;
    if (key === 'width') return frame?.width !== value;
    return frame?.height !== value;
  });

/** Justerer rammerne efter den fælles kant eller midte af alle. Låste elementer holdes udenfor af kalderen. */
export function align(frames: Frames, how: Alignment): Command | null {
  const rects = [...frames.values()];
  if (rects.length < 2) return null;
  const left = Math.min(...rects.map((r) => r.x));
  const right = Math.max(...rects.map((r) => r.x + r.width));
  const top = Math.min(...rects.map((r) => r.y));
  const bottom = Math.max(...rects.map((r) => r.y + r.height));
  const moves = new Map<string, DataPatch>();
  for (const [id, r] of frames) {
    const patch: Record<string, number> = {};
    if (how === 'left') patch.x = left;
    else if (how === 'right') patch.x = right - r.width;
    else if (how === 'center') patch.x = Math.round((left + right) / 2 - r.width / 2);
    else if (how === 'top') patch.y = top;
    else if (how === 'bottom') patch.y = bottom - r.height;
    else patch.y = Math.round((top + bottom) / 2 - r.height / 2);
    moves.set(id, patch);
  }
  return patchOf(moves, frames, t('command.align'));
}

/** Fordeler mindst tre rammer, så afstandene imellem dem er ens; de yderste står stille. */
export function distribute(frames: Frames, axis: Axis): Command | null {
  if (frames.size < 3) return null;
  const horizontal = axis === 'horizontal';
  const start = (r: Rect) => (horizontal ? r.x : r.y);
  const size = (r: Rect) => (horizontal ? r.width : r.height);
  const sorted = [...frames].sort((a, b) => start(a[1]) - start(b[1]));
  const first = sorted[0]?.[1];
  const last = sorted[sorted.length - 1]?.[1];
  if (!first || !last) return null;
  const total = sorted.reduce((sum, [, r]) => sum + size(r), 0);
  const gap = (start(last) + size(last) - start(first) - total) / (sorted.length - 1);
  const moves = new Map<string, DataPatch>();
  let cursor = start(first);
  for (const [id, r] of sorted) {
    moves.set(id, { [horizontal ? 'x' : 'y']: Math.round(cursor) });
    cursor += size(r) + gap;
  }
  return patchOf(moves, frames, t('command.distribute'));
}

/** Ens bredde, højde eller størrelse: alle får den største af de markerede. */
export function equalize(frames: Frames, what: Equalize): Command | null {
  if (frames.size < 2) return null;
  const rects = [...frames.values()];
  const width = Math.max(...rects.map((r) => r.width));
  const height = Math.max(...rects.map((r) => r.height));
  const moves = new Map<string, DataPatch>();
  for (const id of frames.keys())
    moves.set(id, {
      ...(what !== 'height' ? { width } : {}),
      ...(what !== 'width' ? { height } : {}),
    });
  return patchOf(moves, frames, t('command.equalize'));
}
