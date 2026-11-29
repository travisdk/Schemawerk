// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { UML_THEME } from '@diagrammix/uml-common';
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
} from '@diagrammix/core';
import {
  addStateNode,
  canTransition,
  connectStates,
  formatStateText,
  parseStateText,
  setStateText,
  setTransitionLabel,
} from './commands';
import { CHOICE_NODE, FINAL_NODE, INITIAL_NODE, STATE_NODE, TRANSITION } from './constants';
import { layoutStateDiagram, relationData, stateNodeData } from './layout';
import { fromMermaidState, toMermaidState } from './mermaid';
import { fromPlantUmlState, toPlantUmlState } from './plantuml';
import { renderStateSvg } from './svg';
import { createUmlStateType } from './type';
import { validateStateDiagram } from './validate';

const type = createUmlStateType({});

const apply = (doc: DiagramDocument, command: Command | null | undefined) => {
  if (!command) throw new Error('forventede en kommando');
  return command.apply(doc).doc;
};

const ctx = (doc: DiagramDocument, selection: string | null = null): EditorContext => ({
  doc,
  layout: layoutStateDiagram(doc),
  selection,
});

/** [*] → Klar ⇄ Kører (start/stop), Kører ↺ (tik), Kører → valg → [*]. */
function sample(): DiagramDocument {
  let doc: DiagramDocument = {
    ...type.createEmptyDocument({ id: 'doc', now: '2026-01-01T00:00:00Z' }),
    nodes: [],
    edges: [],
  };
  doc = apply(
    doc,
    addStateNode(doc, INITIAL_NODE, { id: 'start', at: { x: 40, y: 0 }, exact: true }).command,
  );
  doc = apply(
    doc,
    addStateNode(doc, STATE_NODE, {
      id: 'klar',
      at: { x: 0, y: 96 },
      exact: true,
      spec: { name: 'Klar' },
    }).command,
  );
  doc = apply(
    doc,
    addStateNode(doc, STATE_NODE, {
      id: 'koerer',
      at: { x: 0, y: 248 },
      exact: true,
      spec: { name: 'Kører', activities: ['entry / tænd motor', 'do / kør'] },
    }).command,
  );
  doc = apply(
    doc,
    addStateNode(doc, CHOICE_NODE, { id: 'valg', at: { x: 300, y: 260 }, exact: true }).command,
  );
  doc = apply(
    doc,
    addStateNode(doc, FINAL_NODE, { id: 'slut', at: { x: 300, y: 400 }, exact: true }).command,
  );
  doc = apply(doc, connectStates(doc, 'start', 'klar', 't0')?.command);
  doc = apply(doc, connectStates(doc, 'klar', 'koerer', 't1', 'start')?.command);
  doc = apply(doc, connectStates(doc, 'koerer', 'klar', 't2', 'stop [ingen fejl]')?.command);
  doc = apply(doc, connectStates(doc, 'koerer', 'koerer', 't3', 'tik / tæl')?.command);
  doc = apply(doc, connectStates(doc, 'koerer', 'valg', 't4', 'færdig')?.command);
  doc = apply(doc, connectStates(doc, 'valg', 'slut', 't5')?.command);
  return doc;
}

describe('tilstandstekst', () => {
  it('formaterer og læser navn og aktiviteter', () => {
    const spec = { name: 'Kører', activities: ['entry / tænd', 'exit / sluk'] };
    expect(formatStateText(spec)).toBe('Kører\nentry / tænd\nexit / sluk');
    expect(parseStateText(' Kører \n--\n entry / tænd \n\nexit / sluk')).toEqual(spec);
  });

  it('setStateText ændrer kun det nødvendige og bevarer navnet hvis det tømmes', () => {
    const doc = sample();
    expect(setStateText(doc, 'klar', 'Klar')).toBeNull();
    const next = apply(doc, setStateText(doc, 'koerer', '\nexit / sluk'));
    const node = next.nodes.find((n) => n.id === 'koerer');
    expect(node?.text).toBe('exit / sluk');
    const cleared = apply(doc, setStateText(doc, 'koerer', 'Kører'));
    expect(cleared.nodes.find((n) => n.id === 'koerer')?.data.activities).toBeUndefined();
  });
});

