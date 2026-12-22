// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { it } from 'vitest';
import { clearRouteCache } from '@schemawerk/diagram-common';
import { projectCases, withRouting } from './cases';

/**
 * Billeder af prøveprojekterne som SVG-eksport, omsat til PNG med rsvg-convert
 * (pnpm layout:images). LAYOUT_IMAGES angiver mappen og LAYOUT_SUFFIX filernes endelse
 * (fx "foer" eller "efter").
 */
const DIR = process.env.LAYOUT_IMAGES ?? 'docs/images';
const SUFFIX = process.env.LAYOUT_SUFFIX ?? 'efter';

const slug = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-');

it('billeder af prøveprojekterne', async () => {
  mkdirSync(DIR, { recursive: true });
  for (const c of await projectCases())
    for (const routing of ['straight', 'orthogonal'] as const) {
      clearRouteCache();
      const doc = withRouting(c.doc, routing);
      const svg = c.type.renderSvg?.(doc, c.type.layout(doc), { theme: 'light' });
      if (!svg) continue;
      const base = join(
        DIR,
        `layout-${slug(c.name)}-${routing === 'straight' ? 'lige' : 'rette'}-${SUFFIX}`,
      );
      writeFileSync(`${base}.svg`, svg);
      execFileSync('rsvg-convert', ['-b', 'white', '-z', '1', '-o', `${base}.png`, `${base}.svg`]);
    }
});
