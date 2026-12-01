// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type {
  CodeExportService,
  CodeGenerator,
  CodeGenerated,
  DiagramDocument,
} from '@schemawerk/core';
import { generateCsharpClasses } from './gen-csharp';
import { generateEfCore } from './gen-efcore';
import { generateTypescriptClasses } from './gen-typescript';
import { readClassView } from './view';

/** Generatorerne for kode → diagram-eksport: C# og TypeScript for klassediagrammer, C# for ER (EF Core). */

const text = (s: Readonly<Record<string, string | boolean>>, id: string, fallback: string) => {
  const value = s[id];
  return typeof value === 'string' ? value : fallback;
};

const NAMESPACE_OPTION = {
  kind: 'text' as const,
  id: 'namespace',
  label: 'Navnerum (for typer uden et)',
  default: '',
};

const csharpClasses: CodeGenerator = {
  id: 'csharp-classes',
  label: 'C# (klasser)',
  diagramType: 'uml-class',
  options: [NAMESPACE_OPTION],
  generate(doc: DiagramDocument, settings): CodeGenerated {
    return generateCsharpClasses(readClassView(doc), {
      namespace: text(settings, 'namespace', ''),
    });
  },
};

const typescriptClasses: CodeGenerator = {
  id: 'typescript-classes',
  label: 'TypeScript',
  diagramType: 'uml-class',
  options: [
    {
      kind: 'choice',
      id: 'layout',
      label: 'Filer',
      default: 'per-type',
      choices: [
        { id: 'per-type', label: 'Én fil pr. type' },
        { id: 'single', label: 'Alt i én fil' },
      ],
    },
    {
      kind: 'choice',
      id: 'enums',
      label: 'Enum-typer som',
      default: 'enum',
      choices: [
        { id: 'enum', label: 'enum' },
        { id: 'union', label: 'Union-type af strenge' },
      ],
    },
    { kind: 'text', id: 'module', label: 'Filnavn når alt er i én fil', default: 'model' },
  ],
  generate(doc, settings): CodeGenerated {
    return generateTypescriptClasses(readClassView(doc), {
      layout: text(settings, 'layout', 'per-type') === 'single' ? 'single' : 'per-type',
      enums: text(settings, 'enums', 'enum') === 'union' ? 'union' : 'enum',
      moduleName: text(settings, 'module', 'model') || 'model',
    });
  },
};

const csharpEfCore: CodeGenerator = {
  id: 'csharp-efcore',
  label: 'C# med EF Core',
  diagramType: 'er',
  options: [NAMESPACE_OPTION],
  generate(doc, settings): CodeGenerated {
    return generateEfCore(doc, { namespace: text(settings, 'namespace', '') });
  },
};

/** Alle kodeeksport-generatorer; værten registrerer dem ligesom kodeimporten. */
export function createCodeExportService(): CodeExportService {
  const all = [csharpClasses, typescriptClasses, csharpEfCore];
  return { generatorsFor: (diagramType) => all.filter((g) => g.diagramType === diagramType) };
}
