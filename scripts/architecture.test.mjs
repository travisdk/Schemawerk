// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { forbidden, importsOf, problems } from './architecture.mjs';

const ER = 'packages/diagrams/er';
const C4 = 'packages/diagrams/c4';
const PDF = 'packages/export/pdf';
const COMMON = 'packages/shared/diagram-common';

describe('afhængighedsreglerne', () => {
  it('holder i hele repoet', () => {
    expect(problems()).toEqual([]);
  });

  it.each([
    [ER, 'packages/core'],
    [ER, 'packages/editor'],
    [ER, COMMON],
    ['packages/code-sync', ER],
    ['apps/web', ER],
  ])('tillader %s → %s', (from, to) => {
    expect(forbidden(from, to, false)).toBeNull();
  });

  it.each([
    [ER, C4],
    [ER, 'apps/web'],
    ['packages/core', COMMON],
    ['packages/editor', ER],
    ['packages/editor', COMMON],
    ['packages/shared/icons', 'packages/editor'],
    [PDF, ER],
    ['apps/web', 'apps/cli'],
    ['packages/nyt', 'packages/core'],
  ])('afviser %s → %s', (from, to) => {
    expect(forbidden(from, to, false)).not.toBeNull();
  });

  it('lader pdf-pakkens tests bruge diagramtyperne', () => {
    expect(forbidden(PDF, ER, true)).toBeNull();
  });

  it('finder imports både via pakkenavn og relativ sti', () => {
    const dirs = new Map([
      ['@schemawerk/diagram-c4', C4],
      ['@schemawerk/diagram-er', ER],
    ]);
    const source = [
      "import { a } from '@schemawerk/diagram-c4/react';",
      "const b = await import('../../c4/src/index');",
      "import { c } from './model';",
    ].join('\n');
    expect(importsOf(`${ER}/src/type.ts`, source, dirs)).toEqual([C4, C4, ER]);
  });
});
