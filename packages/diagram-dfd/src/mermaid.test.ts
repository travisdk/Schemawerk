// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { toMermaidDfd } from './mermaid';
import { nested } from './test-utils';

describe('Mermaid-eksport', () => {
  it('skriver underdiagrammet som subgraph og kun de videreførte strømme', () => {
    const lines = toMermaidDfd(nested()).split('\n');
    expect(lines.filter((l) => l.startsWith('%%'))).toHaveLength(3);
    expect(lines).toContain('flowchart TD');
    expect(lines).toContain('  subgraph n1 ["0 sys"]');
    expect(lines).toContain('    n5[("D1 lager")]');
    expect(lines).toContain('  n2 -->|"ind-a"| n3');
    expect(lines).toContain('  n1 -->|"ud"| n2');
    expect(lines.join('\n')).not.toContain('"ind"|');
  });
});
