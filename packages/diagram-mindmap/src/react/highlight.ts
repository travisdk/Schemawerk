// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useEditor } from '@schemawerk/editor';

/**
 * Fremhævning af en markør (valgt i ikonvælgeren): "match" når emnet har markøren, "dim" når en
 * fremhævning er aktiv og emnet ikke har den, og null når fremhævningen er slået fra.
 */
export function useHighlight(markers: readonly string[]): 'match' | 'dim' | null {
  const highlight = useEditor((s) => s.highlightMarker);
  if (!highlight) return null;
  return markers.includes(highlight) ? 'match' : 'dim';
}
