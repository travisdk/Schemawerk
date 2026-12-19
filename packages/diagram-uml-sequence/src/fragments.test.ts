// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import {
  applyEffect,
  handleKey,
  type Command,
  type DiagramDocument,
  type EditorContext,
  type NodeLayout,
} from '@schemawerk/core';
import { addMessage, addParticipant, shiftMessage, shiftParticipant } from './commands';
import {
  ELSE_NODE,
  FRAGMENT_NODE,
  PARTICIPANT_NODE,
  REPLY_MESSAGE,
  SEQ_ACTOR_NODE,
  SYNC_MESSAGE,
} from './constants';
import {
  addElse,
  deleteSequenceElement,
  removeFragment,
  setFragmentOperator,
  setGuard,
  wrapInFragment,
} from './fragments';
import { fragmentData, layoutSequenceDiagram, messageGeometry, participantData } from './layout';
import { fromMermaidSequence, toMermaidSequence } from './mermaid';
import { fromPlantUmlSequence, toPlantUmlSequence } from './plantuml';
import { computeActivations } from './activations';
import { sequenceStructure } from './structure';
import { renderSequenceSvg } from './svg';
import { createUmlSequenceType } from './type';
import { validateSequenceDiagram } from './validate';

const type = createUmlSequenceType({});

const apply = (doc: DiagramDocument, command: Command | null | undefined) => {
  if (!command) throw new Error('forventede en kommando');
  return command.apply(doc).doc;
};

const ctx = (doc: DiagramDocument, selection: string | null = null): EditorContext => ({
  doc,
  layout: layoutSequenceDiagram(doc),
  selection,
});

const press = (doc: DiagramDocument, selection: string, key: string, alt = false) => {
  const c = ctx(doc, selection);
  return applyEffect(c, handleKey(type, c, { key, shift: false, mod: false, alt }));
};

const action = (id: string) => {
  const found = type.actions?.find((a) => a.id === id);
  if (!found) throw new Error(`ukendt handling ${id}`);
  return found;
};

/** Kunde→Shop bestil, Shop→Lager reserver, Lager-->Shop ok, Shop→Shop log, Shop-->Kunde kvittering. */
function sample(): DiagramDocument {
  let doc: DiagramDocument = {
    ...type.createEmptyDocument({ id: 'doc', now: '2026-01-01T00:00:00Z' }),
    nodes: [],
    edges: [],
  };
  doc = apply(doc, addParticipant(doc, SEQ_ACTOR_NODE, { id: 'kunde', text: 'Kunde' }).command);
  doc = apply(doc, addParticipant(doc, PARTICIPANT_NODE, { id: 'shop', text: 'Shop' }).command);
  doc = apply(doc, addParticipant(doc, PARTICIPANT_NODE, { id: 'lager', text: 'Lager' }).command);
  const msg = (id: string, s: string, t: string, kind: string, label: string) => {
    doc = apply(doc, addMessage(doc, s, t, kind, { id, label })?.command);
  };
  msg('m1', 'kunde', 'shop', SYNC_MESSAGE, 'bestil(vare)');
  msg('m2', 'shop', 'lager', SYNC_MESSAGE, 'reserver');
  msg('m3', 'lager', 'shop', REPLY_MESSAGE, 'ok');
  msg('m4', 'shop', 'shop', SYNC_MESSAGE, 'log()');
  msg('m5', 'shop', 'kunde', REPLY_MESSAGE, 'kvittering');
  return doc;
}

const wrap = (doc: DiagramDocument, message: string, operator: string, id: string) =>
  apply(doc, wrapInFragment(doc, message, operator, { id })?.command);

const inOf = (doc: DiagramDocument, id: string) =>
  doc.edges.find((e) => e.id === id)?.data.in ?? doc.nodes.find((n) => n.id === id)?.data.in;

