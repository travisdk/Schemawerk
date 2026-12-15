// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { createDocument, type DiagramDocument } from '@schemawerk/core';
import { describe, expect, it } from 'vitest';
import { generateEfCore } from './gen-efcore';
import { usingsFor } from './gen-usings';

describe('using-linjer', () => {
  it('tages kun med, når filen bruger navnerummet', () => {
    expect(usingsFor('public int Id { get; set; }')).toEqual([]);
    expect(usingsFor('public List<int> Ids { get; set; }')).toEqual([
      'using System.Collections.Generic;',
    ]);
    expect(usingsFor('public DateTime At { get; set; }')).toEqual(['using System;']);
  });

  it('en EF Core-entitet uden samlinger, datoer eller guider får ingen using-linjer for dem', () => {
    const doc: DiagramDocument = createDocument({
      id: 'd',
      diagramType: 'er',
      title: 'Shop',
      now: '2026-01-01T00:00:00Z',
      nodes: [
        {
          id: 'o',
          type: 'er.entity',
          text: 'Order',
          data: {
            x: 0,
            y: 0,
            attributes: [{ name: 'id', type: 'int', pk: true, nullable: false }],
          },
        },
      ],
    });
    const entity = generateEfCore(doc, { namespace: '', fileName: null }).files.find(
      (f) => f.path === 'Order.cs',
    );
    expect(entity?.text).not.toMatch(/using System\.Collections\.Generic;/);
    expect(entity?.text).toMatch(/using System\.ComponentModel\.DataAnnotations;/);
  });
});
