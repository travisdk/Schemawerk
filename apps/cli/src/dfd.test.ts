// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { exportSvg, levelScope, levelsOf } from './ops/convert';
import { addElement } from './ops/elements';
import { workspaceOf } from './ops/context';
import { typeById } from './types';

describe('dataflowdiagram fra kommandolinjen', () => {
  it('lægger et element i underdiagrammet for den angivne forælder', () => {
    const doc = typeById('dfd').createEmptyDocument();
    const system = doc.nodes[0]?.id ?? '';
    const made = addElement(workspaceOf(doc), { kind: 'process', parent: system, text: 'Ordre' });
    const node = made.doc.nodes.find((n) => n.id === made.id);
    expect(node).toMatchObject({ text: 'Ordre', data: { parent: system, number: 1 } });
  });

  it('finder niveauerne ved tal: top og nummeret på den nedbrudte proces', () => {
    let doc = typeById('dfd').createEmptyDocument();
    const system = doc.nodes[0]?.id ?? '';
    const made = addElement(workspaceOf(doc), { kind: 'process', parent: system, text: 'Ordre' });
    doc = made.doc;
    // «Ordre» står i System's underdiagram, men har ingen egne underprocesser endnu, så der er intet niveau for den.
    expect(levelsOf(doc).map((l) => l.title)).toEqual(['Level 0', '0 System']);
    expect(levelScope(doc, 'top')).toBeNull();
    expect(levelScope(doc, '0')).toBe(system);
    expect(() => levelScope(doc, '7')).toThrow(/No level "7"/);
  });

  it('tegner det valgte niveau som SVG', () => {
    let doc = typeById('dfd').createEmptyDocument();
    const system = doc.nodes[0]?.id ?? '';
    doc = addElement(workspaceOf(doc), { kind: 'process', parent: system, text: 'Ordre' }).doc;
    expect(exportSvg(doc, 'light', system)).toContain('Ordre');
    expect(exportSvg(doc, 'light', null)).not.toContain('Ordre');
  });
});
