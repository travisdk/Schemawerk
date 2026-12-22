// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  createDocument,
  type DiagramDocument,
  type DiagramNode,
  type JsonObject,
} from '@schemawerk/core';
import { describe, expect, it } from 'vitest';
import { CONTAINER, COMPONENT, PERSON, SYSTEM } from './constants';
import { c4Levels } from './levels';

const node = (id: string, type: string, data: JsonObject = {}, text = id): DiagramNode => ({
  id,
  type,
  text,
  data,
});

const doc = (nodes: DiagramNode[]): DiagramDocument => ({
  ...createDocument({ id: 'd', diagramType: 'c4', title: 'T', now: '2026-01-01T00:00:00.000Z' }),
  nodes,
});

const sample = doc([
  node('kunde', PERSON),
  node('webshop', SYSTEM, {}, 'Webshop'),
  node('betaling', SYSTEM, { external: true }),
  node('api', CONTAINER, { owner: 'webshop' }, 'API'),
  node('ctrl', COMPONENT, { owner: 'api' }),
]);

describe('C4-niveauer', () => {
  it('går fra systemkonteksten til systemer og til containere', () => {
    expect(c4Levels.scopes(sample)).toEqual([null, 'webshop', 'api']);
  });

  it('eksterne systemer kan ikke åbnes', () => {
    expect(c4Levels.scopes(sample)).not.toContain('betaling');
  });

  it('stien viser system og container, så brødkrummerne kan bruges', () => {
    expect(c4Levels.path(sample, null).map((s) => s.label)).toEqual(['System context']);
    expect(c4Levels.path(sample, 'webshop').map((s) => s.label)).toEqual([
      'System context',
      'Webshop',
    ]);
    expect(c4Levels.path(sample, 'api').map((s) => s.label)).toEqual([
      'System context',
      'Webshop',
      'API',
    ]);
  });

  it('et element hører til det niveau det vises på', () => {
    expect(c4Levels.scopeOf(sample, 'kunde')).toBeNull();
    expect(c4Levels.scopeOf(sample, 'api')).toBe('webshop');
    expect(c4Levels.scopeOf(sample, 'ctrl')).toBe('api');
  });

  it('et navn der ændres, står i stien med det samme', () => {
    const renamed = doc(
      sample.nodes.map((n) => (n.id === 'webshop' ? { ...n, text: 'Netbutik' } : n)),
    );
    expect(c4Levels.path(renamed, 'api').map((s) => s.label)).toEqual([
      'System context',
      'Netbutik',
      'API',
    ]);
  });
});
