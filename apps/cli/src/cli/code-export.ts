// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createCodeExportService } from '@schemawerk/code-sync';
import type { DiagramDocument } from '@schemawerk/core';
import { UserError } from '../types';
import { line, type Io } from './io';

/** Kode-eksport: skriver filerne til en mappe (--out) og siger hvad der ikke kan udtrykkes. */
async function exportCode(
  doc: DiagramDocument,
  fileName: string,
  generatorId: string,
  values: { out?: string | undefined; set: string[]; force?: boolean | undefined },
  io: Io,
): Promise<number> {
  const generator = createCodeExportService()
    .generatorsFor(doc.diagramType)
    .find((g) => g.id === generatorId);
  if (!generator)
    throw new UserError(`${generatorId} cannot be generated from ${doc.diagramType}.`);
  if (!values.out) throw new UserError('Code export needs --out <folder>.');
  const settings: Record<string, string | boolean> = Object.fromEntries(
    generator.options.map((o) => [o.id, o.default]),
  );
  for (const pair of values.set) {
    const [key = '', ...rest] = pair.split('=');
    if (!generator.options.some((o) => o.id === key))
      throw new UserError(
        `Unknown option "${key}". Options: ${generator.options.map((o) => o.id).join(', ')}.`,
      );
    settings[key] = rest.join('=');
  }
  const { files, warnings } = generator.generate(doc, settings, { fileName });
  if (!values.force) {
    const taken = files.filter((f) => existsSync(join(values.out ?? '', f.path)));
    if (taken.length > 0)
      throw new UserError(
        `${taken.map((f) => f.path).join(', ')} already exists. Use --force to replace them.`,
      );
  }
  mkdirSync(values.out, { recursive: true });
  for (const f of files) writeFileSync(join(values.out, f.path), f.text, 'utf8');
  for (const w of warnings) io.err(line(`warning: ${w}`));
  io.out(line(`Wrote ${files.length} file(s) to ${values.out}`));
  return 0;
}

export { exportCode };