describe('aktiveringsbjælker', () => {
  it('udledes af kald og svar, med en indlejret bjælke for kald til sig selv', () => {
    const acts = computeActivations(sequenceStructure(sample()));
    expect(acts).toEqual([
      { participant: 'shop', startRow: 0, endRow: 4, depth: 0, self: false },
      { participant: 'lager', startRow: 1, endRow: 2, depth: 0, self: false },
      { participant: 'shop', startRow: 3, endRow: 3, depth: 1, self: true },
    ]);
  });

  it('tegnes på livslinjen, og pilene starter og ender på bjælkernes kanter', () => {
    const layout = layoutSequenceDiagram(sample());
    const node = (id: string) => layout.nodes.get(id) as NodeLayout;
    const center = (id: string) => node(id).x + node(id).width / 2;
    const g = (id: string) => messageGeometry(layout.edges.get(id) as never);
    const shopBars = participantData(node('shop')).bars;
    expect(shopBars).toHaveLength(2);
    expect(participantData(node('kunde')).bars).toEqual([]);
    // Den yderste bjælke går fra kaldet (m1) til svaret (m5).
    const outer = shopBars[0] as { y: number; height: number; x: number };
    expect(node('shop').y + outer.y).toBeCloseTo(g('m1').targetPoint.y);
    expect(node('shop').y + outer.y + outer.height).toBeCloseTo(g('m5').sourcePoint.y);
    expect(g('m2').sourcePoint.x).toBeCloseTo(center('shop') + 5);
    expect(g('m2').targetPoint.x).toBeCloseTo(center('lager') - 5);
    expect(g('m3').sourcePoint.x).toBeCloseTo(center('lager') - 5);
    expect(g('m5').targetPoint.x).toBeCloseTo(center('kunde') + 1);
    // Kaldet til sig selv ender på den indlejrede bjælke, der er forskudt til højre.
    expect(g('m4').targetPoint.x).toBeCloseTo(center('shop') + 6 + 5);
    expect((shopBars[1] as { x: number }).x).toBe(1);
  });

  it('en bjælke uden svar slutter kort efter deltagerens sidste besked', () => {
    const doc = type.createEmptyDocument({ id: 'd' });
    const layout = layoutSequenceDiagram(doc);
    const system = layout.nodes.get(doc.nodes[1]?.id ?? '') as NodeLayout;
    const [bar] = participantData(system).bars;
    expect(bar?.height).toBe(24);
    expect(system.y + (bar?.y ?? 0) + (bar?.height ?? 0)).toBeLessThan(system.y + system.height);
  });
});

