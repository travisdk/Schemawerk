// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import {
  applyEffect,
  createRegistry,
  handleKey,
  parseDocument,
  serializeDocument,
  type Command,
  type DiagramDocument,
  type EditorContext,
  type NodeLayout,
} from '@schemawerk/core';
import { rectsOverlap, snap } from '@schemawerk/diagram-common';
import { arrangeUseCases } from './arrange';
import {
  addActor,
  addSystem,
  addUseCase,
  changeUseCaseKind,
  connectUseCase,
  deleteUseCaseElement,
  moveElement,
  resolveKind,
  setAssociationLabel,
} from './commands';
import {
  ACTOR_NODE,
  ASSOCIATION,
  EXTEND,
  GENERALIZATION,
  INCLUDE,
  SYSTEM_NODE,
  USECASE_NODE,
} from './constants';
import { layoutUseCaseDiagram, relationData, systemOf, useCaseNodeData } from './layout';
import { fromPlantUmlUseCase, toPlantUmlUseCase } from './plantuml';
import { renderUseCaseSvg } from './svg';
import { createUmlUseCaseType } from './type';
import { validateUseCaseDiagram } from './validate';

const type = createUmlUseCaseType({});

const apply = (doc: DiagramDocument, command: Command | null | undefined) => {
  if (!command) throw new Error('forventede en kommando');
  return command.apply(doc).doc;
};

const ctx = (doc: DiagramDocument, selection: string | null = null): EditorContext => ({
  doc,
  layout: layoutUseCaseDiagram(doc),
  selection,
});

/** Kunde → (Bestil, Betal) i systemet Webshop; Bestil «include» Betal; VIP ▷ Kunde; Log ind udenfor. */
function sample(): DiagramDocument {
  let doc: DiagramDocument = {
    ...type.createEmptyDocument({ id: 'doc', now: '2026-01-01T00:00:00Z' }),
    nodes: [],
    edges: [],
  };
  doc = apply(doc, addSystem(doc, { id: 'sys', at: { x: 0, y: 0 }, text: 'Webshop' }).command);
  doc = apply(
    doc,
    addUseCase(doc, {
      id: 'bestil',
      at: { x: 40, y: 80 },
      exact: true,
      text: 'Bestil vare',
      system: 'sys',
    }).command,
  );
  doc = apply(
    doc,
    addUseCase(doc, {
      id: 'betal',
      at: { x: 40, y: 200 },
      exact: true,
      text: 'Betal',
      system: 'sys',
    }).command,
  );
  doc = apply(
    doc,
    addUseCase(doc, { id: 'login', at: { x: 600, y: 80 }, exact: true, text: 'Log ind' }).command,
  );
  doc = apply(
    doc,
    addActor(doc, { id: 'kunde', at: { x: -240, y: 100 }, exact: true, text: 'Kunde' }).command,
  );
  doc = apply(
    doc,
    addActor(doc, { id: 'vip', at: { x: -240, y: 260 }, exact: true, text: 'VIP' }).command,
  );
  doc = apply(doc, connectUseCase(doc, 'kunde', 'bestil', INCLUDE, 'a1')?.command);
  doc = apply(doc, connectUseCase(doc, 'bestil', 'betal', INCLUDE, 'i1')?.command);
  doc = apply(doc, connectUseCase(doc, 'vip', 'kunde', ASSOCIATION, 'g1')?.command);
  return doc;
}

