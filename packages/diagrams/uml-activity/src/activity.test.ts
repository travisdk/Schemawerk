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
import { rectsOverlap } from '@schemawerk/diagram-common';
import { arrangeActivity } from './arrange';
import {
  addActivityNode,
  canFlow,
  resizeLane,
  connectFlow,
  deleteActivityElement,
  moveActivityElement,
  setActivityText,
  setGuard,
} from './commands';
import {
  ACTION_NODE,
  BAR_NODE,
  CONTROL_FLOW,
  DECISION_NODE,
  END_NODE,
  FLOW_END_NODE,
  LANE_NODE,
  START_NODE,
} from './constants';
import { activityNodeData, laneOf, layoutActivityDiagram, relationData } from './layout';
import { fromMermaidActivity, toMermaidActivity } from './mermaid';
import { renderActivitySvg } from './svg';
import { createUmlActivityType } from './type';
import { validateActivityDiagram } from './validate';

const type = createUmlActivityType({});

const apply = (doc: DiagramDocument, command: Command | null | undefined) => {
  if (!command) throw new Error('forventede en kommando');
  return command.apply(doc).doc;
};

const ctx = (doc: DiagramDocument, selection: string | null = null): EditorContext => ({
  doc,
  layout: layoutActivityDiagram(doc),
  selection,
});

/** start → Modtag → beslutning → (Pak | flowslut); Pak → fork → (A, B) → join → slut. Baner: Salg, Lager. */
function sample(): DiagramDocument {
  let doc: DiagramDocument = {
    ...type.createEmptyDocument({ id: 'doc', now: '2026-01-01T00:00:00Z' }),
    nodes: [],
    edges: [],
  };
  const add = (id: string, t: string, x: number, y: number, text?: string, lane?: string) => {
    doc = apply(
      doc,
      addActivityNode(doc, t, {
        id,
        at: { x, y },
        exact: true,
        ...(text ? { text } : {}),
        ...(lane ? { lane } : {}),
      }).command,
    );
  };
  add('salg', LANE_NODE, 0, 0, 'Salg');
  add('lager', LANE_NODE, 300, 0, 'Lager');
  add('s', START_NODE, 48, 80, undefined, 'salg');
  add('modtag', ACTION_NODE, 8, 160, 'Modtag ordre', 'salg');
  add('d', DECISION_NODE, 48, 260, undefined, 'salg');
  add('pak', ACTION_NODE, 340, 340, 'Pak', 'lager');
  add('x', FLOW_END_NODE, 48, 340, undefined, 'salg');
  add('fork', BAR_NODE, 340, 440, undefined, 'lager');
  add('a', ACTION_NODE, 300, 500, 'Send', 'lager');
  add('b', ACTION_NODE, 460, 500, 'Fakturér', 'lager');
  add('join', BAR_NODE, 340, 600, undefined, 'lager');
  add('slut', END_NODE, 388, 680, undefined, 'lager');
  const flow = (id: string, s: string, t: string, guard?: string) => {
    doc = apply(doc, connectFlow(doc, s, t, id, guard)?.command);
  };
  flow('f1', 's', 'modtag');
  flow('f2', 'modtag', 'd');
  flow('f3', 'd', 'pak', 'på lager');
  flow('f4', 'd', 'x', 'udsolgt');
  flow('f5', 'pak', 'fork');
  flow('f6', 'fork', 'a');
  flow('f7', 'fork', 'b');
  flow('f8', 'a', 'join');
  flow('f9', 'b', 'join');
  flow('f10', 'join', 'slut');
  return doc;
}

