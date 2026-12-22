// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import {
  parseDocument,
  serializeDocument,
  type Command,
  type DiagramDocument,
} from '@schemawerk/core';
import {
  addElement,
  connect,
  deleteArchElement,
  editElementText,
  setElementIcon,
} from './commands';
import { ARROW, COMPONENT_NODE, PERSON_ICON, PERSON_NODE, ZONE_NODE } from './constants';
import { layoutArchitecture } from './layout';
import { descriptionOf, iconOf, zoneOf } from './model';
import { moveElement } from './move';
import { createArchitectureType } from './type';
import { zoneRects } from './zones';

const type = createArchitectureType({});

const apply = (doc: DiagramDocument, command: Command | null) =>
  command ? command.apply(doc).doc : doc;

function add(doc: DiagramDocument, kind: string, id: string, x: number, zone?: string) {
  const options = { id, at: { x, y: 0 }, exact: true, ...(zone ? { zone } : {}) };
  return apply(doc, addElement(doc, kind, options).command);
}

const empty = (): DiagramDocument => ({ ...type.createEmptyDocument(), nodes: [] });
function must<T>(value: T | null | undefined): T {
  if (value === null || value === undefined) throw new Error('mangler');
  return value;
}
const node = (doc: DiagramDocument, id: string) => must(doc.nodes.find((n) => n.id === id));

describe('arkitekturoversigtens kommandoer', () => {
  it('giver en person et person-ikon, en komponent intet', () => {
    const doc = add(add(empty(), PERSON_NODE, 'p', 0), COMPONENT_NODE, 'c', 400);
    expect(iconOf(node(doc, 'p'))).toBe(PERSON_ICON);
    expect(iconOf(node(doc, 'c'))).toBeNull();
  });

  it('sætter og fjerner ikonet, og kun id gemmes', () => {
    let doc = add(empty(), COMPONENT_NODE, 'c', 0);
    doc = apply(doc, setElementIcon(doc, 'c', 'lucide:database'));
    expect(serializeDocument(doc)).toContain('"icon": "lucide:database"');
    expect(serializeDocument(doc)).not.toContain('<path');
    doc = apply(doc, setElementIcon(doc, 'c', null));
    expect(node(doc, 'c').data.icon).toBeUndefined();
  });

  it('tegner et ukendt ikon med pladsholderen uden at ødelægge filen', () => {
    let doc = add(empty(), COMPONENT_NODE, 'c', 0);
    doc = apply(doc, setElementIcon(doc, 'c', 'andet:findes-ikke'));
    const parsed = parseDocument(serializeDocument(doc));
    expect(parsed.ok).toBe(true);
    const svg = must(type.renderSvg)(doc, layoutArchitecture(doc), { theme: 'light' });
    expect(svg).toContain('stroke-dasharray');
  });

  it('deler teksten i navn og beskrivelse og beholder beskrivelsen uden linjeskift', () => {
    let doc = add(empty(), COMPONENT_NODE, 'c', 0);
    doc = apply(doc, editElementText(doc, 'c', 'Webshop\nSælger varer'));
    expect(node(doc, 'c').text).toBe('Webshop');
    doc = apply(doc, editElementText(doc, 'c', 'Butik'));
    expect(descriptionOf(node(doc, 'c'))).toBe('Sælger varer');
    doc = apply(doc, editElementText(doc, 'c', 'Butik\n'));
    expect(descriptionOf(node(doc, 'c'))).toBe('');
  });

  it('flytter ind i og ud af en zone, og zonen omslutter indholdet', () => {
    let doc = add(add(empty(), ZONE_NODE, 'z', 0), COMPONENT_NODE, 'c', 600);
    doc = apply(doc, moveElement(doc, 'c', { x: 24, y: 48 }));
    expect(zoneOf(node(doc, 'c'))).toBe('z');
    const zone = must(zoneRects(doc).get('z'));
    expect(zone.x).toBeLessThan(24);
    doc = apply(doc, moveElement(doc, 'c', { x: 900, y: 48 }));
    expect(zoneOf(node(doc, 'c'))).toBeNull();
  });

  it('flytter zonens indhold med og frigiver det, når zonen slettes', () => {
    let doc = add(empty(), ZONE_NODE, 'z', 0);
    doc = add(doc, COMPONENT_NODE, 'c', 48, 'z');
    const before = node(doc, 'c').data.x as number;
    const rect = must(zoneRects(doc).get('z'));
    doc = apply(doc, moveElement(doc, 'z', { x: rect.x + 160, y: rect.y }));
    expect(node(doc, 'c').data.x).toBe(before + 160);
    doc = apply(doc, deleteArchElement(doc, 'z'));
    expect(zoneOf(node(doc, 'c'))).toBeNull();
    expect(doc.nodes.map((n) => n.id)).toEqual(['c']);
  });

  it('forbinder kun elementer, ikke zoner', () => {
    let doc = add(add(empty(), ZONE_NODE, 'z', 0), COMPONENT_NODE, 'a', 400);
    doc = add(doc, COMPONENT_NODE, 'b', 700);
    expect(connect(doc, 'a', 'z', ARROW)).toBeNull();
    expect(connect(doc, 'a', 'b', ARROW)).not.toBeNull();
  });
});