describe('regler for relationer', () => {
  it('vælger en gyldig relation ud fra elementtyperne', () => {
    expect(resolveKind(ACTOR_NODE, USECASE_NODE, INCLUDE)).toBe(ASSOCIATION);
    expect(resolveKind(ACTOR_NODE, ACTOR_NODE, ASSOCIATION)).toBe(GENERALIZATION);
    expect(resolveKind(USECASE_NODE, USECASE_NODE, EXTEND)).toBe(EXTEND);
    expect(resolveKind(SYSTEM_NODE, USECASE_NODE, ASSOCIATION)).toBeNull();
    const doc = sample();
    expect(doc.edges.map((e) => [e.id, e.type])).toEqual([
      ['a1', ASSOCIATION],
      ['i1', INCLUDE],
      ['g1', GENERALIZATION],
    ]);
  });

  it('vender associationer så de går fra aktør til use case', () => {
    const doc = sample();
    const next = apply(doc, connectUseCase(doc, 'login', 'kunde', INCLUDE, 'x')?.command);
    expect(next.edges.at(-1)).toMatchObject({
      type: ASSOCIATION,
      source: 'kunde',
      target: 'login',
    });
    expect(connectUseCase(doc, 'sys', 'kunde', ASSOCIATION)).toBeNull();
  });

  it('skifter kun relationstype når den nye er gyldig', () => {
    const doc = sample();
    expect(apply(doc, changeUseCaseKind(doc, 'i1', EXTEND)).edges[1]?.type).toBe(EXTEND);
    expect(changeUseCaseKind(doc, 'a1', INCLUDE)).toBeNull();
    expect(changeUseCaseKind(doc, 'g1', ASSOCIATION)).toBeNull();
  });

  it('associationsnavne sættes fra formularens JSON, faste tekster kan ikke ændres', () => {
    const doc = sample();
    const next = apply(doc, setAssociationLabel(doc, 'a1', JSON.stringify({ label: 'starter' })));
    expect(next.edges[0]?.data).toEqual({ label: 'starter' });
    expect(setAssociationLabel(doc, 'i1', 'nope')).toBeNull();
  });
});

describe('systemgrænser', () => {
  it('omslutter sine use cases med plads til titlen', () => {
    const layout = layoutUseCaseDiagram(sample());
    const sys = layout.nodes.get('sys') as NodeLayout;
    for (const id of ['bestil', 'betal']) {
      const uc = layout.nodes.get(id) as NodeLayout;
      expect(uc.x).toBeGreaterThan(sys.x);
      expect(uc.y).toBeGreaterThan(sys.y + 30);
      expect(uc.x + uc.width).toBeLessThan(sys.x + sys.width);
      expect(uc.y + uc.height).toBeLessThan(sys.y + sys.height);
    }
    expect(sys).toMatchObject({ zIndex: -1, passThrough: true, connectable: false });
    expect(useCaseNodeData(sys)).toEqual({ kind: 'system', title: 'Webshop', members: 2 });
  });

  it('flytter medlemmerne med, når rammen flyttes', () => {
    const doc = sample();
    const before = layoutUseCaseDiagram(doc).nodes.get('sys') as NodeLayout;
    const moved = apply(doc, moveElement(doc, 'sys', { x: before.x + 100, y: before.y + 48 }));
    const after = layoutUseCaseDiagram(moved);
    const dx = snap(before.x + 100) - before.x;
    expect(after.nodes.get('sys')).toMatchObject({ x: before.x + dx, y: before.y + 48 });
    expect(moved.nodes.find((n) => n.id === 'bestil')?.data).toMatchObject({ x: 40 + dx, y: 128 });
  });

  it('en use case bliver medlem når den slippes i rammen og forlader den udenfor', () => {
    let doc = sample();
    const sys = layoutUseCaseDiagram(doc).nodes.get('sys') as NodeLayout;
    doc = apply(doc, moveElement(doc, 'login', { x: sys.x + 40, y: sys.y + 140 }));
    expect(systemOf(doc.nodes.find((n) => n.id === 'login') as never)).toBe('sys');
    doc = apply(doc, moveElement(doc, 'betal', { x: 900, y: 600 }));
    expect(systemOf(doc.nodes.find((n) => n.id === 'betal') as never)).toBeNull();
    expect(validateUseCaseDiagram(doc)).toEqual([]);
  });

  it('rammen krymper når medlemmer forlader den og bliver stående når den er tom', () => {
    let doc = sample();
    doc = apply(doc, moveElement(doc, 'bestil', { x: 900, y: 0 }));
    const lastFrame = layoutUseCaseDiagram(doc).nodes.get('sys') as NodeLayout;
    expect(useCaseNodeData(lastFrame)).toMatchObject({ members: 1 });
    expect(lastFrame.x % 8).toBe(0);
    expect(lastFrame.y % 8).toBe(0);
    doc = apply(doc, moveElement(doc, 'betal', { x: 900, y: 300 }));
    const empty = layoutUseCaseDiagram(doc).nodes.get('sys') as NodeLayout;
    expect([empty.x, empty.y]).toEqual([lastFrame.x, lastFrame.y]);
    expect(useCaseNodeData(empty)).toMatchObject({ members: 0 });
  });

  it('sletning af en ramme frigør dens use cases og kan fortrydes', () => {
    const doc = sample();
    const { doc: next, inverse } = (deleteUseCaseElement(doc, 'sys') as Command).apply(doc);
    expect(next.nodes.some((n) => n.id === 'sys')).toBe(false);
    expect(next.nodes.every((n) => systemOf(n) === null)).toBe(true);
    expect(validateUseCaseDiagram(next)).toEqual([]);
    expect(inverse.apply(next).doc).toEqual(doc);
  });
});