describe('transitioner', () => {
  it('følger reglerne for start, slut og løkker', () => {
    const doc = sample();
    expect(canTransition(doc, 'klar', 'start')).toBe(false);
    expect(canTransition(doc, 'slut', 'klar')).toBe(false);
    expect(canTransition(doc, 'valg', 'valg')).toBe(false);
    expect(canTransition(doc, 'klar', 'klar')).toBe(true);
    expect(connectStates(doc, 'klar', 'koerer', 'dublet')).not.toBeNull();
  });

  it('tegner modsatrettede transitioner side om side og løkker over hjørnet', () => {
    const layout = layoutStateDiagram(sample());
    const t1 = relationData(layout.edges.get('t1') as never);
    const t2 = relationData(layout.edges.get('t2') as never);
    expect(Math.abs(t1.sourcePoint.x - t2.targetPoint.x)).toBeGreaterThan(10);
    const loop = relationData(layout.edges.get('t3') as never);
    expect(loop.linePath).toContain(' C ');
    expect(loop.label).toBe('tik / tæl');
    expect(loop.labelCaption).toBe('Hændelse [vagt] / handling');
  });

  it('kanter til start/slut/valg rammer cirklen og romben', () => {
    const layout = layoutStateDiagram(sample());
    const start = layout.nodes.get('start') as NodeLayout;
    const t0 = relationData(layout.edges.get('t0') as never);
    const r = Math.hypot(t0.sourcePoint.x - (start.x + 11), t0.sourcePoint.y - (start.y + 11));
    expect(r).toBeCloseTo(11, 0);
    expect(stateNodeData(layout.nodes.get('valg') as NodeLayout)).toEqual({ kind: 'choice' });
  });

  it('transitionstekst sættes fra formularens JSON', () => {
    const doc = sample();
    const next = apply(
      doc,
      setTransitionLabel(doc, 't0', JSON.stringify({ label: ' tænd  [strøm] ' })),
    );
    expect(next.edges.find((e) => e.id === 't0')?.data).toEqual({ label: 'tænd [strøm]' });
    expect(setTransitionLabel(next, 't0', 'tænd [strøm]')).toBeNull();
  });
});

describe('diagramtypen', () => {
  it('nyt dokument har start, en tilstand og en transition', () => {
    const doc = type.createEmptyDocument();
    expect(doc.nodes.map((n) => n.type)).toEqual([INITIAL_NODE, STATE_NODE]);
    expect(doc.edges).toHaveLength(1);
    expect(type.validate(doc)).toEqual([]);
    expect(type.defaultSelection(doc)).toBe(doc.nodes[1]?.id);
  });

  it('kan gemmes og indlæses gennem registret', () => {
    const doc = sample();
    expect(type.validate(doc)).toEqual([]);
    expect(parseDocument(serializeDocument(doc), { registry: createRegistry([type]) })).toEqual({
      ok: true,
      document: doc,
    });
  });

  it('Insert laver en ny tilstand under den valgte, forbundet med en transition, som ét undo-trin', () => {
    const doc = sample();
    const c = ctx(doc, 'klar');
    const effect = handleKey(type, c, { key: 'Insert', shift: false, mod: false, alt: false });
    expect(effect?.edit?.fresh).toBe(true);
    const next = applyEffect(c, effect);
    const created = next.doc.nodes.at(-1);
    expect(created?.type).toBe(STATE_NODE);
    expect(next.doc.edges.at(-1)).toMatchObject({
      source: 'klar',
      target: created?.id,
      type: TRANSITION,
    });
    const { inverse } = (effect?.command as Command).apply(doc);
    expect(inverse.apply(next.doc).doc).toEqual(doc);
  });

  it('pseudotilstande kan ikke redigeres, men tilstande og transitioner kan', () => {
    const doc = sample();
    expect(type.canEditText?.(doc, 'start')).toBe(false);
    expect(type.canEditText?.(doc, 'klar')).toBe(true);
    expect(type.canEditText?.(doc, 't1')).toBe(true);
  });

  it('Arrangér lægger forløbet ovenfra og ned', () => {
    const doc = sample();
    const arranged = apply(
      doc,
      type.actions?.find((a) => a.id === 'arrange')?.run(ctx(doc))?.command,
    );
    const layout = layoutStateDiagram(arranged);
    const y = (id: string) => (layout.nodes.get(id) as NodeLayout).y;
    expect(y('start')).toBeLessThan(y('klar'));
    expect(y('klar')).toBeLessThan(y('koerer'));
    expect(y('koerer')).toBeLessThan(y('slut'));
  });
});

