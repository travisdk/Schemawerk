// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { normalizeText } from '../commands';
import type { ImageSpec } from './spec';
import type { Side } from '../constants';
import type { TopicSpec } from './spec';

/** En importeret emne før det bliver til TopicSpec; kun ét sted der bygger en emnestruktur. */
export interface RawTopic {
  readonly text: string;
  readonly side?: Side | null;
  readonly collapsed?: boolean;
  readonly color?: string | null;
  readonly image?: ImageSpec | null;
  readonly note?: string | null;
  readonly icons?: readonly string[];
  readonly markers?: readonly string[];
  readonly children?: readonly RawTopic[];
}

export const topicOf = (raw: RawTopic, depth = 0): TopicSpec => ({
  text: normalizeText(raw.text),
  children: (raw.children ?? []).map((c) => topicOf(c, depth + 1)),
  side: depth === 1 ? (raw.side ?? null) : null,
  collapsed: raw.collapsed === true,
  color: raw.color ?? null,
  image: raw.image ?? null,
  note: raw.note ?? null,
  icons: raw.icons ?? [],
  markers: raw.markers ?? [],
});

/** Én rod: den eneste øverste node, ellers en samlet rod med titlen (og en advarsel). */
export function rootFrom(
  tops: readonly RawTopic[],
  fallbackTitle: string,
): { root: RawTopic; extra: number } {
  const [first] = tops;
  if (tops.length === 1 && first) return { root: first, extra: 0 };
  return { root: { text: fallbackTitle, children: tops }, extra: 0 };
}