describe('regler og kommandoer', () => {
  it('afviser flow ind i start, ud af slut/flowslut, til sig selv og til baner', () => {
    const doc = sample();
    expect(canFlow(doc, 'modtag', 's')).toBe(false);
    expect(canFlow(doc, 'slut', 'modtag')).toBe(false);
    expect(canFlow(doc, 'x', 'modtag')).toBe(false);
    expect(canFlow(doc, 'modtag', 'modtag')).toBe(false);
    expect(canFlow(doc, 'modtag', 'salg')).toBe(false);
    expect(canFlow(doc, 'a', 'b')).toBe(true);
  });

  it('kun handlinger og baner har tekst; vagter sættes fra formularens JSON', () => {
    const doc = sample();
    expect(setActivityText(doc, 'd', 'x')).toBeNull();
    expect(
      apply(doc, setActivityText(doc, 'modtag', ' Modtag  bestilling ')).nodes.find(
        (n) => n.id === 'modtag',
      )?.text,
    ).toBe('Modtag bestilling');
    expect(
      apply(doc, setGuard(doc, 'f3', JSON.stringify({ label: '[på lager]' }))).edges.find(
        (e) => e.id === 'f3',
      )?.data,
    ).toEqual({ label: '[på lager]' });
  });

  it('sletning af en bane frigør dens elementer og kan fortrydes', () => {
    const doc = sample();
    const { doc: next, inverse } = (deleteActivityElement(doc, 'lager') as Command).apply(doc);
    expect(next.nodes.filter((n) => laneOf(n) === 'lager')).toHaveLength(0);
    expect(validateActivityDiagram(next)).toEqual([]);
    expect(inverse.apply(next).doc).toEqual(doc);
  });
});

describe('svømmebaner', () => {
  it('deler top og bund og omslutter deres medlemmer', () => {
    const layout = layoutActivityDiagram(sample());
    const salg = layout.nodes.get('salg') as NodeLayout;
    const lager = layout.nodes.get('lager') as NodeLayout;
    expect(salg.y).toBe(lager.y);
    expect(salg.height).toBe(lager.height);
    for (const id of ['modtag', 'd', 'x']) {
      const n = layout.nodes.get(id) as NodeLayout;
      expect(n.x).toBeGreaterThan(salg.x);
      expect(n.x + n.width).toBeLessThan(salg.x + salg.width);
    }
    expect(salg).toMatchObject({ zIndex: -1, passThrough: true, connectable: false });
    expect(activityNodeData(salg)).toEqual({
      kind: 'lane',
      title: 'Salg',
      members: 4,
      minWidth: salg.width,
    });
  });

  it('en handling skifter bane når den slippes i en anden, og banen flytter sine medlemmer', () => {
    let doc = sample();
    const lager = layoutActivityDiagram(doc).nodes.get('lager') as NodeLayout;
    doc = apply(doc, moveActivityElement(doc, 'x', { x: lager.x + 40, y: 300 }));
    expect(laneOf(doc.nodes.find((n) => n.id === 'x') as never)).toBe('lager');
    const before = layoutActivityDiagram(doc).nodes.get('salg') as NodeLayout;
    doc = apply(doc, moveActivityElement(doc, 'salg', { x: before.x - 80, y: before.y }));
    expect(doc.nodes.find((n) => n.id === 'modtag')?.data).toMatchObject({ x: 8 - 80, y: 160 });
    expect(validateActivityDiagram(doc)).toEqual([]);
  });
});

