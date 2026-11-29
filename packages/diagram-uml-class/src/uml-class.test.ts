// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { UML_THEME } from '@schemawerk/uml-common';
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
import { rectsOverlap } from '@schemawerk/uml-common';
import { classSpecOf, formatClassText, parseClassText } from './class-text';
import {
  addClass,
  addNote,
  changeRelationKind,
  connectElements,
  nextClassName,
  setClassText,
  setRelationText,
} from './commands';
import { CLASS_NODE, NOTE_LINK, NOTE_NODE } from './constants';
import { layoutClassDiagram, relationData, umlNodeData } from './layout';
import { fromMermaidClass, toMermaidClass } from './mermaid';
import { fromPlantUml, toPlantUml } from './plantuml';
import { renderClassDiagramSvg } from './svg';
import { createUmlClassType } from './type';
import { validateClassDiagram } from './validate';

const type = createUmlClassType({});

const apply = (doc: DiagramDocument, command: Command | null | undefined) => {
  if (!command) throw new Error('forventede en kommando');
  return command.apply(doc).doc;
};

function ctx(doc: DiagramDocument, selection: string | null = null): EditorContext {
  return { doc, layout: layoutClassDiagram(doc), selection };
}

/** Kunde —(1..*)— Ordre, VIPKunde ▷ Kunde og en note ved Ordre. */
function sample(): DiagramDocument {
  let doc = type.createEmptyDocument({ id: 'doc', now: '2026-01-01T00:00:00Z' });
  doc = { ...doc, nodes: [] };
  const kunde = addClass(doc, {
    id: 'kunde',
    at: { x: 0, y: 0 },
    exact: true,
    spec: { name: 'Kunde', attributes: ['+ navn: String'], operations: ['+ bestil(): Ordre'] },
  });
  doc = apply(doc, kunde.command);
  doc = apply(
    doc,
    addClass(doc, { id: 'ordre', at: { x: 400, y: 0 }, exact: true, spec: { name: 'Ordre' } })
      .command,
  );
  doc = apply(
    doc,
    addClass(doc, { id: 'vip', at: { x: 0, y: 300 }, exact: true, spec: { name: 'VIPKunde' } })
      .command,
  );
  doc = apply(
    doc,
    addNote(doc, {
      id: 'note',
      at: { x: 400, y: 300 },
      exact: true,
      text: 'Ordrer arkiveres\nefter 5 år',
    }).command,
  );
  doc = apply(doc, connectElements(doc, 'kunde', 'ordre', 'uml.association', 'r1')?.command);
  doc = apply(
    doc,
    setRelationText(doc, 'r1', { label: 'afgiver', sourceLabel: '1', targetLabel: '0..*' }),
  );
  doc = apply(doc, connectElements(doc, 'vip', 'kunde', 'uml.generalization', 'r2')?.command);
  doc = apply(doc, connectElements(doc, 'note', 'ordre', 'uml.association', 'r3')?.command);
  return doc;
}

describe('klassens tekstformat', () => {
  it('formaterer og læser tilbage uden tab', () => {
    const spec = {
      name: 'Betaling',
      stereotype: 'interface',
      attributes: ['+ beløb: Decimal'],
      operations: ['+ gennemfør(): Bool', '- log()'],
    };
    expect(formatClassText(spec)).toBe(
      '«interface»\nBetaling\n--\n+ beløb: Decimal\n--\n+ gennemfør(): Bool\n- log()',
    );
    expect(parseClassText(formatClassText(spec))).toEqual(spec);
  });

  it('sorterer medlemmer automatisk uden separatorer og forstår <<…>> og enum', () => {
    expect(parseClassText('<<enum>> \nFarve\nRØD\nGRØN')).toEqual({
      name: 'Farve',
      stereotype: 'enumeration',
      attributes: ['RØD', 'GRØN'],
      operations: [],
    });
    expect(parseClassText('Kunde\n+ navn: String\n+ betal(beløb: Int)\n\n')).toEqual({
      name: 'Kunde',
      stereotype: null,
      attributes: ['+ navn: String'],
      operations: ['+ betal(beløb: Int)'],
    });
  });

  it('setClassText bevarer navnet hvis det slettes, og laver intet trin uden ændring', () => {
    const doc = sample();
    expect(setClassText(doc, 'kunde', '\n--\n+ navn: String\n--\n+ bestil(): Ordre')).toBeNull();
    const next = apply(doc, setClassText(doc, 'kunde', '«abstract»\nPerson\n--\n--'));
    expect(classSpecOf(next.nodes.find((n) => n.id === 'kunde') as never)).toEqual({
      name: 'Person',
      stereotype: 'abstract',
      attributes: [],
      operations: [],
    });
  });
});

