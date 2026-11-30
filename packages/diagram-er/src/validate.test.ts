// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { createRegistry, errorsOf, parseDocument, serializeDocument } from '@schemawerk/core';
import { attributeJson } from './entity';
import { attr, erType, shopDoc } from './test-utils';
import { validateErDiagram } from './validate';

describe('validering', () => {
  it('et gyldigt diagram har ingen fejl', () => {
    expect(validateErDiagram(shopDoc())).toEqual([]);
  });

  it('dublerede entitetsnavne og attributnavne er fejl (uden forskel på store og små bogstaver)', () => {
    const doc = shopDoc();
    const bad = {
      ...doc,
      nodes: doc.nodes.map((n, i) =>
        i === 1
          ? {
              ...n,
              text: 'CUSTOMER',
              data: {
                ...n.data,
                attributes: [
                  attributeJson(attr('id', 'int', { pk: true })),
                  attributeJson(attr('ID', 'int')),
                ],
              },
            }
          : n,
      ),
    };
    const messages = errorsOf(validateErDiagram(bad)).map((i) => i.message);
    expect(messages.some((m) => m.includes('CUSTOMER'))).toBe(true);
    expect(messages.some((m) => m.includes('ID'))).toBe(true);
  });

  it('en entitet uden primærnøgle giver kun en advarsel, så filen kan åbnes', () => {
    const doc = shopDoc();
    const noKey = {
      ...doc,
      nodes: doc.nodes.map((n, i) =>
        i === 0
          ? { ...n, data: { ...n.data, attributes: [attributeJson(attr('name', 'text'))] } }
          : n,
      ),
    };
    const issues = validateErDiagram(noKey);
    expect(issues).toHaveLength(1);
    expect(issues[0]?.severity).toBe('warning');
    const parsed = parseDocument(serializeDocument(noKey), { registry: createRegistry([erType]) });
    expect(parsed.ok).toBe(true);
  });

  it('ukendte relationer og kardinaliteter er fejl', () => {
    const doc = shopDoc();
    const bad = {
      ...doc,
      edges: doc.edges.map((e, i) =>
        i === 0 ? { ...e, type: 'x' } : { ...e, data: { ...e.data, sourceCardinality: 'many' } },
      ),
    };
    expect(errorsOf(validateErDiagram(bad))).toHaveLength(2);
  });
});