describe('layout og arrangering', () => {
  it('kanter rammer romben og cirklerne, og vagter vises', () => {
    const layout = layoutActivityDiagram(sample());
    const f3 = relationData(layout.edges.get('f3') as never);
    expect(f3.label).toBe('på lager');
    expect(f3.labelCaption).toBe('Guard, e.g. [in stock]');
    const d = layout.nodes.get('d') as NodeLayout;
    const cx = d.x + d.width / 2;
    const cy = d.y + d.height / 2;
    expect(Math.abs(f3.sourcePoint.x - cx) / 18 + Math.abs(f3.sourcePoint.y - cy) / 18).toBeCloseTo(
      1,
      1,
    );
  });

  it('Arrangér lægger forløbet ovenfra og ned i banerne uden overlap', () => {
    const doc = sample();
    const arranged = apply(
      doc,
      type.actions?.find((a) => a.id === 'arrange')?.run(ctx(doc))?.command,
    );
    const layout = layoutActivityDiagram(arranged);
    const y = (id: string) => (layout.nodes.get(id) as NodeLayout).y;
    expect(y('s')).toBeLessThan(y('modtag'));
    expect(y('modtag')).toBeLessThan(y('d'));
    expect(y('fork')).toBeLessThan(y('a'));
    expect(y('a')).toBe(y('b'));
    expect(y('join')).toBeLessThan(y('slut'));
    const flow = [...layout.nodes.values()].filter((n) => n.zIndex === undefined);
    for (let i = 0; i < flow.length; i++)
      for (let j = i + 1; j < flow.length; j++)
        expect(rectsOverlap(flow[i] as never, flow[j] as never)).toBe(false);
    const salg = layout.nodes.get('salg') as NodeLayout;
    const lager = layout.nodes.get('lager') as NodeLayout;
    expect(salg.x + salg.width).toBeLessThanOrEqual(lager.x);
    expect(arrangeActivity(arranged).size).toBe(arranged.nodes.length);
  });
});

describe('diagramtypen', () => {
  it('nyt dokument har start, en handling og et flow', () => {
    const doc = type.createEmptyDocument();
    expect(doc.nodes.map((n) => n.type)).toEqual([START_NODE, ACTION_NODE]);
    expect(doc.edges).toHaveLength(1);
    expect(type.validate(doc)).toEqual([]);
  });

  it('kan gemmes og indlæses', () => {
    const doc = sample();
    expect(type.validate(doc)).toEqual([]);
    expect(parseDocument(serializeDocument(doc), { registry: createRegistry([type]) })).toEqual({
      ok: true,
      document: doc,
    });
  });

  it('Insert laver en handling under den valgte i samme bane, forbundet, som ét trin', () => {
    const doc = sample();
    const c = ctx(doc, 'pak');
    const effect = handleKey(type, c, { key: 'Insert', shift: false, mod: false, alt: false });
    const next = applyEffect(c, effect);
    const created = next.doc.nodes.at(-1);
    expect(created?.type).toBe(ACTION_NODE);
    expect(laneOf(created as never)).toBe('lager');
    expect(next.doc.edges.at(-1)).toMatchObject({
      source: 'pak',
      target: created?.id,
      type: CONTROL_FLOW,
    });
    expect((effect?.command as Command).apply(doc).inverse.apply(next.doc).doc).toEqual(doc);
  });

  it('kontrolelementer er grupperet i værktøjslinjen', () => {
    const grouped = (type.actions ?? [])
      .filter((a) => a.group === 'Control node')
      .map((a) => a.label);
    expect(grouped).toEqual(['Decision', 'Fork/join', 'Initial', 'Final', 'Flow final']);
  });

  it('dobbeltklik i en bane laver en handling i banen', () => {
    const doc = sample();
    const lager = layoutActivityDiagram(doc).nodes.get('lager') as NodeLayout;
    const next = applyEffect(
      ctx(doc),
      type.createAt?.(ctx(doc), { x: lager.x + 60, y: lager.y + 200 }) ?? null,
    );
    expect(laneOf(next.doc.nodes.at(-1) as never)).toBe('lager');
  });
});