describe('kommandoer', () => {
  it('giver nye klasser unikke navne og en ledig plads', () => {
    let doc = sample();
    expect(nextClassName(doc)).toBe('Klasse');
    doc = apply(doc, addClass(doc, { id: 'k1', at: { x: 0, y: 0 } }).command);
    expect(nextClassName(doc)).toBe('Klasse 2');
    const layout = layoutClassDiagram(doc);
    const k1 = layout.nodes.get('k1') as NodeLayout;
    for (const other of layout.nodes.values()) {
      if (other.id !== 'k1') expect(rectsOverlap(k1, other)).toBe(false);
    }
  });

  it('forbindelser med en note bliver note-forbindelser; note til note afvises', () => {
    const doc = sample();
    expect(doc.edges.find((e) => e.id === 'r3')?.type).toBe(NOTE_LINK);
    let withNote = apply(doc, addNote(doc, { id: 'n2', at: { x: 900, y: 900 } }).command);
    expect(connectElements(withNote, 'note', 'n2', 'uml.association')).toBeNull();
    withNote = apply(
      withNote,
      connectElements(withNote, 'kunde', 'n2', 'uml.composition')?.command,
    );
    expect(withNote.edges.at(-1)?.type).toBe(NOTE_LINK);
  });

  it('skifter relationstype, men aldrig til/fra note-forbindelse', () => {
    const doc = sample();
    const next = apply(doc, changeRelationKind(doc, 'r1', 'uml.composition'));
    expect(next.edges.find((e) => e.id === 'r1')?.type).toBe('uml.composition');
    expect(changeRelationKind(doc, 'r3', 'uml.association')).toBeNull();
    expect(changeRelationKind(doc, 'r1', NOTE_LINK)).toBeNull();
    expect(changeRelationKind(doc, 'r1', 'uml.ukendt')).toBeNull();
  });

  it('relationstekster sættes og fjernes', () => {
    const doc = sample();
    const next = apply(
      doc,
      setRelationText(doc, 'r1', { label: '', sourceLabel: '1', targetLabel: '*' }),
    );
    expect(next.edges.find((e) => e.id === 'r1')?.data).toEqual({
      sourceLabel: '1',
      targetLabel: '*',
    });
    expect(setRelationText(next, 'r1', { sourceLabel: '1', targetLabel: '*' })).toBeNull();
  });
});

describe('layout', () => {
  it('bruger dokumentets positioner og måler klasser efter indhold', () => {
    const layout = layoutClassDiagram(sample());
    const kunde = layout.nodes.get('kunde') as NodeLayout;
    const ordre = layout.nodes.get('ordre') as NodeLayout;
    expect([kunde.x, kunde.y]).toEqual([0, 0]);
    const data = umlNodeData(kunde);
    expect(data.kind).toBe('class');
    if (data.kind === 'class')
      expect(kunde.height).toBe(data.headerHeight + data.attributesHeight + data.operationsHeight);
    expect(kunde.height).toBeGreaterThan(ordre.height);
    expect(umlNodeData(layout.nodes.get('note') as NodeLayout)).toEqual({
      kind: 'note',
      lines: ['Ordrer arkiveres', 'efter 5 år'],
    });
  });

  it('lader relationer starte og slutte på klassernes kanter med tekster', () => {
    const layout = layoutClassDiagram(sample());
    const r1 = relationData(layout.edges.get('r1') as never);
    const kunde = layout.nodes.get('kunde') as NodeLayout;
    const ordre = layout.nodes.get('ordre') as NodeLayout;
    expect(r1.sourcePoint.x).toBeCloseTo(kunde.x + kunde.width);
    expect(r1.targetPoint.x).toBeCloseTo(ordre.x);
    expect([r1.label, r1.sourceLabel, r1.targetLabel]).toEqual(['afgiver', '1', '0..*']);
    const r2 = relationData(layout.edges.get('r2') as never);
    expect(r2.targetShape.fill).toBe('background');
    expect(r2.label).toBe('');
  });
});

