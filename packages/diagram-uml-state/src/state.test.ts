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

describe('sammensatte tilstande', () => {
  /** Klar (fri) og Kører (sammensat) med [*] → Langsom → Hurtig indeni. */
  function nested(): DiagramDocument {
    let doc: DiagramDocument = {
      ...type.createEmptyDocument({ id: 'doc', now: '2026-01-01T00:00:00Z' }),
      nodes: [],
      edges: [],
    };
    const add = (id: string, t: string, x: number, y: number, name?: string, parent?: string) => {
      doc = apply(
        doc,
        addStateNode(doc, t, {
          id,
          at: { x, y },
          exact: true,
          ...(name ? { spec: { name } } : {}),
          ...(parent ? { parent } : {}),
        }).command,
      );
    };
    add('klar', STATE_NODE, 0, 0, 'Klar');
    add('koerer', STATE_NODE, 0, 200, 'Kører');
    add('ind', INITIAL_NODE, 24, 320, undefined, 'koerer');
    add('langsom', STATE_NODE, 0, 400, 'Langsom', 'koerer');
    add('hurtig', STATE_NODE, 200, 400, 'Hurtig', 'koerer');
    for (const [s, t, l] of [
      ['klar', 'koerer', 'start'],
      ['ind', 'langsom', ''],
      ['langsom', 'hurtig', 'speed'],
      ['koerer', 'klar', 'stop'],
    ] as const) {
      doc = apply(doc, connectStates(doc, s, t, `${s}-${t}`, l || undefined)?.command);
    }
    return doc;
  }

  it('rammen omslutter indholdet med hovedet øverst og ligger bagved', () => {
    const layout = layoutStateDiagram(nested());
    const frame = layout.nodes.get('koerer');
    const inner = ['ind', 'langsom', 'hurtig'].map((id) => layout.nodes.get(id));
    if (!frame) throw new Error('mangler ramme');
    const d = stateNodeData(frame);
    expect(d.kind === 'state' && d.header).toBe(48);
    for (const r of inner) {
      if (!r) throw new Error('mangler indhold');
      expect(r.x).toBeGreaterThanOrEqual(frame.x + 24);
      expect(r.y).toBeGreaterThanOrEqual(frame.y + 48 + 24);
      expect(r.x + r.width).toBeLessThanOrEqual(frame.x + frame.width - 24);
      expect(r.y + r.height).toBeLessThanOrEqual(frame.y + frame.height - 24);
    }
    expect(frame.zIndex).toBeLessThan(0);
    expect(frame.passThrough).toBe(true);
    // Rammen kommer før indholdet (SVG tegner i den rækkefølge).
    expect([...layout.nodes.keys()].indexOf('koerer')).toBeLessThan(
      [...layout.nodes.keys()].indexOf('langsom'),
    );
    expect(layout.nodes.get('klar')?.zIndex).toBeUndefined();
  });

  it('flytning af rammen flytter indholdet med; ét element flyttes ikke to gange', () => {
    const doc = nested();
    const before = layoutStateDiagram(doc);
    const frame = before.nodes.get('koerer');
    if (!frame) throw new Error('mangler ramme');
    const moved = applyEffect(
      ctx(doc, 'koerer'),
      type.moveNode?.(ctx(doc, 'koerer'), 'koerer', { x: frame.x + 400, y: frame.y }) ?? null,
    ).doc;
    const after = layoutStateDiagram(moved);
    for (const id of ['koerer', 'ind', 'langsom', 'hurtig']) {
      expect(after.nodes.get(id)?.x).toBeCloseTo((before.nodes.get(id)?.x ?? 0) + 400, 0);
    }
    expect(after.nodes.get('klar')?.x).toBe(0);
    expect(type.movesAlong?.(doc, 'koerer')).toEqual(['ind', 'langsom', 'hurtig']);
  });

  it('et element trukket ud af rammen forlader den; trukket ind i en tilstand bliver det en del af den', () => {
    let doc = nested();
    // Hurtig trækkes langt væk: forlader Kører.
    doc = applyEffect(ctx(doc), type.moveNode?.(ctx(doc), 'hurtig', { x: 800, y: 0 }) ?? null).doc;
    expect(doc.nodes.find((n) => n.id === 'hurtig')?.data.parent).toBeUndefined();
    // Inden for rammen: bliver (og rammen vokser).
    const frame = layoutStateDiagram(doc).nodes.get('koerer');
    if (!frame) throw new Error('mangler ramme');
    doc = applyEffect(
      ctx(doc),
      type.moveNode?.(ctx(doc), 'langsom', { x: frame.x + 40, y: frame.y + 80 }) ?? null,
    ).doc;
    expect(doc.nodes.find((n) => n.id === 'langsom')?.data.parent).toBe('koerer');
    // Klar slippes oven på Hurtig (uden indhold): Hurtig bliver sammensat, Klar lægges under hovedet.
    const hurtig = layoutStateDiagram(doc).nodes.get('hurtig');
    if (!hurtig) throw new Error('mangler Hurtig');
    expect(type.dropContainer?.(ctx(doc), 'klar', { x: hurtig.x, y: hurtig.y })).toBe('hurtig');
    doc = applyEffect(
      ctx(doc),
      type.moveNode?.(ctx(doc), 'klar', { x: hurtig.x, y: hurtig.y }) ?? null,
    ).doc;
    expect(doc.nodes.find((n) => n.id === 'klar')?.data.parent).toBe('hurtig');
    const layout = layoutStateDiagram(doc);
    expect(layout.nodes.get('hurtig')?.x).toBe(hurtig.x);
    expect(layout.nodes.get('hurtig')?.y).toBe(hurtig.y);
    expect(layout.nodes.get('klar')?.y).toBe(hurtig.y + 48 + 24);
    // En tilstand kan ikke lægges ind i sit eget indhold.
    expect(type.dropContainer?.(ctx(doc), 'hurtig', { x: 0, y: 0 })).not.toBe('klar');
  });

  it('en ramme der bliver tom, bliver stående hvor den var', () => {
    let doc = nested();
    let frame = layoutStateDiagram(doc).nodes.get('koerer');
    for (const id of ['ind', 'langsom', 'hurtig']) {
      frame = layoutStateDiagram(doc).nodes.get('koerer');
      doc = applyEffect(ctx(doc), type.moveNode?.(ctx(doc), id, { x: 900, y: 900 }) ?? null).doc;
    }
    const after = layoutStateDiagram(doc).nodes.get('koerer');
    expect(after?.x).toBe(frame?.x);
    expect(after?.y).toBe(frame?.y);
    expect(after && stateNodeData(after)).toMatchObject({ kind: 'state', name: 'Kører' });
  });

  it('sletning tager indholdet med (ét undo-trin)', () => {
    const doc = nested();
    const deleted = applyEffect(
      ctx(doc, 'koerer'),
      handleKey(type, ctx(doc, 'koerer'), { key: 'Delete', shift: false, mod: false, alt: false }),
    ).doc;
    expect(deleted.nodes.map((n) => n.id)).toEqual(['klar']);
    expect(deleted.edges).toHaveLength(0);
  });

  it('ny undertilstand, og Insert ved et indre element giver en søskende i samme ramme', () => {
    let doc = nested();
    const action = type.actions?.find((a) => a.id === 'add-substate');
    expect(action?.isEnabled(ctx(doc, 'klar'))).toBe(true);
    expect(action?.isEnabled(ctx(doc, 'ind'))).toBe(false);
    const sub = applyEffect(ctx(doc, 'klar'), action?.run(ctx(doc, 'klar')) ?? null);
    doc = sub.doc;
    const child = doc.nodes.at(-1);
    expect(child?.data.parent).toBe('klar');
    expect(sub.selection).toBe(child?.id);
    const sibling = applyEffect(
      ctx(doc, 'langsom'),
      handleKey(type, ctx(doc, 'langsom'), { key: 'Insert', shift: false, mod: false, alt: false }),
    ).doc;
    expect(sibling.nodes.at(-1)?.data.parent).toBe('koerer');
  });

  it('kopiér tager indholdet med, og indsæt peger på kopierne', () => {
    const doc = nested();
    const fragment = type.copy?.(doc, ['koerer']);
    expect(fragment?.nodes.map((n) => n.id)).toEqual(['koerer', 'ind', 'langsom', 'hurtig']);
    expect(fragment?.edges.map((e) => e.id)).toEqual(['ind-langsom', 'langsom-hurtig']);
    if (!fragment) throw new Error('mangler udsnit');
    const pasted = applyEffect(
      ctx(doc),
      type.paste?.(ctx(doc), fragment, { x: 0, y: 600 }) ?? null,
    ).doc;
    const copy = pasted.nodes.slice(doc.nodes.length);
    const frameCopy = copy[0]?.id;
    expect(copy.slice(1).every((n) => n.data.parent === frameCopy)).toBe(true);
  });

  it('arrangering lægger indholdet inden i rammen', () => {
    const doc = nested();
    const effect = type.actions?.find((a) => a.id === 'arrange')?.run(ctx(doc)) ?? null;
    const layout = layoutStateDiagram(applyEffect(ctx(doc), effect).doc);
    const frame = layout.nodes.get('koerer');
    const klar = layout.nodes.get('klar');
    if (!frame || !klar) throw new Error('mangler');
    for (const id of ['ind', 'langsom', 'hurtig']) {
      const r = layout.nodes.get(id);
      expect(r && r.x >= frame.x && r.y >= frame.y + 48).toBe(true);
    }
    // Rammen og Klar overlapper ikke.
    const overlap =
      klar.x < frame.x + frame.width &&
      frame.x < klar.x + klar.width &&
      klar.y < frame.y + frame.height &&
      frame.y < klar.y + klar.height;
    expect(overlap).toBe(false);
  });

  it('rette vinkler: en forbindelse ud af rammen må krydse den', () => {
    const doc = nested();
    const routed: DiagramDocument = {
      ...doc,
      styles: { '@document': { routing: 'orthogonal' } },
    };
    const layout = layoutStateDiagram(routed);
    // Indre forbindelser findes og starter/slutter på deres noder.
    const inner = layout.edges.get('langsom-hurtig');
    expect(inner).toBeDefined();
    const langsom = layout.nodes.get('langsom');
    expect(inner?.sourcePoint.x).toBeGreaterThanOrEqual((langsom?.x ?? 0) - 1);
  });

  it('PlantUML og Mermaid: blokke frem og tilbage', () => {
    const plant = toPlantUmlState(nested());
    expect(plant).toContain(
      [
        'state "Kører" as S2 {',
        '  state "Langsom" as S3',
        '  state "Hurtig" as S4',
        '  [*] --> S3',
        '  S3 --> S4 : speed',
        '}',
        'S1 --> S2 : start',
      ].join('\n'),
    );
    const back = fromPlantUmlState(plant);
    const parentName = (name: string) => {
      const n = back.nodes.find((x) => x.text === name);
      return back.nodes.find((x) => x.id === n?.data.parent)?.text ?? null;
    };
    expect(parentName('Langsom')).toBe('Kører');
    expect(parentName('Hurtig')).toBe('Kører');
    expect(parentName('Klar')).toBeNull();
    const initial = back.nodes.find((n) => n.type === INITIAL_NODE);
    expect(initial?.data.parent).toBe(back.nodes.find((n) => n.text === 'Kører')?.id);
    expect(toPlantUmlState(back)).toBe(plant);
    expect(validateStateDiagram(back)).toEqual([]);

    const mermaid = toMermaidState(nested());
    expect(mermaid).toContain('  state "Kører" as S2\n  state S2 {\n    state "Langsom" as S3\n');
    expect(toMermaidState(fromMermaidState(mermaid))).toBe(mermaid);
  });

  it('validering afviser ugyldige og ringformede forældre', () => {
    const doc = nested();
    const bad: DiagramDocument = {
      ...doc,
      nodes: doc.nodes.map((n) =>
        n.id === 'koerer'
          ? { ...n, data: { ...n.data, parent: 'langsom' } }
          : n.id === 'klar'
            ? { ...n, data: { ...n.data, parent: 'ind' } }
            : n,
      ),
    };
    const messages = validateStateDiagram(bad).map((i) => i.message);
    expect(messages).toContain('Tilstande kan ikke ligge i ring');
    expect(messages).toContain('Skal være id på en tilstand');
    // Layoutet klarer det alligevel (ringen brydes).
    expect(() => layoutStateDiagram(bad)).not.toThrow();
  });

  it('SVG tegner rammen med hoved før indholdet', () => {
    const svg = renderStateSvg(nested(), layoutStateDiagram(nested()), { theme: 'light' });
    expect(svg.indexOf('data-node="koerer"')).toBeLessThan(svg.indexOf('data-node="langsom"'));
    expect(svg).toContain(UML_THEME.light.tint);
  });
});