describe('Mermaid', () => {
  it('eksporterer former, baner og vagter', () => {
    const text = toMermaidActivity(sample());
    expect(text.startsWith('---\ntitle: Untitled activity diagram\n---\nflowchart TD\n')).toBe(
      true,
    );
    expect(text).toContain('  subgraph L1 ["Salg"]');
    expect(text).toContain('n1@{ shape: sm-circ, label: " " }');
    expect(text).toContain('n2@{ shape: rounded, label: "Modtag ordre" }');
    expect(text).toContain('@{ shape: diam,');
    expect(text).toContain('@{ shape: fork,');
    expect(text).toContain('@{ shape: cross-circ,');
    expect(text).toContain('n3 -->|"på lager"| n5');
  });

  it('importerer klassiske former, kæder og tekst på pile', () => {
    const doc = fromMermaidActivity(
      [
        'flowchart TD',
        '  start(( )) --> a("Modtag ordre") --> d{"lager?"}',
        '  d -->|ja| p[Pak]',
        '  d -- nej --> stop(((slut)))',
        '  p --> stop',
      ].join('\n'),
    );
    expect(validateActivityDiagram(doc)).toEqual([]);
    expect(doc.nodes.map((n) => [n.type, n.text])).toEqual([
      [START_NODE, ''],
      [ACTION_NODE, 'Modtag ordre'],
      [DECISION_NODE, ''],
      [ACTION_NODE, 'Pak'],
      [END_NODE, ''],
    ]);
    expect(doc.edges.map((e) => e.data.label ?? '')).toEqual(['', '', 'ja', 'nej', '']);
  });

  it('lægger elementer uden bane i deres nabos bane', () => {
    const doc = fromMermaidActivity(
      'flowchart TD\n  s@{ shape: sm-circ }\n  subgraph A ["Bane A"]\n    x("X")\n  end\n  s --> x',
    );
    const s = doc.nodes.find((n) => n.type === START_NODE);
    expect(laneOf(s as never)).toBe(doc.nodes.find((n) => n.type === LANE_NODE)?.id);
  });

  it('frem og tilbage bevarer diagrammet', () => {
    const restored = fromMermaidActivity(toMermaidActivity(sample()));
    expect(toMermaidActivity(restored)).toBe(toMermaidActivity(sample()));
    expect(validateActivityDiagram(restored)).toEqual([]);
  });
});

describe('validering og SVG', () => {
  it('finder ugyldige flows og banereferencer', () => {
    const doc = sample();
    const bad: DiagramDocument = {
      ...doc,
      nodes: doc.nodes.map((n) =>
        n.id === 'a' ? { ...n, data: { ...n.data, lane: 'ghost' } } : n,
      ),
      edges: [
        ...doc.edges,
        { id: 'z1', type: CONTROL_FLOW, source: 'slut', target: 'a', data: {} },
        { id: 'z2', type: CONTROL_FLOW, source: 'a', target: 's', data: {} },
      ],
    };
    const messages = validateActivityDiagram(bad)
      .map((i) => i.message)
      .join('\n');
    expect(messages).toMatch(/Does not point to a swimlane/);
    expect(messages).toMatch(/final node/);
    expect(messages).toMatch(/initial node/);
  });

  it('tegner baner bagerst og alle elementtyper', () => {
    const svg = renderActivitySvg(sample(), layoutActivityDiagram(sample()), { theme: 'light' });
    expect(svg.indexOf('>Salg<')).toBeLessThan(svg.indexOf('>Modtag ordre<'));
    expect(svg).toContain('på lager');
    expect(svg.match(/data-node=/g)).toHaveLength(12);
  });
});

describe('import af forgreninger', () => {
  it('en gren der springer et trin over, går ikke gennem en anden handling', () => {
    const doc = fromMermaidActivity(
      [
        'flowchart TD',
        '  A([Start]) --> B[Modtag ordre]',
        '  B --> C{På lager?}',
        '  C -->|ja| D[Send vare]',
        '  C -->|nej| E[Bestil hjem]',
        '  E --> D',
        '  D --> F([Slut])',
      ].join('\n'),
    );
    const layout = layoutActivityDiagram(doc);
    const id = (text: string) => doc.nodes.find((n) => n.text === text)?.id ?? '';
    // "ja"-grenen: fra beslutningen direkte til "Send vare".
    const ja = doc.edges.find(
      (e) => e.target === id('Send vare') && e.source !== id('Bestil hjem'),
    );
    const edge = layout.edges.get(ja?.id ?? '');
    const hjem = layout.nodes.get(id('Bestil hjem'));
    if (!edge || !hjem) throw new Error('mangler gren eller handling');
    // Ingen punkter på den lige "ja"-linje må ligge inde i "Bestil hjem".
    const { sourcePoint: a, targetPoint: b } = edge;
    for (let i = 1; i < 50; i++) {
      const p = { x: a.x + ((b.x - a.x) * i) / 50, y: a.y + ((b.y - a.y) * i) / 50 };
      const inside =
        p.x > hjem.x && p.x < hjem.x + hjem.width && p.y > hjem.y && p.y < hjem.y + hjem.height;
      expect(inside).toBe(false);
    }
  });
});

