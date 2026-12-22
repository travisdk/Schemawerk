// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { errorsOf } from '@schemawerk/core';
import { build, nested, found } from './test-utils';
import { flowWarning, processWarnings, unattachedFlows, validateDfd } from './validate';

describe('regler', () => {
  it('advarer om strømme uden en proces, men forbyder dem ikke', () => {
    const doc = build(
      [
        ['x', 'e'],
        ['y', 'e'],
        ['d', 's'],
        ['d2', 's'],
        ['p', 'p'],
      ],
      [
        ['ee', 'x', 'y'],
        ['es', 'x', 'd'],
        ['ss', 'd', 'd2'],
        ['ok', 'd', 'p'],
      ],
    );
    const warnings = doc.edges.map((e) => flowWarning(doc, e));
    expect(warnings.map(Boolean)).toEqual([true, true, true, false]);
    expect(new Set(warnings).size).toBe(4);
    expect(errorsOf(validateDfd(doc))).toEqual([]);
  });

  it('advarer om en proces uden ind- eller udgående strøm', () => {
    const doc = build(
      [
        ['p', 'p'],
        ['x', 'e'],
      ],
      [['f', 'x', 'p']],
    );
    expect(processWarnings(doc, found(doc.nodes[0]))).toHaveLength(1);
    expect(processWarnings(doc, found(doc.nodes[1]))).toEqual([]);
  });

  it('nævner forælderens strømme, der ikke er ført videre', () => {
    expect(unattachedFlows(nested(), 'sys').map((f) => f.edge.id)).toEqual(['ud']);
    expect(unattachedFlows(nested(), 'a')).toEqual([]);
  });
});
