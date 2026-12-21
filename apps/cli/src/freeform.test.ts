// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { workspaceOf } from './ops/context';
import { addElement, updateElement } from './ops/elements';
import { addRelation, updateRelation } from './ops/relations';
import { appearanceArgs, groupFreeform, setFreeformAppearance } from './ops/freeform';
import { exportSvg } from './ops/convert';
import { describeDocument } from './ops/describe';
import { typeById } from './types';

describe('Frit diagram fra kommandolinjen og MCP', () => {
  function sample() {
    const doc = typeById('freeform').createEmptyDocument();
    const a = addElement(workspaceOf(doc), { kind: 'rectangle', text: 'Server' });
    const b = addElement(workspaceOf(a.doc), { kind: 'ellipse', text: 'Klient' });
    const line = addRelation(workspaceOf(b.doc), { source: a.id, target: b.id });
    return { doc: line.doc, a: a.id, b: b.id, line: line.id };
  }

  it('er registreret og starter tomt', () => {
    expect(typeById('freeform').createEmptyDocument().nodes).toEqual([]);
  });

  it('opretter figurer og en linje og beskriver dem', () => {
    const { doc, a } = sample();
    expect(doc.nodes.find((n) => n.id === a)?.data.shape).toBe('rectangle');
    expect(doc.edges).toHaveLength(1);
    expect(JSON.stringify(describeDocument(doc))).toContain('Klient');
  });

  it('ændrer udseende på figurer og linjer', () => {
    const { doc, a, line } = sample();
    let next = updateElement(workspaceOf(doc), { id: a, text: 'Webserver', color: 'blue' });
    next = updateRelation(workspaceOf(next), { id: line, label: 'HTTP' });
    expect(next.nodes.find((n) => n.id === a)?.text).toBe('Webserver');
    expect(next.edges.find((e) => e.id === line)?.data.label).toBe('HTTP');
  });

  it('eksporterer SVG i begge temaer', () => {
    const { doc } = sample();
    expect(exportSvg(doc, 'light')).toContain('Server');
    expect(exportSvg(doc, 'dark')).toContain('Klient');
  });

  it('sætter udseende med en fri farve og stiplet streg, og grupperer', () => {
    const { doc, a, b, line } = sample();
    const styled = setFreeformAppearance(
      doc,
      ['Server', line],
      appearanceArgs(['fill=#ff8800', 'stroke=#112233', 'dash=dashed', 'opacity=0.5']),
    );
    expect(styled.nodes.find((n) => n.id === a)?.data).toMatchObject({
      fill: '#ff8800',
      opacity: 0.5,
    });
    expect(styled.edges[0]?.data).toMatchObject({ stroke: '#112233', dash: 'dashed' });
    expect(exportSvg(styled, 'light')).toContain('#ff8800');
    const grouped = groupFreeform(styled, ['Server', 'Klient'], true);
    const group = grouped.nodes.find((n) => n.id === a)?.data.group;
    expect(group).toBeTruthy();
    expect(grouped.nodes.find((n) => n.id === b)?.data.group).toBe(group);
    const loose = groupFreeform(grouped, ['Server'], false);
    expect(loose.nodes.find((n) => n.id === a)?.data.group).toBeUndefined();
  });

  it('afviser ukendte egenskaber og andre diagramtyper', () => {
    expect(() => appearanceArgs(['colour=red'])).toThrow(/key=value/);
    expect(() => appearanceArgs(['opacity=meget'])).toThrow(/number/);
    const mind = typeById('mindmap').createEmptyDocument();
    expect(() => groupFreeform(mind, ['x', 'y'], true)).toThrow(/freeform/);
  });
});
