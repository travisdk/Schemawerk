// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { g } from './gen-messages';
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

const PASCAL_OPTION = {
  kind: 'boolean' as const,
  id: 'pascalMembers',
  get label() {
    return g('option.pascalMembers');
  },
  default: true,
};

const NAMESPACE_OPTION = {
  kind: 'text' as const,
  id: 'namespace',
  get label() {
    return g('option.namespace');
  },
  default: '',
};

const csharpClasses: CodeGenerator = {
  id: 'csharp-classes',
  get label() {
    return g('csharp.classes');
  },
  diagramType: 'uml-class',
  options: [NAMESPACE_OPTION, PASCAL_OPTION],
  generate(doc: DiagramDocument, settings): CodeGenerated {
    return generateCsharpClasses(readClassView(doc), {
      namespace: text(settings, 'namespace', ''),
      pascalMembers: settings.pascalMembers !== false,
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
      get label() {
        return g('ts.files');
      },
      default: 'per-type',
      choices: [
        {
          id: 'per-type',
          get label() {
            return g('ts.perType');
          },
        },
        {
          id: 'single',
          get label() {
            return g('ts.single');
          },
        },
      ],
    },
    {
      kind: 'choice',
      id: 'enums',
      get label() {
        return g('ts.enums');
      },
      default: 'enum',
      choices: [
        { id: 'enum', label: 'enum' },
        {
          id: 'union',
          get label() {
            return g('ts.union');
          },
        },
      ],
    },
    {
      kind: 'text',
      id: 'module',
      get label() {
        return g('ts.module');
      },
      default: 'model',
    },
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
  get label() {
    return g('csharp.efcore');
  },
  diagramType: 'er',
  options: [NAMESPACE_OPTION],
  generate(doc, settings, context): CodeGenerated {
    return generateEfCore(doc, {
      namespace: text(settings, 'namespace', ''),
      fileName: context?.fileName ?? null,
    });
  },
};

/** Alle kodeeksport-generatorer; værten registrerer dem ligesom kodeimporten. */
export function createCodeExportService(): CodeExportService {
  const all = [csharpClasses, typescriptClasses, csharpEfCore];
  return { generatorsFor: (diagramType) => all.filter((g) => g.diagramType === diagramType) };
}