describe('diagramtypen', () => {
  it('nyt dokument har én klasse og er gyldigt', () => {
    const doc = type.createEmptyDocument();
    expect(doc.nodes).toHaveLength(1);
    expect(doc.nodes[0]?.type).toBe(CLASS_NODE);
    expect(type.validate(doc)).toEqual([]);
  });

  it('kan gemmes og indlæses gennem registret', () => {
    const doc = sample();
    expect(type.validate(doc)).toEqual([]);
    const registry = createRegistry([type]);
    expect(parseDocument(serializeDocument(doc), { registry })).toEqual({
      ok: true,
      document: doc,
    });
  });

  it('piletaster skubber den valgte klasse, Delete sletter den med relationer', () => {
    const doc = sample();
    const press = (d: DiagramDocument, sel: string, key: string, shift = false) =>
      applyEffect(
        ctx(d, sel),
        handleKey(type, ctx(d, sel), { key, shift, mod: false, alt: false }),
      );
    const right = press(doc, 'kunde', 'ArrowRight');
    expect(right.doc.nodes.find((n) => n.id === 'kunde')?.data).toMatchObject({ x: 8, y: 0 });
    const down = press(doc, 'kunde', 'ArrowDown', true);
    expect(down.doc.nodes.find((n) => n.id === 'kunde')?.data).toMatchObject({ x: 0, y: 40 });
    const deleted = press(doc, 'kunde', 'Delete');
    expect(deleted.doc.nodes.map((n) => n.id)).toEqual(['ordre', 'vip', 'note']);
    expect(deleted.doc.edges.map((e) => e.id)).toEqual(['r3']);
    const edgeDeleted = press(doc, 'r1', 'Backspace');
    expect(edgeDeleted.doc.edges.map((e) => e.id)).toEqual(['r2', 'r3']);
  });

  it('Tab går til næste element, Enter redigerer og Insert laver en ny klasse', () => {
    const doc = sample();
    const c = ctx(doc, 'kunde');
    expect(handleKey(type, c, { key: 'Tab', shift: false, mod: false, alt: false })?.select).toBe(
      'ordre',
    );
    expect(handleKey(type, c, { key: 'Tab', shift: true, mod: false, alt: false })?.select).toBe(
      'note',
    );
    expect(
      handleKey(type, c, { key: 'Enter', shift: false, mod: false, alt: false })?.edit,
    ).toEqual({ nodeId: 'kunde' });
    const inserted = handleKey(type, c, { key: 'Insert', shift: false, mod: false, alt: false });
    expect(inserted?.edit?.fresh).toBe(true);
    expect(applyEffect(c, inserted).doc.nodes).toHaveLength(5);
  });

  it('kun relationer med tekster kan redigeres; editText forstår JSON fra formularen', () => {
    const doc = sample();
    expect(type.canEditText?.(doc, 'r1')).toBe(true);
    expect(type.canEditText?.(doc, 'r2')).toBe(false);
    const command = type.editText(
      ctx(doc),
      'r1',
      JSON.stringify({ label: 'køber', sourceLabel: '1', targetLabel: '*' }),
    );
    expect(apply(doc, command).edges.find((e) => e.id === 'r1')?.data).toEqual({
      label: 'køber',
      sourceLabel: '1',
      targetLabel: '*',
    });
    const note = apply(doc, type.editText(ctx(doc), 'note', '  Ny tekst  \n  linje 2 '));
    expect(note.nodes.find((n) => n.id === 'note')?.text).toBe('Ny tekst\n  linje 2');
  });

  it('connect, moveNode, createAt og relationsvalg virker via interfacet', () => {
    const doc = sample();
    const c = ctx(doc);
    const connected = applyEffect(c, type.connect?.(c, 'ordre', 'vip', 'uml.dependency') ?? null);
    expect(connected.doc.edges.at(-1)).toMatchObject({
      type: 'uml.dependency',
      source: 'ordre',
      target: 'vip',
    });
    expect(connected.selection).toBe(connected.doc.edges.at(-1)?.id);
    const moved = applyEffect(c, type.moveNode?.(c, 'vip', { x: 101, y: 203 }) ?? null);
    expect(moved.doc.nodes.find((n) => n.id === 'vip')?.data).toMatchObject({ x: 104, y: 200 });
    const created = applyEffect(c, type.createAt?.(c, { x: 1000, y: 1000 }) ?? null);
    expect(created.doc.nodes).toHaveLength(5);
    const onEdge = ctx(doc, 'r1');
    expect(type.selectedConnectionKind?.(onEdge)).toBe('uml.association');
    const changed = applyEffect(
      onEdge,
      type.setConnectionKind?.(onEdge, 'uml.aggregation') ?? null,
    );
    expect(changed.doc.edges.find((e) => e.id === 'r1')?.type).toBe('uml.aggregation');
    expect(type.selectedConnectionKind?.(ctx(doc, 'r3'))).toBeNull();
  });

  it('Arrangér placerer overklasser øverst uden overlap og kan fortrydes', () => {
    const doc = sample();
    const c = ctx(doc);
    const arranged = applyEffect(
      c,
      type.actions?.find((a) => a.id === 'arrange')?.run(c) ?? null,
    ).doc;
    const layout = layoutClassDiagram(arranged);
    const y = (id: string) => (layout.nodes.get(id) as NodeLayout).y;
    expect(y('kunde')).toBeLessThan(y('vip'));
    const rects = [...layout.nodes.values()];
    for (let i = 0; i < rects.length; i++)
      for (let j = i + 1; j < rects.length; j++)
        expect(rectsOverlap(rects[i] as never, rects[j] as never)).toBe(false);
  });
});

