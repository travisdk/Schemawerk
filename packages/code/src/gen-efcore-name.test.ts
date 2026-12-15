// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { createDocument, type DiagramDocument } from '@schemawerk/core';
import { describe, expect, it } from 'vitest';
import { generateEfCore } from './gen-efcore';

function doc(title: string): DiagramDocument {
  return createDocument({
    id: 'd',
    diagramType: 'er',
    title,
    now: '2026-01-01T00:00:00Z',
    nodes: [
      {
        id: 'o',
        type: 'er.entity',
        text: 'Order',
        data: { x: 0, y: 0, attributes: [{ name: 'id', type: 'int', pk: true, nullable: false }] },
      },
    ],
  });
}

const contextClass = (files: readonly { path: string; text: string }[]) =>
  files.find((f) => f.path.endsWith('DbContext.cs'))?.path;

describe('navnet på DbContext', () => {
  it('bygges af filnavnet, når filen er gemt', () => {
    const { files } = generateEfCore(doc('Untitled ER diagram'), {
      namespace: '',
      fileName: 'OrderSys.swerk',
    });
    expect(contextClass(files)).toBe('OrderSysDbContext.cs');
  });

  it('bruger diagrammets titel, når filen ikke er gemt', () => {
    const { files } = generateEfCore(doc('Webshop'), { namespace: '', fileName: null });
    expect(contextClass(files)).toBe('WebshopDbContext.cs');
  });
});
