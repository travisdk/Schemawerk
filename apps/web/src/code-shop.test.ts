// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { createCodeImportService } from '@schemawerk/code-sync';
import {
  buildExampleDocument,
  exampleDocument,
  serializeDocument,
  type DiagramDocument,
} from '@schemawerk/core';
import { describe, expect, it } from 'vitest';
import { codeExamples, SHOP_EXAMPLE_ID, SHOP_TITLE } from './code-shop';
import { SHOP_V1, SHOP_V2 } from './code-shop/files';

const require = createRequire(import.meta.url);
const grammar = (name: string, file: string) =>
  join(dirname(require.resolve(`${name}/package.json`)), file);
const service = createCodeImportService((name) =>
  Promise.resolve(
    new Uint8Array(
      readFileSync(
        name === 'runtime'
          ? require.resolve('web-tree-sitter/web-tree-sitter.wasm')
          : name === 'csharp'
            ? grammar('tree-sitter-c-sharp', 'tree-sitter-c_sharp.wasm')
            : grammar('tree-sitter-typescript', 'tree-sitter-typescript.wasm'),
      ),
    ),
  ),
);

async function build(): Promise<DiagramDocument> {
  const { document } = await service.import(SHOP_V1, {
    languages: ['csharp'],
    includePrivate: false,
    target: 'er',
    efSource: 'snapshot',
  });
  const marked = {
    ...document,
    nodes: document.nodes.map((n) => ({ ...n, data: { ...n.data, example: SHOP_EXAMPLE_ID } })),
  };
  const importer = { id: 'code', label: '', extensions: [], import: () => marked };
  return buildExampleDocument(
    { textImports: [importer] },
    { id: 'er-code-shop', importer: 'code', text: '' },
    SHOP_TITLE.en,
  );
}

describe('kodeeksemplet', () => {
  it('diagrammet svarer til version 1 af koden (kør med -u efter en ændring)', async () => {
    const json = `${JSON.stringify(JSON.parse(serializeDocument(await build())), null, 2)}\n`;
    await expect(json).toMatchFileSnapshot('./code-shop/shop.json');
  });

  it('er ajour med version 1, og version 2 giver de viste ændringer', async () => {
    const [example] = codeExamples;
    if (!example) throw new Error('no example');
    const doc = exampleDocument(example, 'da');
    const options = {
      languages: ['csharp' as const],
      includePrivate: false,
      target: 'er' as const,
    };
    expect((await service.update(doc, SHOP_V1, options)).changes).toEqual([]);
    const { changes } = await service.update(doc, SHOP_V2, options);
    expect(changes.map((c) => `${c.kind} ${c.element} ${c.name}`)).toEqual([
      'added table Categories',
      'removed column Customers.Phone',
      'added column Customers.LoyaltyPoints',
      'changed column Products.Price',
      'added column Products.CategoryId',
      'added column Products.Sku',
      'added relation Products → Categories',
    ]);
  });
});
