// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { t } from '../messages';

/** Det en importør kan springe over: noter, links, ikoner m.m. (ikke noget mind mappet kan vise). */
export type SkipKind =
  | 'note'
  | 'link'
  | 'icon'
  | 'image'
  | 'relation'
  | 'boundary'
  | 'summary'
  | 'floating'
  | 'attribute'
  | 'marker'
  | 'comment'
  | 'style'
  | 'font'
  | 'cloud'
  | 'hook'
  | 'edge'
  | 'class'
  | 'other';

const LABEL = {
  note: 'skip.note',
  link: 'skip.link',
  icon: 'skip.icon',
  image: 'skip.image',
  relation: 'skip.relation',
  boundary: 'skip.boundary',
  summary: 'skip.summary',
  floating: 'skip.floating',
  attribute: 'skip.attribute',
  marker: 'skip.marker',
  comment: 'skip.comment',
  style: 'skip.style',
  font: 'skip.font',
  cloud: 'skip.cloud',
  hook: 'skip.hook',
  edge: 'skip.edge',
  class: 'skip.class',
  other: 'skip.other',
} as const;

/**
 * Tæller det en importør springer over, så der kun vises én samlet advarsel med hvad der blev
 * udeladt og hvor mange.
 */
export class SkipCounter {
  private readonly counts = new Map<SkipKind, number>();

  add(kind: SkipKind, count = 1): void {
    if (count > 0) this.counts.set(kind, (this.counts.get(kind) ?? 0) + count);
  }

  /** En samlet advarsel, eller null hvis intet blev udeladt. */
  warning(): string | null {
    if (this.counts.size === 0) return null;
    const total = [...this.counts.values()].reduce((n, c) => n + c, 0);
    const list = [...this.counts].map(([kind, n]) => `${n} ${t(LABEL[kind])}`).join(', ');
    return t('import.skipped', { total, list });
  }
}

/** Importens advarsler: fejl i filen plus den samlede besked om det udeladte. */
export function withWarnings(base: readonly string[], skipped: SkipCounter): string[] {
  const summary = skipped.warning();
  return [...base, ...(summary ? [summary] : [])];
}