describe('validering', () => {
  it('finder forkerte typer, positioner, data og note-regler', () => {
    const doc = sample();
    const bad: DiagramDocument = {
      ...doc,
      nodes: doc.nodes.map((n) =>
        n.id === 'kunde'
          ? { ...n, data: { x: 'nul', y: 0, attributes: [1] } }
          : n.id === 'ordre'
            ? { ...n, type: 'uml.x' }
            : n,
      ),
      edges: [
        ...doc.edges,
        { id: 'x1', type: 'uml.association', source: 'note', target: 'kunde', data: {} },
        { id: 'x2', type: NOTE_LINK, source: 'kunde', target: 'vip', data: { label: 3 } },
        { id: 'x3', type: 'uml.ukendt', source: 'kunde', target: 'vip', data: {} },
      ],
    };
    const messages = validateClassDiagram(bad)
      .map((i) => `${i.path}: ${i.message}`)
      .join('\n');
    expect(messages).toMatch(/nodes\[0\]\.data: Mangler gyldig position/);
    expect(messages).toMatch(/nodes\[0\]\.data\.attributes/);
    expect(messages).toMatch(/nodes\[1\]\.type/);
    expect(messages).toMatch(/kan ikke forbinde noter/);
    expect(messages).toMatch(/mellem en note og en klasse/);
    expect(messages).toMatch(/edges\[4\]\.data\.label/);
    expect(messages).toMatch(/Ukendt relation/);
  });
});

