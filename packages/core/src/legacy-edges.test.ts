// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { upgradeLegacyEdges } from './legacy-edges';

const old = {
  type: 'uml.id-reference',
  data: { label: '«id» CustomerId', targetLabel: '1' },
};

describe('upgradeLegacyEdges', () => {
  it('gør «Reference by id» til en association med «by id» og beholder resten', () => {
    const upgraded = upgradeLegacyEdges({ edges: [old, { type: 'uml.association', data: {} }] });
    expect(upgraded.edges).toEqual([
      {
        type: 'uml.directed-association',
        data: { label: '«by id» CustomerId', targetLabel: '1' },
      },
      { type: 'uml.association', data: {} },
    ]);
  });

  it('gælder også skjulte relationer og rører ikke dokumenter uden dem', () => {
    const upgraded = upgradeLegacyEdges({ edges: [], hidden: { nodes: [], edges: [old] } });
    expect(JSON.stringify(upgraded.hidden)).toContain('uml.directed-association');
    expect('hidden' in upgradeLegacyEdges({ edges: [] })).toBe(false);
  });
});