describe('diagramtypen', () => {
  it('nyt dokument har system, use case, aktør og association og er gyldigt', () => {
    const doc = type.createEmptyDocument();
    expect(doc.nodes.map((n) => n.type).sort()).toEqual(
      [ACTOR_NODE, SYSTEM_NODE, USECASE_NODE].sort(),
    );
    expect(doc.edges).toHaveLength(1);
    expect(type.validate(doc)).toEqual([]);
    expect(type.defaultSelection(doc)).not.toBe(doc.nodes.find((n) => n.type === SYSTEM_NODE)?.id);
  });

  it('kan gemmes og indlæses gennem registret', () => {
    const doc = sample();
    expect(type.validate(doc)).toEqual([]);
    expect(parseDocument(serializeDocument(doc), { registry: createRegistry([type]) })).toEqual({
      ok: true,
      document: doc,
    });
  });

  it('dobbeltklik i rammen laver et medlem; udenfor en fri use case', () => {
    const doc = sample();
    const sys = layoutUseCaseDiagram(doc).nodes.get('sys') as NodeLayout;
    const inside = applyEffect(
      ctx(doc),
      type.createAt?.(ctx(doc), { x: sys.x + 100, y: sys.y + sys.height - 40 }) ?? null,
    );
    expect(systemOf(inside.doc.nodes.at(-1) as never)).toBe('sys');
    const outside = applyEffect(ctx(doc), type.createAt?.(ctx(doc), { x: 2000, y: 2000 }) ?? null);
    expect(systemOf(outside.doc.nodes.at(-1) as never)).toBeNull();
  });

  it('piletaster på en ramme flytter hele systemet; Delete på rammen sletter kun rammen', () => {
    const doc = sample();
    const press = (key: string, sel: string) =>
      applyEffect(
        ctx(doc, sel),
        handleKey(type, ctx(doc, sel), { key, shift: false, mod: false, alt: false }),
      );
    const moved = press('ArrowDown', 'sys');
    expect(moved.doc.nodes.find((n) => n.id === 'betal')?.data).toMatchObject({ y: 208 });
    const deleted = press('Delete', 'sys');
    expect(deleted.doc.nodes).toHaveLength(5);
  });

  it('Arrangér lægger aktører til venstre og use cases i deres system uden overlap', () => {
    const doc = sample();
    const arranged = apply(
      doc,
      type.actions?.find((a) => a.id === 'arrange')?.run(ctx(doc))?.command,
    );
    const layout = layoutUseCaseDiagram(arranged);
    const sys = layout.nodes.get('sys') as NodeLayout;
    const kunde = layout.nodes.get('kunde') as NodeLayout;
    expect(kunde.x + kunde.width).toBeLessThan(sys.x);
    const solid = [...layout.nodes.values()].filter((n) => n.id !== 'sys');
    for (let i = 0; i < solid.length; i++)
      for (let j = i + 1; j < solid.length; j++)
        expect(rectsOverlap(solid[i] as never, solid[j] as never)).toBe(false);
    expect(arrangeUseCases(arranged).size).toBe(arranged.nodes.length);
  });

  it('kanter klippes til ellipsen og «include» vises som fast tekst', () => {
    const layout = layoutUseCaseDiagram(sample());
    const include = relationData(layout.edges.get('i1') as never);
    expect(include.label).toBe('«include»');
    expect(include.line).toBe('dashed');
    expect(type.canEditText?.(sample(), 'i1')).toBe(false);
    expect(type.canEditText?.(sample(), 'a1')).toBe(true);
  });
});