describe('PlantUML', () => {
  it('eksporterer klasser, stereotyper, noter og relationer', () => {
    const doc = sample();
    const withInterface = apply(
      doc,
      setClassText(doc, 'ordre', '«interface»\nOrdre\n--\n--\n+ total(): Decimal'),
    );
    expect(toPlantUml(withInterface)).toBe(
      [
        '@startuml',
        'title Unavngivet klassediagram',
        'class Kunde {',
        '  + navn: String',
        '  --',
        '  + bestil(): Ordre',
        '}',
        'interface Ordre {',
        '  --',
        '  + total(): Decimal',
        '}',
        'class VIPKunde {',
        '}',
        'note as N1',
        'Ordrer arkiveres',
        'efter 5 år',
        'end note',
        'Kunde "1" -- "0..*" Ordre : afgiver',
        'VIPKunde --|> Kunde',
        'N1 .. Ordre',
        '@enduml',
        '',
      ].join('\n'),
    );
  });

  it('bruger aliaser for navne med mellemrum og dubletter', () => {
    let doc = sample();
    doc = apply(doc, setClassText(doc, 'ordre', 'Ordre linje'));
    doc = apply(doc, setClassText(doc, 'vip', 'Kunde'));
    const text = toPlantUml(doc);
    expect(text).toContain('class "Kunde" as C1 {');
    expect(text).toContain('class "Ordre linje" as C2 {');
    expect(text).toContain('C1 "1" -- "0..*" C2 : afgiver');
  });

  it('importerer standard-PlantUML inkl. omvendte pile og implicitte klasser', () => {
    const doc = fromPlantUml(
      [
        '@startuml',
        "' kommentar",
        'abstract class Dyr <<entity>>',
        'class Hund {',
        '  - navn: String',
        '  + gø()',
        '}',
        'enum Race {',
        '  LABRADOR',
        '}',
        'Dyr <|-- Hund',
        'Hund "1" *-- "4" Ben',
        'Ejer --> Hund : lufter',
        'note "Husk\\nvaccine" as N',
        'N .. Hund',
        '@enduml',
      ].join('\n'),
    );
    expect(validateClassDiagram(doc)).toEqual([]);
    const byName = (name: string) => doc.nodes.find((n) => n.text === name);
    expect(classSpecOf(byName('Dyr') as never).stereotype).toBe('abstract');
    expect(classSpecOf(byName('Hund') as never)).toMatchObject({
      attributes: ['- navn: String'],
      operations: ['+ gø()'],
    });
    expect(classSpecOf(byName('Race') as never).stereotype).toBe('enumeration');
    expect(byName('Ben')).toBeDefined();
    const id = (name: string) => byName(name)?.id;
    expect(doc.edges.map((e) => [e.type, e.source, e.target])).toEqual([
      ['uml.generalization', id('Hund'), id('Dyr')],
      ['uml.composition', id('Hund'), id('Ben')],
      ['uml.directed-association', id('Ejer'), id('Hund')],
      [NOTE_LINK, doc.nodes.find((n) => n.type === NOTE_NODE)?.id, id('Hund')],
    ]);
    expect(doc.edges[1]?.data).toEqual({ sourceLabel: '1', targetLabel: '4' });
    const layout = layoutClassDiagram(doc);
    expect((layout.nodes.get(id('Dyr') ?? '') as NodeLayout).y).toBeLessThan(
      (layout.nodes.get(id('Hund') ?? '') as NodeLayout).y,
    );
  });

  it('frem og tilbage bevarer klasser, medlemmer, noter og relationer', () => {
    const original = sample();
    const restored = fromPlantUml(toPlantUml(original));
    const strip = (d: DiagramDocument) => {
      const name = new Map(d.nodes.map((n) => [n.id, n.text]));
      return {
        title: d.metadata.title,
        nodes: d.nodes.map((n) => ({
          type: n.type,
          text: n.text,
          ...(n.type === CLASS_NODE ? classSpecOf(n) : {}),
        })),
        edges: d.edges.map((e) => ({
          type: e.type,
          source: name.get(e.source),
          target: name.get(e.target),
          data: e.data,
        })),
      };
    };
    expect(strip(restored)).toEqual(strip(original));
    expect(toPlantUml(restored)).toBe(toPlantUml(original));
  });
});