describe('rammer', () => {
  it('indrammer et kald til og med svaret og giver rammen plads i layoutet', () => {
    const doc = wrap(sample(), 'm2', 'loop', 'L');
    expect(doc.nodes.find((n) => n.id === 'L')).toMatchObject({
      type: FRAGMENT_NODE,
      text: '',
      data: { operator: 'loop' },
    });
    expect(['m1', 'm2', 'm3', 'm4'].map((id) => inOf(doc, id))).toEqual([
      undefined,
      'L',
      'L',
      undefined,
    ]);
    const layout = layoutSequenceDiagram(doc);
    const frame = layout.nodes.get('L') as NodeLayout;
    const y = (id: string) => messageGeometry(layout.edges.get(id) as never).sourcePoint.y;
    expect(frame.y).toBeGreaterThan(y('m1'));
    expect(frame.y + 20).toBeLessThan(y('m2') - 16);
    expect(frame.y + frame.height).toBeGreaterThan(y('m3'));
    expect(frame.y + frame.height).toBeLessThan(y('m4') - 16);
    const center = (id: string) => {
      const n = layout.nodes.get(id) as NodeLayout;
      return n.x + n.width / 2;
    };
    expect(frame.x).toBeLessThan(center('shop'));
    expect(frame.x + frame.width).toBeGreaterThan(center('lager'));
    expect(frame).toMatchObject({ passThrough: true, connectable: false });
    expect(fragmentData(frame)).toMatchObject({ kind: 'fragment', operator: 'loop' });
    // Rammen skubber de følgende beskeder ned.
    const before = layoutSequenceDiagram(sample());
    const y4 = messageGeometry(before.edges.get('m4') as never).sourcePoint.y;
    expect(y('m4')).toBeGreaterThan(y4);
  });

  it('rammer kan ligge i hinanden; den ydre omslutter den indre', () => {
    let doc = wrap(sample(), 'm2', 'loop', 'L');
    doc = wrap(doc, 'm1', 'opt', 'O');
    expect(inOf(doc, 'L')).toBe('O');
    expect(['m1', 'm4', 'm5'].map((id) => inOf(doc, id))).toEqual(['O', 'O', 'O']);
    expect(inOf(doc, 'm2')).toBe('L');
    const s = sequenceStructure(doc);
    expect(s.depthOf.get('L')).toBe(1);
    const layout = layoutSequenceDiagram(doc);
    const outer = layout.nodes.get('O') as NodeLayout;
    const inner = layout.nodes.get('L') as NodeLayout;
    expect(outer.x).toBeLessThan(inner.x);
    expect(outer.y).toBeLessThan(inner.y);
    expect(outer.x + outer.width).toBeGreaterThan(inner.x + inner.width);
    expect(outer.y + outer.height).toBeGreaterThan(inner.y + inner.height);
    expect(inner.zIndex).toBeGreaterThan(outer.zIndex ?? 0);
  });

  it('en indramning der ville skære en anden ramme over, tager kun beskeden selv', () => {
    // m3 og m4 i en loop; kaldet m2 til og med svaret m3 ville skære loopen over.
    let doc = wrap(sample(), 'm3', 'loop', 'L');
    doc = apply(doc, shiftMessage(doc, 'm4', -1));
    expect(inOf(doc, 'm4')).toBe('L');
    doc = wrap(doc, 'm2', 'opt', 'O');
    expect(['m2', 'm3', 'm4'].map((id) => inOf(doc, id))).toEqual(['O', 'L', 'L']);
    expect(inOf(doc, 'L')).toBeUndefined();
  });

  it('alt får else-grene, der deler grenen ved den valgte besked', () => {
    let doc = wrap(sample(), 'm1', 'alt', 'A');
    expect(addElse(doc, 'm1')).toBeNull(); // første besked kan ikke starte en ny gren
    doc = apply(doc, addElse(doc, 'm4', { id: 'E', guard: 'ellers' })?.command);
    expect(doc.nodes.find((n) => n.id === 'E')).toMatchObject({
      type: ELSE_NODE,
      text: 'ellers',
      data: { fragment: 'A' },
    });
    expect(['m1', 'm2', 'm3', 'm4', 'm5'].map((id) => inOf(doc, id))).toEqual([
      'A',
      'A',
      'A',
      'E',
      'E',
    ]);
    const layout = layoutSequenceDiagram(doc);
    const sep = layout.nodes.get('E') as NodeLayout;
    const y = (id: string) => messageGeometry(layout.edges.get(id) as never).sourcePoint.y;
    expect(sep.y).toBeGreaterThan(y('m3'));
    expect(sep.y).toBeLessThan(y('m4') - 16);
    expect(sep.x).toBe((layout.nodes.get('A') as NodeLayout).x);
    expect(fragmentData(sep)).toMatchObject({ kind: 'else', guard: 'ellers' });
    // loop/opt har kun én gren.
    const loop = wrap(sample(), 'm1', 'loop', 'L');
    expect(addElse(loop, 'm4')).toBeNull();
  });

  it('skifter rammetype og betingelse', () => {
    let doc = wrap(sample(), 'm1', 'alt', 'A');
    doc = apply(doc, addElse(doc, 'm4')?.command);
    expect(setFragmentOperator(doc, 'A', 'loop')).toBeNull(); // har flere grene
    expect(
      apply(doc, setFragmentOperator(doc, 'A', 'par')).nodes.find((n) => n.id === 'A')?.data,
    ).toMatchObject({ operator: 'par' });
    expect(setFragmentOperator(doc, 'A', 'alt')).toBeNull();
    doc = apply(doc, setGuard(doc, 'A', '  [lager > 0] '));
    expect(doc.nodes.find((n) => n.id === 'A')?.text).toBe('lager > 0');
    expect(setGuard(doc, 'A', 'lager > 0')).toBeNull();
    expect(setGuard(doc, 'm1', 'x')).toBeNull();
  });
});