describe('PlantUML', () => {
  it('eksporterer aktører, systemer, use cases og relationer', () => {
    expect(toPlantUmlUseCase(sample())).toBe(
      [
        '@startuml',
        'left to right direction',
        'title Untitled use case diagram',
        'actor "Kunde" as A1',
        'actor "VIP" as A2',
        'rectangle "Webshop" {',
        '  usecase "Bestil vare" as UC1',
        '  usecase "Betal" as UC2',
        '}',
        'usecase "Log ind" as UC3',
        'A1 -- UC1',
        'UC1 ..> UC2 : <<include>>',
        'A2 --|> A1',
        '@enduml',
        '',
      ].join('\n'),
    );
  });

  it('importerer også korte former og omvendte pile', () => {
    const doc = fromPlantUmlUseCase(
      [
        '@startuml',
        ':Gæst: --> (Se varer)',
        'package Butik {',
        '  usecase (Køb)',
        '}',
        '(Køb) .> (Se varer) : <<include>>',
        '(Rabat) ..> (Køb) : <<extend>>',
        'Admin <|-- :Gæst:',
        'actor Admin',
        '@enduml',
      ].join('\n'),
    );
    expect(validateUseCaseDiagram(doc)).toEqual([]);
    const id = (name: string) => doc.nodes.find((n) => n.text === name)?.id;
    expect(doc.nodes.find((n) => n.text === 'Køb')?.data.system).toBe(
      doc.nodes.find((n) => n.type === SYSTEM_NODE)?.id,
    );
    expect(doc.edges.map((e) => [e.type, e.source, e.target])).toEqual([
      [ASSOCIATION, id('Gæst'), id('Se varer')],
      [INCLUDE, id('Køb'), id('Se varer')],
      [EXTEND, id('Rabat'), id('Køb')],
      [GENERALIZATION, id('Gæst'), id('Admin')],
    ]);
  });

  it('frem og tilbage bevarer elementer, systemer og relationer', () => {
    const original = sample();
    const restored = fromPlantUmlUseCase(toPlantUmlUseCase(original));
    expect(toPlantUmlUseCase(restored)).toBe(toPlantUmlUseCase(original));
    expect(validateUseCaseDiagram(restored)).toEqual([]);
  });
});

describe('validering og SVG', () => {
  it('finder ugyldige systemreferencer og relationer', () => {
    const doc = sample();
    const bad: DiagramDocument = {
      ...doc,
      nodes: doc.nodes.map((n) =>
        n.id === 'kunde'
          ? { ...n, data: { ...n.data, system: 'sys' } }
          : n.id === 'login'
            ? { ...n, data: { ...n.data, system: 'ghost' } }
            : n,
      ),
      edges: [
        ...doc.edges,
        { id: 'x', type: INCLUDE, source: 'kunde', target: 'bestil', data: {} },
      ],
    };
    const messages = validateUseCaseDiagram(bad)
      .map((i) => i.message)
      .join('\n');
    expect(messages).toMatch(/Only use cases/);
    expect(messages).toMatch(/Does not point to a system boundary/);
    expect(messages).toMatch(/cannot connect/);
  });

  it('tegner system bagerst, ellipser, aktører og relationer', () => {
    const svg = renderUseCaseSvg(sample(), layoutUseCaseDiagram(sample()), { theme: 'light' });
    expect(svg.indexOf('Webshop')).toBeLessThan(svg.indexOf('Bestil vare'));
    expect(svg.match(/<ellipse/g)).toHaveLength(3);
    expect(svg).toContain('«include»');
    expect(svg.match(/data-node=/g)).toHaveLength(6);
  });
});
