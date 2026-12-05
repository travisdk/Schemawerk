// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { SkipCounter } from './skipped';
import type { ImportCtx } from './images-import';
import type { RawTopic } from './topics';
import { markerForName } from './icon-table';

/** Det de to XMind-læsere (JSON og XML) deler: arkets form og oversættelsen af markører. */
export interface Sheet {
  readonly title: string;
  readonly build: (ctx: ImportCtx) => RawTopic;
  readonly skipSheetLevel: (skipped: SkipCounter) => void;
}

/** XMind-markører (markerId) oversættes til Schemawerks markører; ukendte springes over og tælles. */
export function markersFrom(ids: readonly string[], skipped: SkipCounter): string[] {
  const markers: string[] = [];
  for (const id of ids) {
    const marker = markerForName('xmind', id);
    if (marker) markers.push(marker);
    else skipped.add('marker');
  }
  return markers;
}