describe('flytning og sletning med rammer', () => {
  it('Alt+↑/↓ krydser rammens kant ét skridt ad gangen', () => {
    const doc = wrap(sample(), 'm2', 'loop', 'L'); // L = [m2, m3]
    // Første besked i rammen op: ud af rammen; rækkefølgen er uændret.
    const out = apply(doc, shiftMessage(doc, 'm2', -1));
    expect(inOf(out, 'm2')).toBeUndefined();
    expect(out.edges.map((e) => e.id)).toEqual(doc.edges.map((e) => e.id));
    // Beskeden før rammen ned: ind som første i rammen.
    expect(inOf(apply(doc, shiftMessage(doc, 'm1', 1)), 'm1')).toBe('L');
    // Beskeden efter rammen op: ind som sidste.
    expect(inOf(apply(doc, shiftMessage(doc, 'm4', -1)), 'm4')).toBe('L');
    // Inde i rammen byttes plads som før.
    expect(
      apply(doc, shiftMessage(doc, 'm3', -1))
        .edges.map((e) => e.id)
        .slice(1, 3),
    ).toEqual(['m3', 'm2']);
    // Tømmes rammen, forsvinder den.
    let emptied = apply(doc, shiftMessage(doc, 'm2', -1));
    emptied = apply(emptied, shiftMessage(emptied, 'm3', 1));
    expect(emptied.nodes.some((n) => n.id === 'L')).toBe(false);
    expect(validateSequenceDiagram(emptied)).toEqual([]);
  });

  it('flytter mellem else-grene og ind i indlejrede rammer', () => {
    let doc = wrap(sample(), 'm1', 'alt', 'A');
    doc = apply(doc, addElse(doc, 'm4', { id: 'E' })?.command);
    // m3 (sidst i første gren) ned: først i else-grenen.
    expect(inOf(apply(doc, shiftMessage(doc, 'm3', 1)), 'm3')).toBe('E');
    // m4 (først i else) op: sidst i første gren; else-grenen har stadig m5.
    const up = apply(doc, shiftMessage(doc, 'm4', -1));
    expect(inOf(up, 'm4')).toBe('A');
    expect(up.nodes.some((n) => n.id === 'E')).toBe(true);
    // Med Alt+pile på tastaturet.
    expect(inOf(press(doc, 'm3', 'ArrowDown', true).doc, 'm3')).toBe('E');
  });

  it('sletning af en ramme pakker den ud; sletning af en else-gren fletter den ind', () => {
    let doc = wrap(sample(), 'm2', 'loop', 'L');
    doc = wrap(doc, 'm1', 'alt', 'A');
    doc = apply(doc, addElse(doc, 'm4', { id: 'E' })?.command);
    const unwrapped = press(doc, 'A', 'Delete').doc;
    expect(unwrapped.nodes.some((n) => n.id === 'A' || n.id === 'E')).toBe(false);
    expect(inOf(unwrapped, 'L')).toBeUndefined();
    expect(inOf(unwrapped, 'm4')).toBeUndefined();
    expect(inOf(unwrapped, 'm2')).toBe('L');
    const merged = apply(doc, deleteSequenceElement(doc, 'E'));
    expect(['m4', 'm5'].map((id) => inOf(merged, id))).toEqual(['A', 'A']);
    expect(removeFragment(doc, 'm1')).toBeNull();
  });

  it('rydder tomme rammer op og lader næste gren rykke op', () => {
    let doc = wrap(sample(), 'm2', 'loop', 'L');
    // Slettes Lager, forsvinder m2 og m3 og dermed loopen.
    const noLager = press(doc, 'lager', 'Delete').doc;
    expect(noLager.nodes.map((n) => n.id)).toEqual(['kunde', 'shop']);
    // alt [a: m1..m3] else [b: m4, m5]; slettes første gren, rykker else op.
    doc = wrap(sample(), 'm1', 'alt', 'A');
    doc = apply(doc, setGuard(doc, 'A', 'a'));
    doc = apply(doc, addElse(doc, 'm4', { id: 'E', guard: 'b' })?.command);
    doc = press(doc, 'lager', 'Delete').doc;
    doc = press(doc, 'm1', 'Delete').doc;
    expect(doc.nodes.find((n) => n.id === 'A')?.text).toBe('b');
    expect(doc.nodes.some((n) => n.id === 'E')).toBe(false);
    expect(['m4', 'm5'].map((id) => inOf(doc, id))).toEqual(['A', 'A']);
    expect(validateSequenceDiagram(doc)).toEqual([]);
  });

  it('deltagere kan stadig flyttes, når dokumentet også har rammer', () => {
    let doc = wrap(sample(), 'm2', 'loop', 'L');
    // Læg rammen midt mellem deltagerne i dokumentet.
    const frame = doc.nodes.find((n) => n.id === 'L');
    doc = { ...doc, nodes: [doc.nodes[0], frame, ...doc.nodes.slice(1, 3)] as typeof doc.nodes };
    const moved = apply(doc, shiftParticipant(doc, 'kunde', 1));
    expect(moved.nodes.filter((n) => n.type !== FRAGMENT_NODE).map((n) => n.id)).toEqual([
      'shop',
      'kunde',
      'lager',
    ]);
  });
});

