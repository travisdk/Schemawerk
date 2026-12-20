// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import type { DiagramDocument } from '@schemawerk/core';
import { exportSvg, levelsOf } from '../ops';
import { UserError } from '../types';
import { line, type Io } from './io';

/** Ét SVG pr. niveau, ved siden af `--out` og nummereret i rækkefølge: `<navn>-01-<nøgle>.svg`. */
export function writeLevelSvgs(
  doc: DiagramDocument,
  theme: 'light' | 'dark',
  out: string | undefined,
  io: Io,
): number {
  if (!out)
    throw new UserError('--all-levels needs --out <file.svg>; the level files go next to it.');
  const base = basename(out).replace(/\.[^.]+$/, '');
  const levels = levelsOf(doc);
  if (levels.length === 0) throw new UserError(`Diagram type "${doc.diagramType}" has no levels.`);
  levels.forEach((level, i) => {
    // Nøglen er entydig og uden «/» (fx `online-shop--api`), så filnavnet er entydigt og gyldigt.
    const stem = `${base}-${String(i + 1).padStart(2, '0')}-${level.key.replace(/\//g, '--')}`;
    const target = join(dirname(out), `${stem}.svg`);
    writeFileSync(target, exportSvg(doc, theme, level.scope), 'utf8');
    io.out(line(`Wrote ${target}`));
  });
  return 0;
}
