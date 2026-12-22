import type { CodeGenerator } from '@schemawerk/core';
// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createCodeExportService } from './gen-service';
import { createCodeImportService } from './service';
import { fixture, nodeWasm } from './test-utils';
import { fromSql } from '@schemawerk/diagram-er';
import { sampleClasses } from './test-sample';
import { MODELS as EF_MODELS } from './efcore-models';
import {
  CSPROJ,
  cachedEfCoreVersion,
  dotnetBuild,
  hasCommand,
  removeProject,
  tempProject,
  tsCheck,
  writeFiles,
} from './compile-helpers';
import type { DiagramDocument } from '@schemawerk/core';

/**
 * Genereret kode skal kunne oversættes. C#-testene bruger `dotnet build` og springes over, hvis dotnet
 * ikke er installeret; EF Core-testen bruger også en EF Core-pakke fra NuGet-cachen.
 */

const exporter = createCodeExportService();
const gen = (type: string, id: string): CodeGenerator => {
  const g = exporter.generatorsFor(type).find((x) => x.id === id);
  if (!g) throw new Error(`mangler ${id}`);
  return g;
};
const importer = createCodeImportService(nodeWasm);
const DOTNET = hasCommand('dotnet');
const EF = cachedEfCoreVersion();

async function classesFrom(
  language: 'csharp' | 'typescript',
  folder: string,
  file?: string,
): Promise<DiagramDocument> {
  const files = fixture(folder).filter((f) =>
    file ? f.path === file : f.path.endsWith(language === 'csharp' ? '.cs' : '.ts'),
  );
  return (
    await importer.import(files, { languages: [language], includePrivate: true, target: 'class' })
  ).document;
}

if (!DOTNET) console.warn('dotnet er ikke installeret: C#-compile-testene springes over.');

describe.skipIf(!DOTNET)('compile: genereret C# (dotnet build)', () => {
  it('klassediagrammet fra C#-biblioteket bygger uden fejl', async () => {
    const doc = await classesFrom('csharp', 'csharp', 'Domain.cs');
    const { files } = gen('uml-class', 'csharp-classes').generate(doc, {
      namespace: '',
      pascalMembers: false,
    });
    const root = tempProject();
    try {
      writeFiles(root, files);
      writeFileSync(`${root}/Generated.csproj`, CSPROJ(null));
      const result = dotnetBuild(root);
      expect(result.output).not.toMatch(/error CS/);
      expect(result.ok, result.output).toBe(true);
    } finally {
      removeProject(root);
    }
  });

  it('ER-modellen med EF Core bygger uden fejl', async () => {
    if (!EF) return;
    const doc =
      fromSql(`CREATE TABLE customers (id INT PRIMARY KEY, email VARCHAR(255) NOT NULL UNIQUE);
CREATE TABLE orders (id BIGINT PRIMARY KEY, customer_id INT NOT NULL REFERENCES customers(id), total NUMERIC(12,2) NOT NULL);`).document;
    const { files } = gen('er', 'csharp-efcore').generate(doc, { namespace: 'Shop' });
    const root = tempProject();
    try {
      writeFiles(root, files);
      writeFileSync(`${root}/Generated.csproj`, CSPROJ(EF));
      const result = dotnetBuild(root);
      expect(result.ok, result.output).toBe(true);
    } finally {
      removeProject(root);
    }
  });
});

describe.skipIf(!DOTNET)('compile: bygget klassediagram', () => {
  it('C# med abstrakte metoder, override, interfaces, enum, struct og record bygger', () => {
    const { files } = gen('uml-class', 'csharp-classes').generate(sampleClasses(), {
      namespace: '',
    });
    const root = tempProject();
    try {
      writeFiles(root, files);
      writeFileSync(`${root}/Generated.csproj`, CSPROJ(null));
      const result = dotnetBuild(root);
      expect(result.output).not.toMatch(/error CS/);
      expect(result.ok, result.output).toBe(true);
    } finally {
      removeProject(root);
    }
  });
});

describe('compile: TypeScript bygget klassediagram', () => {
  it('TypeScript med arv, interfaces, enum og valgfrie felter typecheckes', () => {
    const { files } = gen('uml-class', 'typescript-classes').generate(sampleClasses(true), {
      layout: 'per-type',
    });
    const root = tempProject();
    try {
      writeFiles(root, files);
      expect(tsCheck(root).ok).toBe(true);
    } finally {
      removeProject(root);
    }
  });
});

describe.skipIf(!DOTNET)(
  'compile: EF Core-modellerne (arv, owned, relationer, konverteringer)',
  () => {
    it('genereret kode for alle konstruktioner bygger uden fejl', async () => {
      if (!EF) return;
      const root = tempProject();
      try {
        let n = 0;
        for (const source of Object.values(EF_MODELS)) {
          const doc = (
            await importer.import([{ path: 'Model.cs', text: source }], {
              languages: ['csharp'],
              includePrivate: true,
              target: 'er',
            })
          ).document;
          const { files } = gen('er', 'csharp-efcore').generate(doc, { namespace: `Model${++n}` });
          writeFiles(
            root,
            files.map((f) => ({ ...f, path: `Model${n}/${f.path}` })),
          );
        }
        writeFileSync(`${root}/Generated.csproj`, CSPROJ(EF));
        const result = dotnetBuild(root);
        expect(result.ok, result.output).toBe(true);
      } finally {
        removeProject(root);
      }
    });
  },
);

describe.skipIf(!DOTNET)('compile: ER med EF Core fra fixture', () => {
  it('EF Core-fixturen (med DbContext) bygger uden fejl', async () => {
    if (!EF) return;
    const doc = (
      await importer.import(fixture('efcore'), {
        languages: ['csharp'],
        includePrivate: true,
        target: 'er',
      })
    ).document;
    const { files } = gen('er', 'csharp-efcore').generate(doc, { namespace: 'Shop.Data' });
    const root = tempProject();
    try {
      writeFiles(root, files);
      writeFileSync(`${root}/Generated.csproj`, CSPROJ(EF));
      const result = dotnetBuild(root);
      expect(result.ok, result.output).toBe(true);
    } finally {
      removeProject(root);
    }
  });
});

describe('compile: genereret TypeScript (tsc)', () => {
  it('TypeScript-klassediagrammet (én fil pr. type) typecheckes', async () => {
    const doc = await classesFrom('typescript', 'typescript');
    const { files } = gen('uml-class', 'typescript-classes').generate(doc, { layout: 'per-type' });
    const root = tempProject();
    try {
      writeFiles(root, files);
      const result = tsCheck(root);
      expect(result.output).toBe('');
      expect(result.ok).toBe(true);
    } finally {
      removeProject(root);
    }
  });

  it('TypeScript som én fil typecheckes', async () => {
    const doc = await classesFrom('typescript', 'typescript');
    const { files } = gen('uml-class', 'typescript-classes').generate(doc, {
      layout: 'single',
      module: 'model',
    });
    const root = tempProject();
    try {
      writeFiles(root, files);
      expect(tsCheck(root).ok).toBe(true);
    } finally {
      removeProject(root);
    }
  });
});