describe('handlinger og tastatur', () => {
  it('Ramme-menuen indrammer den valgte besked og starter redigering af betingelsen', () => {
    const doc = sample();
    const c = ctx(doc, 'm2');
    expect(action('frame-loop').isEnabled(c)).toBe(true);
    // Uden en besked valgt lægges en tom ramme nederst.
    expect(action('frame-loop').isEnabled(ctx(doc, 'shop'))).toBe(true);
    expect(action('frame-loop').run(ctx(doc, 'shop'))?.select).toBeTruthy();
    const effect = action('frame-loop').run(c);
    expect(effect?.edit?.nodeId).toBe(effect?.select);
    const next = applyEffect(c, effect).doc;
    const id = effect?.select as string;
    expect(inOf(next, 'm2')).toBe(id);
    // par har ingen betingelse at skrive.
    expect(action('frame-par').run(c)?.edit).toBeUndefined();
    // Med en ramme valgt skifter menuen typen.
    const switched = applyEffect(ctx(next, id), action('frame-opt').run(ctx(next, id))).doc;
    expect(switched.nodes.find((n) => n.id === id)?.data.operator).toBe('opt');
    expect(action('frame-loop').isEnabled(ctx(next, id))).toBe(false);
    // Betingelsen sættes via editText.
    const guarded = apply(next, type.editText(ctx(next, id), id, '[ingen fejl]'));
    expect(guarded.nodes.find((n) => n.id === id)?.text).toBe('ingen fejl');
    expect(type.canEditText?.(next, id)).toBe(true);
    expect(type.canDrag?.(next, id)).toBe(false);
  });

  it('Ny else-gren er kun mulig i alt/par og ikke ved grenens første besked', () => {
    const doc = wrap(sample(), 'm1', 'alt', 'A');
    expect(action('add-else').isEnabled(ctx(doc, 'm1'))).toBe(false);
    expect(action('add-else').isEnabled(ctx(doc, 'm4'))).toBe(true);
    const effect = action('add-else').run(ctx(doc, 'm4'));
    expect(effect?.edit?.fresh).toBe(true);
    expect(action('add-else').isEnabled(ctx(sample(), 'm4'))).toBe(false);
  });

  it('navigerer fra en ramme til dens beskeder, og nye beskeder havner i den valgte ramme', () => {
    const doc = wrap(sample(), 'm2', 'loop', 'L');
    expect(press(doc, 'L', 'ArrowDown').selection).toBe('m2');
    expect(press(doc, 'L', 'ArrowUp').selection).toBe('m1');
    const effect = type.connect?.(ctx(doc, 'L'), 'shop', 'lager', SYNC_MESSAGE);
    const next = applyEffect(ctx(doc, 'L'), effect ?? null).doc;
    const id = effect?.select as string;
    expect(next.edges.map((e) => e.id).indexOf(id)).toBe(3);
    expect(inOf(next, id)).toBe('L');
    // Efter en valgt besked i rammen: også i rammen.
    const after = type.connect?.(ctx(doc, 'm2'), 'shop', 'lager', SYNC_MESSAGE);
    expect(inOf(applyEffect(ctx(doc, 'm2'), after ?? null).doc, after?.select as string)).toBe('L');
    // Tidligere/Senere er slået fra, når der ikke er noget at krydse.
    expect(type.actions?.find((a) => a.id === 'earlier')?.isEnabled(ctx(doc, 'm1'))).toBe(false);
    expect(type.actions?.find((a) => a.id === 'earlier')?.isEnabled(ctx(doc, 'm2'))).toBe(true);
  });
});