describe('banens bredde', () => {
  const lane = (doc: DiagramDocument, id = 'salg') =>
    layoutActivityDiagram(doc).nodes.get(id) as NodeLayout;
  const run = (doc: DiagramDocument, id: string) => {
    const action = type.actions?.find((a) => a.id === id);
    return applyEffect(ctx(doc, 'salg'), action?.run(ctx(doc, 'salg')) ?? null).doc;
  };

  it('kan trækkes bredere i begge sider og følger med indholdet', () => {
    let doc = sample();
    const before = lane(doc);
    doc = apply(
      doc,
      type.resizeNode?.(ctx(doc), 'salg', {
        ...before,
        x: before.x - 61,
        width: before.width + 61 + 100,
      })?.command,
    );
    expect(doc.nodes.find((n) => n.id === 'salg')?.data).toMatchObject({
      padLeft: 64,
      padRight: 104,
    });
    const wide = lane(doc);
    expect(wide.x).toBe(before.x - 64);
    expect(wide.width).toBe(before.width + 168);
    expect(activityNodeData(wide)).toMatchObject({ minWidth: before.width });
    // Et element sluppet i den ekstra luft bliver medlem af banen.
    doc = apply(doc, moveActivityElement(doc, 'x', { x: wide.x + 8, y: 300 }));
    expect(laneOf(doc.nodes.find((n) => n.id === 'x') as never)).toBe('salg');
    // Banen flyttes med sin luft.
    const moved = apply(
      doc,
      moveActivityElement(doc, 'salg', { x: lane(doc).x + 80, y: lane(doc).y }),
    );
    expect(lane(moved).x).toBe(lane(doc).x + 80);
    expect(lane(moved).width).toBe(lane(doc).width);
    expect(validateActivityDiagram(moved)).toEqual([]);
  });

  it('kan ikke blive smallere end indholdet; Bredere/Smallere/Tilpas i menuen', () => {
    let doc = sample();
    const before = lane(doc);
    expect(
      resizeLane(doc, 'salg', { ...before, x: before.x + 50, width: before.width - 90 }),
    ).toBeNull();
    expect(type.actions?.find((a) => a.id === 'lane-narrower')?.isEnabled(ctx(doc, 'salg'))).toBe(
      false,
    );
    doc = run(doc, 'lane-wider');
    doc = run(doc, 'lane-wider');
    expect(lane(doc).width).toBe(before.width + 80);
    expect(lane(doc).x).toBe(before.x);
    doc = run(doc, 'lane-narrower');
    expect(lane(doc).width).toBe(before.width + 40);
    doc = run(doc, 'lane-fit');
    expect(lane(doc)).toMatchObject({ x: before.x, width: before.width });
    expect(doc.nodes.find((n) => n.id === 'salg')?.data.padRight).toBeUndefined();
  });

  it('en tom bane kan også gøres bredere', () => {
    let doc = sample();
    for (const id of ['s', 'modtag', 'd', 'x'])
      doc = apply(doc, moveActivityElement(doc, id, { x: 2000, y: 2000 }));
    const empty = lane(doc);
    doc = apply(
      doc,
      resizeLane(doc, 'salg', { ...empty, x: empty.x - 40, width: empty.width + 40 }),
    );
    expect(lane(doc)).toMatchObject({ x: empty.x - 40, width: empty.width + 40 });
    const moved = apply(doc, moveActivityElement(doc, 'salg', { x: lane(doc).x + 16, y: 0 }));
    expect(lane(moved).x).toBe(lane(doc).x + 16);
  });
});