describe('PlantUML', () => {
  it('eksporterer tilstande, aktiviteter, valg og [*]', () => {
    expect(toPlantUmlState(sample())).toBe(
      [
        '@startuml',
        'title Unavngivet tilstandsdiagram',
        'state "Klar" as S1',
        'state "Kører" as S2',
        'S2 : entry / tænd motor',
        'S2 : do / kør',
        'state C1 <<choice>>',
        '[*] --> S1',
        'S1 --> S2 : start',
        'S2 --> S1 : stop [ingen fejl]',
        'S2 --> S2 : tik / tæl',
        'S2 --> C1 : færdig',
        'C1 --> [*]',
        '@enduml',
        '',
      ].join('\n'),
    );
  });

  it('importerer almindelig PlantUML med retningspile og implicitte tilstande', () => {
    const doc = fromPlantUmlState(
      [
        '@startuml',
        '[*] -> Slukket',
        'Slukket -down-> Tændt : tryk',
        'Tændt : entry / lys',
        'Tændt --> Slukket : tryk',
        'Tændt --> [*]',
        '@enduml',
      ].join('\n'),
    );
    expect(validateStateDiagram(doc)).toEqual([]);
    expect(doc.nodes.map((n) => n.type)).toEqual([
      INITIAL_NODE,
      STATE_NODE,
      STATE_NODE,
      FINAL_NODE,
    ]);
    expect(doc.nodes.find((n) => n.text === 'Tændt')?.data.activities).toEqual(['entry / lys']);
    expect(doc.edges.map((e) => e.data.label ?? '')).toEqual(['', 'tryk', 'tryk', '']);
  });

  it('frem og tilbage bevarer diagrammet', () => {
    const restored = fromPlantUmlState(toPlantUmlState(sample()));
    expect(toPlantUmlState(restored)).toBe(toPlantUmlState(sample()));
  });
});

describe('Mermaid', () => {
  it('eksporterer som stateDiagram-v2', () => {
    expect(toMermaidState(sample())).toBe(
      [
        '---',
        'title: Unavngivet tilstandsdiagram',
        '---',
        'stateDiagram-v2',
        '  state "Klar" as S1',
        '  state "Kører" as S2',
        '  S2 : entry / tænd motor',
        '  S2 : do / kør',
        '  state C1 <<choice>>',
        '  [*] --> S1',
        '  S1 --> S2 : start',
        '  S2 --> S1 : stop [ingen fejl]',
        '  S2 --> S2 : tik / tæl',
        '  S2 --> C1 : færdig',
        '  C1 --> [*]',
        '',
      ].join('\n'),
    );
  });

  it('importerer Mermaid med noter, retning og implicitte tilstande', () => {
    const doc = fromMermaidState(
      [
        'stateDiagram-v2',
        '  direction LR',
        '  [*] --> Stille',
        '  Stille --> Bevæger : skub',
        '  note right of Stille : en note',
        '  note left of Bevæger',
        '    flere linjer',
        '  end note',
        '  Bevæger --> [*]',
      ].join('\n'),
    );
    expect(type.validate(doc)).toEqual([]);
    expect(doc.metadata.title).toBe('Tilstandsdiagram');
    expect(doc.nodes.map((n) => [n.type, n.text])).toEqual([
      ['uml.initial', ''],
      ['uml.state', 'Stille'],
      ['uml.state', 'Bevæger'],
      ['uml.final', ''],
    ]);
    expect(doc.edges.map((e) => e.data.label ?? '')).toEqual(['', 'skub', '']);
  });

  it('frem og tilbage bevarer diagrammet', () => {
    const restored = fromMermaidState(toMermaidState(sample()));
    expect(restored.metadata.title).toBe('Unavngivet tilstandsdiagram');
    expect(toMermaidState(restored)).toBe(toMermaidState(sample()));
  });
});

describe('validering og SVG', () => {
  it('afviser transitioner ind i start, ud af slut og løkker på pseudotilstande', () => {
    const doc = sample();
    const bad: DiagramDocument = {
      ...doc,
      edges: [
        ...doc.edges,
        { id: 'x1', type: TRANSITION, source: 'klar', target: 'start', data: {} },
        { id: 'x2', type: TRANSITION, source: 'slut', target: 'klar', data: {} },
        { id: 'x3', type: TRANSITION, source: 'valg', target: 'valg', data: {} },
      ],
    };
    const messages = validateStateDiagram(bad)
      .map((i) => i.message)
      .join('\n');
    expect(messages).toMatch(/startpunkt/);
    expect(messages).toMatch(/slutpunkt/);
    expect(messages).toMatch(/Kun tilstande/);
  });

  it('tegner alle elementer og transitioner', () => {
    const svg = renderStateSvg(sample(), layoutStateDiagram(sample()), { theme: 'dark' });
    expect(svg).toContain('entry / tænd motor');
    expect(svg).toContain('stop [ingen fejl]');
    expect(svg.match(/data-node=/g)).toHaveLength(5);
    expect(svg).toContain(UML_THEME.dark.background);
  });
});
