// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { exportSvg } from './ops/convert';
import { iconArg, setDecor } from './ops/decor';
import { describeDocument } from './ops/describe';
import { addElement, updateElement } from './ops/elements';
import { workspaceOf } from './ops/context';
import { typeById } from './types';

describe('arkitekturoversigt fra kommandolinjen og MCP', () => {
  const empty = () => typeById('architecture').createEmptyDocument();

  it('opretter en zone med indhold, sætter ikon og beskrivelse og viser dem', () => {
    const zone = addElement(workspaceOf(empty()), { kind: 'zone', text: 'I skyen' });
    const made = addElement(workspaceOf(zone.doc), {
      kind: 'component',
      parent: zone.id,
      text: 'Database\nKundedata',
    });
    let doc = setDecor(made.doc, [made.id], { kind: 'icons', refs: [iconArg('database')] }).doc;
    doc = updateElement(workspaceOf(doc), { id: made.id, text: 'Kunder' });
    const element = describeDocument(doc).elements.at(-1);
    expect(element).toMatchObject({
      text: 'Kunder',
      properties: { zone: zone.id, description: 'Kundedata', icon: 'lucide:database' },
    });
    expect(exportSvg(doc, 'light', null)).toContain('viewBox="0 0 24 24"');
  });

  it('fjerner ikonet igen og afviser flere ikoner på ét element', () => {
    const doc = empty();
    const id = doc.nodes[0]?.id ?? '';
    const set = setDecor(doc, [id], { kind: 'icons', refs: [iconArg('cloud')] }).doc;
    expect(setDecor(set, [id], { kind: 'clearIcons' }).doc.nodes[0]?.data.icon).toBeUndefined();
    expect(() =>
      setDecor(doc, [id], { kind: 'icons', refs: [iconArg('cloud'), iconArg('server')] }),
    ).toThrow(/one icon each/);
  });
});