describe('PlantUML og SVG med rammer', () => {
  function framed(): DiagramDocument {
    let doc = wrap(sample(), 'm2', 'loop', 'L');
    doc = apply(doc, setGuard(doc, 'L', 'for hver vare'));
    doc = wrap(doc, 'm1', 'alt', 'A');
    doc = apply(doc, setGuard(doc, 'A', 'på lager'));
    return apply(doc, addElse(doc, 'm4', { id: 'E', guard: 'udsolgt' })?.command);
  }

  it('eksporterer rammer med indrykning og else-grene', () => {
    expect(toPlantUmlSequence(framed())).toBe(
      [
        '@startuml',
        'title Untitled sequence diagram',
        'actor "Kunde" as P1',
        'participant "Shop" as P2',
        'participant "Lager" as P3',
        'alt på lager',
        '  P1 -> P2 : bestil(vare)',
        '  activate P2',
        '  loop for hver vare',
        '    P2 -> P3 : reserver',
        '    activate P3',
        '    P3 --> P2 : ok',
        '    deactivate P3',
        '  end',
        'else udsolgt',
        '  P2 -> P2 : log()',
        '  activate P2',
        '  deactivate P2',
        '  P2 --> P1 : kvittering',
        'end',
        '@enduml',
        '',
      ].join('\n'),
    );
  });

  it('importerer rammer (også group og tomme rammer) og bevarer dem frem og tilbage', () => {
    const doc = fromPlantUmlSequence(
      [
        '@startuml',
        'A -> B : start',
        'opt [kun nogle gange]',
        '  group detaljer',
        '    B -> C : hent',
        '  end',
        '  critical',
        '  end',
        'end',
        'activate B',
        'par',
        '  B ->> C : x',
        'else',
        '  B ->> A : y',
        'end',
        '@enduml',
      ].join('\n'),
    );
    expect(validateSequenceDiagram(doc)).toEqual([]);
    const frames = doc.nodes.filter((n) => n.type === FRAGMENT_NODE || n.type === ELSE_NODE);
    expect(frames.map((n) => [n.type, n.data.operator ?? null, n.text])).toEqual([
      [FRAGMENT_NODE, 'opt', 'kun nogle gange'],
      [FRAGMENT_NODE, 'group', 'detaljer'],
      [FRAGMENT_NODE, 'par', ''],
      [ELSE_NODE, null, ''],
    ]);
    const [opt, group, par, other] = frames.map((n) => n.id);
    expect(doc.nodes.find((n) => n.id === group)?.data.in).toBe(opt);
    expect(doc.edges.map((e) => e.data.in)).toEqual([undefined, group, par, other]);
    const restored = fromPlantUmlSequence(toPlantUmlSequence(framed()));
    expect(toPlantUmlSequence(restored)).toBe(toPlantUmlSequence(framed()));
  });

  it('eksporterer som Mermaid med aktiveringer, rammer og escapede tegn', () => {
    expect(toMermaidSequence(framed())).toBe(
      [
        '---',
        'title: Untitled sequence diagram',
        '---',
        'sequenceDiagram',
        '  actor P1 as Kunde',
        '  participant P2 as Shop',
        '  participant P3 as Lager',
        '  alt på lager',
        '    P1->>P2: bestil(vare)',
        '    activate P2',
        '    loop for hver vare',
        '      P2->>P3: reserver',
        '      activate P3',
        '      P3-->>P2: ok',
        '      deactivate P3',
        '    end',
        '  else udsolgt',
        '    P2->>P2: log()',
        '    activate P2',
        '    deactivate P2',
        '    P2-->>P1: kvittering',
        '  end',
        '',
      ].join('\n'),
    );
    let doc = framed();
    doc = apply(doc, setFragmentOperator(doc, 'A', 'par'));
    doc = apply(doc, type.editText(ctx(doc, 'm1'), 'm1', 'a; b #1'));
    const text = toMermaidSequence(doc);
    expect(text).toContain('  par på lager');
    expect(text).toContain('  and udsolgt');
    expect(text).toContain('P1->>P2: a#59; b #35;1');
    expect(fromMermaidSequence(text).edges[0]?.data.label).toBe('a; b #1');
  });

  it('importerer Mermaid: pile, aliaser, implicitte deltagere, rammer og ignorerede linjer', () => {
    const doc = fromMermaidSequence(
      [
        'sequenceDiagram',
        '  title Bestilling',
        '  autonumber',
        '  actor K as Kunde',
        '  participant W as Web shop',
        '  K->>+W: bestil',
        '  Note right of W: tænker',
        '  rect rgb(200, 220, 255)',
        '    W-)Lager: reserver',
        '    Lager--)W: kvittering',
        '  end',
        '  critical forbindelse',
        '    W->Bank: træk',
        '  option fejl',
        '    W-xK: fejl',
        '  end',
        '  W-->>-K: ok',
        '  W-->K: farvel',
      ].join('\n'),
    );
    expect(validateSequenceDiagram(doc)).toEqual([]);
    expect(doc.metadata.title).toBe('Bestilling');
    expect(
      doc.nodes
        .filter((n) => n.type !== FRAGMENT_NODE && n.type !== ELSE_NODE)
        .map((n) => [n.type, n.text]),
    ).toEqual([
      [SEQ_ACTOR_NODE, 'Kunde'],
      [PARTICIPANT_NODE, 'Web shop'],
      [PARTICIPANT_NODE, 'Lager'],
      [PARTICIPANT_NODE, 'Bank'],
    ]);
    expect(doc.edges.map((e) => [e.type, e.data.label])).toEqual([
      [SYNC_MESSAGE, 'bestil'],
      ['uml.async-message', 'reserver'],
      [REPLY_MESSAGE, 'kvittering'],
      [SYNC_MESSAGE, 'træk'],
      ['uml.async-message', 'fejl'],
      [REPLY_MESSAGE, 'ok'],
      [REPLY_MESSAGE, 'farvel'],
    ]);
    const group = doc.nodes.find((n) => n.data.operator === 'group');
    expect(group).toMatchObject({ text: '' });
    const critical = doc.nodes.find((n) => n.data.operator === 'critical');
    const option = doc.nodes.find((n) => n.type === ELSE_NODE);
    expect(critical).toMatchObject({ text: 'forbindelse', data: { operator: 'critical' } });
    expect(option).toMatchObject({ text: 'fejl', data: { fragment: critical?.id } });
    expect(doc.edges.map((e) => e.data.in ?? null)).toEqual([
      null,
      group?.id,
      group?.id,
      critical?.id,
      option?.id,
      null,
      null,
    ]);
  });

  it('Mermaid frem og tilbage bevarer diagrammet', () => {
    const restored = fromMermaidSequence(toMermaidSequence(framed()));
    expect(toMermaidSequence(restored)).toBe(toMermaidSequence(framed()));
    expect(type.textImports?.map((i) => i.label)).toEqual([
      'PlantUML (sequence)',
      'Mermaid (sequence)',
    ]);
  });

  it('tegner rammer, faner, betingelser, else-linjer og bjælker', () => {
    const doc = framed();
    const svg = renderSequenceSvg(doc, layoutSequenceDiagram(doc), { theme: 'light' });
    for (const t of ['alt', 'loop', '[på lager]', '[for hver vare]', '[udsolgt]'])
      expect(svg).toContain(`>${t}</text>`);
    expect(svg).toContain('data-node="E"');
    expect(svg.match(/width="10"/g)?.length).toBe(3);
  });

  it('validerer rammer', () => {
    const doc = framed();
    const broken: DiagramDocument = {
      ...doc,
      nodes: doc.nodes.map((n) =>
        n.id === 'A'
          ? { ...n, data: { operator: 'hmm', in: 'L' } }
          : n.id === 'E'
            ? { ...n, data: { fragment: 'm1' } }
            : n,
      ),
      edges: doc.edges.map((e) => (e.id === 'm1' ? { ...e, data: { in: 'kunde' } } : e)),
    };
    expect(validateSequenceDiagram(broken).map((i) => i.path)).toEqual([
      'nodes[4].data.operator',
      'nodes[4].data.in',
      'nodes[5].data.fragment',
      'edges[0].data.in',
    ]);
    // Layoutet klarer sig alligevel.
    expect(() => layoutSequenceDiagram(broken)).not.toThrow();
  });
});
