// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { relationsAt } from '../derived';
import { frameClashes } from '../frames';
import { c4Levels } from '../levels';
import { isExternal, isPerson, isSystem, ownerOf, visibleAt } from '../model';
import { buildC4Example } from './build';
import { C4_EXAMPLES } from './sources';

describe('C4-eksemplerne på alle niveauer', () => {
  const cases = C4_EXAMPLES.flatMap((example) =>
    ['en', 'da'].map((locale) => ({ id: example.id, locale, example })),
  );

  it.each(cases)(
    '$id ($locale): personer og eksterne systemer har relationer',
    ({ example, locale }) => {
      const doc = buildC4Example(example, locale);
      // En container uden komponenter har intet komponentdiagram endnu; det springes over.
      const drawn = c4Levels
        .scopes(doc)
        .filter((scope) => scope === null || doc.nodes.some((n) => ownerOf(n) === scope));
      for (const scope of drawn) {
        const shown = visibleAt(doc, scope);
        const ends = new Set(relationsAt(doc, scope).flatMap((e) => [e.source, e.target]));
        const alone = doc.nodes.filter(
          (n) =>
            shown.has(n.id) && (isPerson(n) || (isSystem(n) && isExternal(n))) && !ends.has(n.id),
        );
        expect(
          alone.map((n) => n.text),
          String(scope),
        ).toEqual([]);
      }
    },
  );

  it.each(cases)('$id ($locale): ingen elementer i fremmede grænser', ({ example, locale }) => {
    const doc = buildC4Example(example, locale);
    for (const scope of c4Levels.scopes(doc))
      expect(frameClashes(doc, scope), String(scope)).toEqual([]);
  });
});