describe('Mermaid', () => {
  it('eksporterer klasser, annotationer, relationer og noter', () => {
    const doc = sample();
    const withInterface = apply(
      doc,
      setClassText(doc, 'ordre', '«interface»\nOrdre\n--\n--\n+ total(): Decimal'),
    );
    expect(toMermaidClass(withInterface)).toBe(
      [
        '---',
        'title: Unavngivet klassediagram',
        '---',
        'classDiagram',
        '  class Kunde {',
        '    + navn: String',
        '    + bestil(): Ordre',
        '  }',
        '  class Ordre {',
        '    <<interface>>',
        '    + total(): Decimal',
        '  }',
        '  class VIPKunde',
        '  Kunde "1" -- "0..*" Ordre : afgiver',
        '  VIPKunde --|> Kunde',
        '  note for Ordre "Ordrer arkiveres\\nefter 5 år"',
        '',
      ].join('\n'),
    );
  });

  it("bruger etiketter for navne der ikke er gyldige Mermaid-id'er", () => {
    let doc = sample();
    doc = apply(doc, setClassText(doc, 'ordre', 'Ordrelinje på lager'));
    doc = apply(doc, setClassText(doc, 'vip', 'Kunde'));
    const text = toMermaidClass(doc);
    expect(text).toContain('  class C1["Kunde"]');
    expect(text).toContain('  C1 : + navn: String');
    expect(text).toContain('  class C2["Ordrelinje på lager"]');
    expect(text).toContain('  C1 "1" -- "0..*" C2 : afgiver');
    const back = fromMermaidClass(text);
    expect(back.nodes.filter((n) => n.type === 'uml.class').map((n) => n.text)).toEqual([
      'Kunde',
      'Ordrelinje på lager',
      'Kunde',
    ]);
  });

  it('importerer almindelig Mermaid: krop, medlemslinjer, annotationer, generics og omvendte pile', () => {
    const doc = fromMermaidClass(
      [
        '---',
        'title: Dyr',
        '---',
        'classDiagram',
        '  direction LR',
        '  %% en kommentar',
        '  class Dyr~T~ {',
        '    <<abstract>>',
        '    +int alder',
        '    +spis(mad) bool',
        '  }',
        '  Dyr <|-- And',
        '  And : +svøm()',
        '  <<Interface>> Svømmer',
        '  And ..|> Svømmer',
        '  Zoo "1" o-- "*" Dyr : har',
        '  note for And "kan flyve\\nkan svømme"',
        '  note "fri note"',
      ].join('\n'),
    );
    expect(doc.metadata.title).toBe('Dyr');
    expect(type.validate(doc)).toEqual([]);
    const byName = (name: string) => doc.nodes.find((n) => n.text === name);
    expect(byName('Dyr')?.data).toMatchObject({
      stereotype: 'abstract',
      attributes: ['+int alder'],
      operations: ['+spis(mad) bool'],
    });
    expect(byName('And')?.data.operations).toEqual(['+svøm()']);
    expect(byName('Svømmer')?.data.stereotype).toBe('interface');
    const rel = (s: string, t: string) =>
      doc.edges.find((e) => e.source === byName(s)?.id && e.target === byName(t)?.id);
    expect(rel('And', 'Dyr')?.type).toBe('uml.generalization');
    expect(rel('And', 'Svømmer')?.type).toBe('uml.realization');
    expect(rel('Zoo', 'Dyr')).toMatchObject({
      type: 'uml.aggregation',
      data: { label: 'har', sourceLabel: '1', targetLabel: '*' },
    });
    const notes = doc.nodes.filter((n) => n.type === 'uml.note');
    expect(notes.map((n) => n.text)).toEqual(['kan flyve\nkan svømme', 'fri note']);
    expect(doc.edges.find((e) => e.source === notes[0]?.id)).toMatchObject({
      type: 'uml.note-link',
      target: byName('And')?.id,
    });
  });

  it('frem og tilbage bevarer diagrammet', () => {
    const restored = fromMermaidClass(toMermaidClass(sample()));
    expect(toMermaidClass(restored)).toBe(toMermaidClass(sample()));
    expect(type.textExports?.map((e) => e.label)).toEqual(['PlantUML', 'Mermaid']);
  });
});

describe('SVG', () => {
  it('tegner klasser, noter og relationer med escaped tekst', () => {
    let doc = sample();
    doc = apply(doc, setClassText(doc, 'ordre', 'Ordre<T> & Co'));
    const svg = renderClassDiagramSvg(doc, layoutClassDiagram(doc), { theme: 'dark' });
    expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')).toBe(true);
    expect(svg).toContain('Ordre&lt;T&gt; &amp; Co');
    expect(svg).toContain('+ bestil(): Ordre');
    expect(svg).toContain('afgiver');
    expect(svg).toContain('stroke-dasharray="6 4"');
    expect(svg.match(/data-node=/g)).toHaveLength(4);
    expect(svg).toContain(UML_THEME.dark.background);
  });
});
