// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { createDocument, type DiagramDocument } from '@schemawerk/core';
import { describe, expect, it } from 'vitest';
import { removeEffect } from './actions';
import { addElement, connect, setLinkText } from './commands';
import { ARROW, C4_TYPE_ID, COMPONENT, CONTAINER, PERSON, SYSTEM } from './constants';
import { derivedAt, levelDocument, relationsAt } from './derived';
import { derivedSources } from './derived-sources';
import { layoutC4 } from './layout';
import { c4TextFormats } from './text-formats';

type Link = readonly [from: string, to: string, label?: string, technology?: string];

function build(links: readonly Link[]): DiagramDocument {
  let doc = createDocument({
    id: 'd',
    diagramType: C4_TYPE_ID,
    title: 'T',
    now: '2026-01-01T00:00:00.000Z',
  });
  const elements = [
    ['gaest', PERSON, null],
    ['shop', SYSTEM, null],
    ['pay', SYSTEM, null],
    ['web', CONTAINER, 'shop'],
    ['api', CONTAINER, 'shop'],
    ['ctrl', COMPONENT, 'api'],
    ['svc', COMPONENT, 'api'],
  ] as const;
  elements.forEach(([id, type, scope], i) => {
    const at = { x: i * 300, y: 0 };
    doc = addElement(doc, type, { id, scope, at, text: id }).command.apply(doc).doc;
  });
  for (const [from, to, label, technology] of links) {
    const result = connect(doc, from, to, ARROW);
    if (!result) throw new Error(`${from} → ${to}`);
    doc = result.command.apply(doc).doc;
    if (!label && !technology) continue;
    const json = JSON.stringify({ label: label ?? '', technology: technology ?? '' });
    const edit = setLinkText(doc, result.edgeId, json);
    if (edit) doc = edit.apply(doc).doc;
  }
  return doc;
}

const summary = (doc: DiagramDocument, scope: string | null) =>
  derivedAt(doc, scope).map((e) => [e.source, e.target, e.data.label ?? '']);

describe('afledte relationer', () => {
  it('løfter en relation til en container op til systemet', () => {
    const doc = build([
      ['gaest', 'web', 'Booker', 'HTTPS'],
      ['api', 'pay', 'Opkræver'],
    ]);
    expect(summary(doc, null)).toEqual([
      ['gaest', 'shop', 'Booker [HTTPS]'],
      ['shop', 'pay', 'Opkræver'],
    ]);
  });

  it('løfter en relation fra en komponent op til containeren', () => {
    const doc = build([['svc', 'pay', 'Betaler']]);
    expect(summary(doc, 'shop')).toEqual([['api', 'pay', 'Betaler']]);
    expect(summary(doc, null)).toEqual([['shop', 'pay', 'Betaler']]);
  });

  it('samler flere relationer og viser kun en fælles teknologi', () => {
    const doc = build([
      ['gaest', 'web', 'Booker', 'HTTPS'],
      ['gaest', 'api', 'Ser', 'JSON'],
    ]);
    expect(summary(doc, null)).toEqual([['gaest', 'shop', 'Booker; Ser']]);
  });

  it('viser en fælles beskrivelse én gang og et antal, når teksten bliver for lang', () => {
    const same = build([
      ['gaest', 'web', 'Bruger', 'HTTPS'],
      ['gaest', 'api', 'Bruger', 'HTTPS'],
    ]);
    expect(summary(same, null)).toEqual([['gaest', 'shop', 'Bruger [HTTPS]']]);
    const long = build([
      ['gaest', 'web', 'a'.repeat(40)],
      ['gaest', 'api', 'b'.repeat(40)],
    ]);
    expect(summary(long, null)).toEqual([['gaest', 'shop', '2 relations']]);
  });

  it('skjuler relationer inden for samme synlige element', () => {
    const doc = build([
      ['web', 'api'],
      ['ctrl', 'svc'],
    ]);
    expect(derivedAt(doc, null)).toEqual([]);
    expect(derivedAt(doc, 'shop')).toEqual([]);
  });

  it('lader en direkte relation vinde over den afledte, uanset retning', () => {
    const doc = build([
      ['shop', 'gaest', 'Skriver til'],
      ['gaest', 'web', 'Booker'],
    ]);
    expect(derivedAt(doc, null)).toEqual([]);
    expect(relationsAt(doc, null)).toHaveLength(1);
  });

  it('siger, hvor relationen kommer fra og på hvilket niveau', () => {
    const doc = build([['gaest', 'web', 'Booker']]);
    const [edge] = derivedAt(doc, null);
    expect(derivedSources(doc, null, edge?.id ?? '')).toMatchObject([
      { text: 'gaest → web: Booker', scope: 'shop', level: 'System context › shop' },
    ]);
  });

  it('sletter ikke en afledt relation, men siger hvor de rigtige ligger', () => {
    const doc = build([['gaest', 'web']]);
    const effect = removeEffect({
      doc,
      selection: 'derived:gaest:shop',
      scope: null,
      layout: layoutC4(doc, { scope: null }),
    });
    expect(effect?.command).toBeUndefined();
    expect(effect?.notice).toContain('System context › shop');
  });
});

describe('eksport pr. niveau', () => {
  const doc = build([
    ['gaest', 'web', 'Booker'],
    ['svc', 'pay', 'Betaler'],
  ]);
  const exported = (id: string, scope: string | null) =>
    c4TextFormats.textExports?.find((f) => f.id === id)?.export(doc, scope) ?? '';

  it.each(['c4plantuml-level', 'mermaid-c4-level'])('%s tager de afledte med som Rel', (id) => {
    const context = exported(id, null);
    expect(context).toContain('Rel(gaest, shop, "Booker")');
    expect(context).toContain('Rel(shop, pay, "Betaler")');
    expect(context).not.toContain('Container(');
    expect(exported(id, 'shop')).toContain('Rel(api, pay, "Betaler")');
  });

  it('gemmer aldrig en afledt relation i dokumentet', () => {
    expect(levelDocument(doc, null).edges).toHaveLength(2);
    expect(doc.edges.map((e) => [e.source, e.target])).toEqual([
      ['gaest', 'web'],
      ['svc', 'pay'],
    ]);
  });
});
