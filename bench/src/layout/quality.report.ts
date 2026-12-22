// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { it } from 'vitest';
import { clearRouteCache, layoutQuality, type LayoutQuality } from '@schemawerk/diagram-common';
import { exampleAndSyntheticCases, projectCases, routingOf, withRouting } from './cases';

/**
 * Layoutkvaliteten for alle måldiagrammer med lige linjer og rette vinkler (pnpm layout:report).
 * Skriver en tabel til bench/.results/layout.md og tallene til layout.json.
 */
const OUT = process.env.LAYOUT_OUT ?? 'bench/.results/layout';

const COLUMNS: [keyof LayoutQuality, string][] = [
  ['edgesThroughNodes', 'Gennem element'],
  ['overlappingEdges', 'Oven i hinanden'],
  ['crossings', 'Krydsninger'],
  ['labelOverlaps', 'Tekster dækker'],
  ['nodeOverlaps', 'Elementer overlapper'],
  ['width', 'Bredde'],
  ['height', 'Højde'],
  ['meanEdgeLength', 'Gns. linjelængde'],
];

it('layoutkvalitet', async () => {
  const cases = [...(await projectCases()), ...exampleAndSyntheticCases()];
  const rows: { name: string; routing: string; quality: LayoutQuality }[] = [];
  for (const c of cases)
    for (const routing of ['straight', 'orthogonal'] as const) {
      clearRouteCache();
      const doc = withRouting(c.doc, routing);
      const quality = layoutQuality(c.type.layout(doc));
      const own = routingOf(c.doc) === routing ? ' *' : '';
      rows.push({ name: `${c.name}${own}`, routing, quality });
    }
  const header = `| Diagram | Linjer | ${COLUMNS.map(([, t]) => t).join(' | ')} |`;
  const line = `| --- | --- | ${COLUMNS.map(() => '---:').join(' | ')} |`;
  const body = rows.map(
    (r) =>
      `| ${r.name} | ${r.routing === 'straight' ? 'lige' : 'rette'} | ${COLUMNS.map(([k]) =>
        Math.round(r.quality[k]),
      ).join(' | ')} |`,
  );
  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(`${OUT}.md`, [header, line, ...body].join('\n') + '\n');
  writeFileSync(`${OUT}.json`, JSON.stringify(rows, null, 2));
  console.log([header, line, ...body].join('\n'));
});
