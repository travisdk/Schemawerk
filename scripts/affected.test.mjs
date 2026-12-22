// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { perfFiles, readWorkspace, selectPackages, selectSpecs } from './affected.mjs';
import { AREA_PACKAGES, SPEC_AREAS } from './e2e-areas.mjs';
import { missingTools } from './tools.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const E2E = join(ROOT, 'apps/web/e2e');
const workspace = readWorkspace(ROOT);
const every = Object.keys(SPEC_AREAS).sort();

describe('udvælgelse af pakker', () => {
  it('tager pakken og alt der afhænger af den', () => {
    const { all, packages } = selectPackages(['packages/diagrams/er/src/layout.ts'], workspace);
    expect(all).toBe(false);
    expect(packages).toEqual(
      expect.arrayContaining([
        'packages/diagrams/er',
        'packages/code-sync',
        'apps/web',
        'apps/cli',
      ]),
    );
    expect(packages).not.toContain('packages/core');
    expect(packages).not.toContain('packages/diagrams/uml-class');
  });

  it('tager alt ved ændringer uden for pakkerne, men intet ved ren dokumentation', () => {
    for (const file of ['pnpm-lock.yaml', 'tsconfig.base.json', 'scripts/check.mjs'])
      expect(selectPackages([file], workspace).all).toBe(true);
    const docs = ['README.md', 'docs/mcp.md', 'scripts/size-baseline.json'];
    expect(selectPackages(docs, workspace)).toMatchObject({ all: false, packages: [] });
  });
});

describe('udvælgelse af e2e-tests', () => {
  const select = (...files) => selectSpecs(files, workspace);

  it('kører kun områdets tests (og dem der bygger på pakken) ved ændring i en diagramtype', () => {
    const { all, areas, specs } = select('packages/diagrams/uml-state/src/layout.ts');
    expect(all).toBe(false);
    expect(areas).toEqual(['pdf', 'state']);
    expect(specs).toContain('uml-usecase-state.spec.ts');
    expect(specs).toContain('mermaid.spec.ts');
    expect(specs).toContain('welcome.spec.ts');
    expect(specs).not.toContain('er-diagram.spec.ts');
    expect(specs).not.toContain('editing.spec.ts');
  });

  it.each([
    'packages/core/src/index.ts',
    'packages/editor/src/Canvas.tsx',
    'packages/shared/diagram-common/src/svg.ts',
    'apps/web/src/main.tsx',
    'apps/cli/src/main.ts',
    'apps/web/e2e/helpers.ts',
    'packages/diagrams/er/package.json',
    'pnpm-lock.yaml',
    'noget/helt/ukendt.txt',
  ])('kører alt ved %s', (file) => {
    expect(select(file, 'packages/diagrams/er/src/svg.ts')).toMatchObject({
      all: true,
      specs: every,
    });
  });

  it('kører en ændret testfil (eller dens skærmbilleder) alene, og intet ved unit-tests', () => {
    expect(select('apps/web/e2e/notes.spec.ts').specs).toEqual(['notes.spec.ts']);
    expect(select('apps/web/e2e/minimap-visual.spec.ts-snapshots/a.png').specs).toEqual([
      'minimap-visual.spec.ts',
    ]);
    expect(select('packages/core/src/images.test.ts', 'README.md').specs).toEqual([]);
  });
});

describe('områdetabellen', () => {
  const specs = readdirSync(E2E).filter((f) => f.endsWith('.spec.ts'));
  const uses = [
    [/'Mind map'|openApp\(page\)/, 'mindmap'],
    [/'UML class diagram'/, 'class'],
    [/'UML use case diagram'/, 'usecase'],
    [/'UML state diagram'/, 'state'],
    [/'UML activity diagram'/, 'activity'],
    [/'UML sequence diagram'/, 'sequence'],
    [/'ER diagram'/, 'er'],
    [/'Architecture overview'/, 'architecture'],
    [/'C4 model'/, 'c4'],
    [/C#/, 'code'],
    [/\bPDF\b/, 'pdf'],
  ];

  it('har præcis én linje pr. testfil', () => {
    expect(every).toEqual(specs.sort());
  });

  it('nævner kun kendte områder', () => {
    const known = new Set(['*', ...Object.values(AREA_PACKAGES)]);
    for (const areas of Object.values(SPEC_AREAS))
      for (const area of areas) expect(known).toContain(area);
  });

  it.each(specs)('dækker de diagramtyper %s bruger', (spec) => {
    const own = SPEC_AREAS[spec] ?? [];
    if (own.includes('*')) return;
    const source = readFileSync(join(E2E, spec), 'utf8');
    for (const [pattern, area] of uses) if (pattern.test(source)) expect(own).toContain(area);
  });
});

describe('øvrige regler', () => {
  it('peger på ydelsesrelevante filer', () => {
    const files = [
      'packages/shared/diagram-common/src/route-edges.ts',
      'packages/editor/src/Canvas.tsx',
      'packages/editor/src/AboutDialog.tsx',
      'packages/shared/diagram-common/src/routing.test.ts',
    ];
    expect(perfFiles(files)).toEqual(files.slice(0, 2));
  });

  it('forklarer manglende værktøjer med hvad der skal installeres', () => {
    expect(missingTools(() => true)).toEqual([]);
    const [message] = missingTools((tool) => tool !== 'pdftoppm');
    expect(message).toContain('pdftoppm');
    expect(message).toContain('poppler-utils');
  });
});
