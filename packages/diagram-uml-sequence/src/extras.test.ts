// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import {
  applyEffect,
  handleKey,
  type Command,
  type DiagramDocument,
  type EditorContext,
} from '@schemawerk/core';
import { addMessage, addParticipant, encodeRefForm } from './commands';
import {
  ASYNC_MESSAGE,
  PARTICIPANT_NODE,
  REF_EDGE,
  REPLY_MESSAGE,
  SEQ_ACTOR_NODE,
  SYNC_MESSAGE,
} from './constants';
import { fragmentData, layoutSequenceDiagram, participantData, refGeometry } from './layout';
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

const run = (doc: DiagramDocument, selection: string | null, id: string) => {
  const action = type.actions?.find((a) => a.id === id);
  if (!action) throw new Error(`ukendt handling ${id}`);
  return applyEffect(ctx(doc, selection), action.run(ctx(doc, selection)));
};

/** Kunde→Shop bestil, Shop→Lager reserver, Lager-->Shop ok, Shop-->Kunde kvittering. */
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
  msg('m1', 'kunde', 'shop', SYNC_MESSAGE, 'bestil');
  msg('m2', 'shop', 'lager', SYNC_MESSAGE, 'reserver');
  msg('m3', 'lager', 'shop', REPLY_MESSAGE, 'ok');
  msg('m4', 'shop', 'kunde', REPLY_MESSAGE, 'kvittering');
  return doc;
}

const bars = (doc: DiagramDocument, id: string) =>
  participantData(layoutSequenceDiagram(doc).nodes.get(id) ?? (undefined as never)).bars.length;

describe('group-rammer', () => {
  it('rammer en besked ind med et navn (vist uden [ ])', () => {
    const wrapped = run(sample(), 'm2', 'frame-group');
    const id = wrapped.selection ?? '';
    const named = apply(wrapped.doc, type.editText(ctx(wrapped.doc), id, 'Reservation'));
    const frame = layoutSequenceDiagram(named).nodes.get(id);
    expect(frame && fragmentData(frame)).toMatchObject({
      operator: 'group',
      guard: 'Reservation',
      named: true,
    });
    const svg = renderSequenceSvg(named, layoutSequenceDiagram(named), { theme: 'light' });
    expect(svg).toContain('>Reservation<');
    expect(svg).not.toContain('[Reservation]');
    expect(toPlantUmlSequence(named)).toContain('group Reservation\n  P2 -> P3 : reserver');
    // Mermaid har ingen group: et rect (navnet går tabt), som læses tilbage som en group.
    const mermaid = toMermaidSequence(named);
    expect(mermaid).toContain('  rect rgba(128, 128, 128, 0.1)\n    P2->>P3: reserver');
    const back = fromMermaidSequence(mermaid);
    expect(back.nodes.find((n) => n.data.operator === 'group')).toBeDefined();
  });
});

describe('ref-rammer', () => {
  it('ny ref efter den valgte besked dækker dens deltagere og kan redigeres', () => {
    const created = run(sample(), 'm1', 'add-ref');
    const id = created.selection ?? '';
    let doc = created.doc;
    expect(doc.edges.map((e) => e.id).indexOf(id)).toBe(1);
    expect(doc.edges.find((e) => e.id === id)).toMatchObject({
      type: REF_EDGE,
      source: 'kunde',
      target: 'shop',
    });
    doc = apply(
      doc,
      type.editText(ctx(doc), id, encodeRefForm({ label: 'Log ind', from: 'lager', to: 'kunde' })),
    );
    const edited = doc.edges.find((e) => e.id === id);
    // Dækningen gemmes fra venstre mod højre, og rækkefølgen i tiden bevares.
    expect(edited).toMatchObject({ source: 'kunde', target: 'lager', data: { label: 'Log ind' } });
    expect(doc.edges.map((e) => e.id).indexOf(id)).toBe(1);
    expect(validateSequenceDiagram(doc)).toEqual([]);

    const layout = layoutSequenceDiagram(doc);
    const box = refGeometry(layout.edges.get(id) ?? (undefined as never));
    const lanes = ['kunde', 'lager'].map((p) => {
      const r = layout.nodes.get(p);
      return r ? r.x + r.width / 2 : 0;
    });
    expect(box?.x).toBeLessThan(lanes[0] ?? 0);
    expect((box?.x ?? 0) + (box?.width ?? 0)).toBeGreaterThan(lanes[1] ?? 0);
    // Rækken efter ref'en ligger under rammen.
    const next = layout.edges.get('m2');
    expect(next?.sourcePoint.y).toBeGreaterThan((box?.y ?? 0) + (box?.height ?? 0) + 16);
    // ref påvirker ikke aktiveringerne.
    expect(computeActivations(sequenceStructure(doc))).toHaveLength(2);
  });

  it('flyttes, rammes ind og slettes som en besked', () => {
    let doc = run(sample(), 'm1', 'add-ref').doc;
    const id = doc.edges[1]?.id ?? '';
    const later = applyEffect(
      ctx(doc, id),
      handleKey(type, ctx(doc, id), { key: 'ArrowDown', shift: false, mod: false, alt: true }),
    );
    expect(later.doc.edges.map((e) => e.id).indexOf(id)).toBe(2);
    doc = run(later.doc, id, 'frame-loop').doc;
    expect(doc.edges.find((e) => e.id === id)?.data.in).toBeDefined();
    const removed = applyEffect(
      ctx(doc, id),
      handleKey(type, ctx(doc, id), { key: 'Delete', shift: false, mod: false, alt: false }),
    ).doc;
    expect(removed.edges.some((e) => e.id === id)).toBe(false);
    // Den tomme loop-ramme ryddes op.
    expect(removed.nodes.some((n) => n.data.operator === 'loop')).toBe(false);
  });

  it('PlantUML og Mermaid frem og tilbage; SVG tegner rammen', () => {
    const withRef = run(sample(), 'm1', 'add-ref');
    const named = apply(
      withRef.doc,
      type.editText(ctx(withRef.doc), withRef.selection ?? '', 'Log ind'),
    );
    const plant = toPlantUmlSequence(named);
    expect(plant).toContain('ref over P1, P2 : Log ind');
    const back = fromPlantUmlSequence(plant);
    expect(back.edges[1]).toMatchObject({ type: REF_EDGE, data: { label: 'Log ind' } });
    expect(toPlantUmlSequence(back)).toBe(plant);

    const multi = fromPlantUmlSequence(
      ['@startuml', 'A -> B : x', 'ref over A, B, C', '  Betaling', 'end ref', '@enduml'].join(
        '\n',
      ),
    );
    expect(multi.edges[1]).toMatchObject({ type: REF_EDGE, data: { label: 'Betaling' } });
    expect(multi.nodes.map((n) => n.text)).toEqual(['A', 'B', 'C']);

    const mermaid = toMermaidSequence(named);
    expect(mermaid).toContain('  Note over P1,P2: ref: Log ind');
    expect(toMermaidSequence(fromMermaidSequence(mermaid))).toBe(mermaid);

    const svg = renderSequenceSvg(named, layoutSequenceDiagram(named), { theme: 'dark' });
    expect(svg).toContain('>ref<');
    expect(svg).toContain('>Log ind<');
  });
});

