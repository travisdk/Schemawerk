// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { MarkerCategory } from '@schemawerk/core';

/**
 * Oversættelsestabellen mellem Schemawerks markører og formaternes egne ikonnavne. Navnene er de
 * offentlige navne i hvert format (FreeMind/Freeplane `BUILTIN`, XMind `markerId`, Markdown/OPML-emojis,
 * Mermaids Font Awesome-navne og PlantUMLs OpenIconic-navne). Et markør-id uden navn i et format
 * springes over ved eksport med en advarsel. Navne der ikke er verificeret mod programmet er markeret
 * med `unverified`: de er de bedste kendte navne og skal kontrolleres i det rigtige program.
 */

export type IconFormat = 'freemind' | 'xmind' | 'markdown' | 'mermaid' | 'plantuml';

interface Entry {
  readonly marker: string;
  readonly names: Partial<Record<IconFormat, string>>;
  /** Navne i formatet der ikke er kontrolleret mod programmet (se kommentaren øverst). */
  readonly unverified?: readonly IconFormat[];
}

const PRIORITY: Entry[] = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => ({
  marker: `priority:${n}`,
  names: { freemind: `full-${n}`, xmind: `priority-${n}`, markdown: `${n}️⃣` },
}));

const PROGRESS: Entry[] = [
  ['0', 'task-start', '🌑'],
  ['25', 'task-quarter', '🌒'],
  ['50', 'task-half', '🌓'],
  ['75', 'task-3quarters', '🌔'],
  ['100', 'task-done', '🌕'],
].map(([value, xmind, emoji]) => ({
  marker: `progress:${value}`,
  names: { xmind, markdown: emoji },
  unverified: ['xmind'],
}));

const COLORS = [
  ['red', '🚩', '🚩'],
  ['orange', '🟧', '🟧'],
  ['yellow', '🟨', '🟨'],
  ['green', '🟩', '🟩'],
  ['blue', '🟦', '🟦'],
  ['purple', '🟪', '🟪'],
] as const;

const FLAGS: Entry[] = COLORS.map(([color, emoji]) => ({
  marker: `flag:${color}`,
  names: {
    xmind: `flag-${color}`,
    markdown: emoji,
    ...(color === 'red' ? { freemind: 'flag', plantuml: 'flag', mermaid: 'fa-flag' } : {}),
    ...(color === 'orange' || color === 'green' || color === 'blue'
      ? { freemind: `flag-${color}` }
      : {}),
  },
  unverified: ['xmind', 'freemind', 'plantuml'],
}));

const STARS: Entry[] = COLORS.map(([color]) => ({
  marker: `star:${color}`,
  names: {
    xmind: `star-${color}`,
    ...(color === 'yellow' ? { markdown: '⭐', plantuml: 'star', mermaid: 'fa-star' } : {}),
  },
  unverified: ['xmind', 'plantuml'],
}));

const FACES: Entry[] = [
  ['happy', 'smiley-good', 'smiley-laugh', '😀', 'fa-smile'],
  ['neutral', 'smiley-neutral', null, '😐', 'fa-meh'],
  ['sad', 'smily_bad', 'smiley-cry', '😢', 'fa-frown'],
  ['surprised', 'smiley-oh', 'smiley-surprise', '😲', 'fa-surprise'],
  ['angry', 'smiley-angry', 'smiley-angry', '😠', 'fa-angry'],
].map(([value, freemind, xmind, emoji, mermaid]) => ({
  marker: `face:${value}`,
  names: {
    freemind: freemind ?? undefined,
    xmind: xmind ?? undefined,
    markdown: emoji ?? undefined,
    mermaid: mermaid ?? undefined,
  },
  unverified: ['freemind', 'xmind', 'mermaid'],
}));

const STATUS: Entry[] = [
  ['yes', 'button_ok', 'symbol-right', '✅', 'fa-check', 'check'],
  ['no', 'button_cancel', 'symbol-wrong', '❌', 'fa-xmark', 'x'],
  ['question', 'help', 'symbol-question', '❓', 'fa-question', 'question-mark'],
  ['warning', 'messagebox_warning', 'symbol-exclam', '⚠️', 'fa-triangle-exclamation', 'warning'],
  ['idea', 'idea', null, '💡', 'fa-lightbulb', 'lightbulb'],
  ['info', 'info', 'symbol-info', 'ℹ️', 'fa-info', 'info'],
].map(([value, freemind, xmind, emoji, mermaid, plantuml]) => ({
  marker: `status:${value}`,
  names: {
    freemind: freemind ?? undefined,
    xmind: xmind ?? undefined,
    markdown: emoji ?? undefined,
    mermaid: mermaid ?? undefined,
    plantuml: plantuml ?? undefined,
  },
  unverified: ['xmind', 'mermaid', 'plantuml'],
}));

export const ICON_TABLE: readonly Entry[] = [
  ...PRIORITY,
  ...PROGRESS,
  ...FLAGS,
  ...STARS,
  ...FACES,
  ...STATUS,
];

/** Emojis sammenlignes uden variationsvælgeren (U+FE0F), så "⚠" og "⚠️" giver det samme. */
export const normalizeName = (name: string): string => name.replace(/️/g, '');

const toFormat = new Map<IconFormat, Map<string, string>>();
const fromFormat = new Map<IconFormat, Map<string, string>>();
for (const entry of ICON_TABLE) {
  for (const [format, name] of Object.entries(entry.names) as [IconFormat, string | undefined][]) {
    if (name === undefined) continue;
    if (!toFormat.has(format)) toFormat.set(format, new Map());
    if (!fromFormat.has(format)) fromFormat.set(format, new Map());
    toFormat.get(format)?.set(entry.marker, name);
    fromFormat.get(format)?.set(normalizeName(name), entry.marker);
  }
}

/** Formatets navn for et markør-id, eller null hvis formatet ikke har et. */
export function markerNameIn(format: IconFormat, markerId: string): string | null {
  return toFormat.get(format)?.get(markerId) ?? null;
}

/** Markør-id for et formatnavn, eller null hvis navnet ikke er kendt. */
export function markerForName(format: IconFormat, name: string): string | null {
  return fromFormat.get(format)?.get(normalizeName(name)) ?? null;
}

/** Hvor mange ikoner et format kan vise på ét element (Mermaid: ét ::icon pr. node). */
export function iconsPerNode(format: IconFormat): number {
  return format === 'mermaid' ? 1 : Number.POSITIVE_INFINITY;
}

export function isUnverified(format: IconFormat, markerId: string): boolean {
  return ICON_TABLE.some((e) => e.marker === markerId && e.unverified?.includes(format));
}

export const CATEGORIES_IN_TABLE: readonly MarkerCategory[] = [
  'priority',
  'progress',
  'flag',
  'star',
  'face',
  'status',
];