describe('aktiveringer styret manuelt', () => {
  it('kan slås fra for hele diagrammet og til/fra for den enkelte besked', () => {
    let doc = sample();
    expect(bars(doc, 'shop')).toBe(1);
    expect(type.actions?.find((a) => a.id === 'activations-shown')?.checked?.(ctx(doc))).toBe(true);
    doc = run(doc, null, 'activations-shown').doc;
    expect(bars(doc, 'shop') + bars(doc, 'lager')).toBe(0);
    expect(toPlantUmlSequence(doc)).not.toContain('activate');
    doc = run(doc, null, 'activations-shown').doc;
    expect(bars(doc, 'shop')).toBe(1);

    // Kaldet til Lager uden bjælke: svaret afslutter stadig ikke Shops egen bjælke.
    const toggle = type.actions?.find((a) => a.id === 'message-activates');
    expect(toggle?.checked?.(ctx(doc, 'm2'))).toBe(true);
    doc = run(doc, 'm2', 'message-activates').doc;
    expect(doc.edges.find((e) => e.id === 'm2')?.data.activate).toBe(false);
    expect(bars(doc, 'lager')).toBe(0);
    const shop = computeActivations(sequenceStructure(doc)).find((a) => a.participant === 'shop');
    expect(shop).toMatchObject({ startRow: 0, endRow: 3 });
    // Svar kan ikke aktivere.
    expect(toggle?.isEnabled(ctx(doc, 'm3'))).toBe(false);
    // Tilbage til standard: værdien fjernes igen.
    doc = run(doc, 'm2', 'message-activates').doc;
    expect(doc.edges.find((e) => e.id === 'm2')?.data.activate).toBeUndefined();
  });

  it('en asynkron besked kan aktivere modtageren', () => {
    let doc = sample();
    doc = apply(doc, addMessage(doc, 'kunde', 'lager', ASYNC_MESSAGE, { id: 'a1' })?.command);
    expect(bars(doc, 'lager')).toBe(1);
    doc = run(doc, 'a1', 'message-activates').doc;
    expect(doc.edges.find((e) => e.id === 'a1')?.data.activate).toBe(true);
    expect(bars(doc, 'lager')).toBe(2);
  });

  it('import: activate-linjer bestemmer bjælkerne, og eksporten læses ens tilbage', () => {
    let doc = sample();
    doc = run(doc, 'm2', 'message-activates').doc;
    const plant = toPlantUmlSequence(doc);
    expect(plant).toContain('P1 -> P2 : bestil\nactivate P2');
    expect(plant).not.toContain('activate P3');
    const back = fromPlantUmlSequence(plant);
    expect(back.edges.map((e) => e.data.activate)).toEqual([
      undefined,
      false,
      undefined,
      undefined,
    ]);
    expect(toPlantUmlSequence(back)).toBe(plant);

    const mermaid = fromMermaidSequence(
      ['sequenceDiagram', '  A->>+B: kald', '  B->>C: uden bjælke', '  B-->>-A: svar'].join('\n'),
    );
    expect(mermaid.edges.map((e) => e.data.activate)).toEqual([undefined, false, undefined]);
    expect(toMermaidSequence(fromMermaidSequence(toMermaidSequence(doc)))).toBe(
      toMermaidSequence(doc),
    );
    // Uden activate-linjer udledes aktiveringerne som før.
    const plain = fromPlantUmlSequence('@startuml\nA -> B : x\nB --> A : y\n@enduml');
    expect(plain.edges.every((e) => e.data.activate === undefined)).toBe(true);
  });
});
