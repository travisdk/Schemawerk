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
import {
  addMessage,
  addParticipant,
  changeMessageKind,
  moveParticipantTo,
  setMessageLabel,
  shiftMessage,
} from './commands';
import {
  ASYNC_MESSAGE,
  PARTICIPANT_NODE,
  REPLY_MESSAGE,
  SEQ_ACTOR_NODE,
  SYNC_MESSAGE,
} from './constants';
import { layoutSequenceDiagram, messageGeometry, participantData } from './layout';
import { fromPlantUmlSequence, toPlantUmlSequence } from './plantuml';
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

/** Kunde (aktør), Shop, Lager; Kunde→Shop bestil, Shop→Lager reserver, Lager-->Shop ok, Shop→Shop log, Shop-->Kunde kvittering. */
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
  msg('m2', 'shop', 'lager', ASYNC_MESSAGE, 'reserver');
  msg('m3', 'lager', 'shop', REPLY_MESSAGE, 'ok');
  msg('m4', 'shop', 'shop', SYNC_MESSAGE, 'log()');
  msg('m5', 'shop', 'kunde', REPLY_MESSAGE, 'kvittering');
  return doc;
}

describe('layout', () => {
  it('stiller deltagerne på række med livslinjer ned til bunden', () => {
    const layout = layoutSequenceDiagram(sample());
    const get = (id: string) => layout.nodes.get(id) as NodeLayout;
    const kunde = get('kunde');
    const shop = get('shop');
    const lager = get('lager');
    expect(kunde.x + kunde.width).toBeLessThan(shop.x);
    expect(shop.x + shop.width).toBeLessThan(lager.x);
    const bottoms = [kunde, shop, lager].map((n) => n.y + n.height);
    expect(new Set(bottoms).size).toBe(1);
    expect(participantData(kunde).kind).toBe('actor');
    expect(participantData(shop)).toMatchObject({ kind: 'participant', lines: ['Shop'] });
    expect(shop.passThrough).toBe(true);
  });

  it('lægger beskeder i tidsorden mellem livslinjernes midter med de rigtige pile', () => {
    const doc = sample();
    const layout = layoutSequenceDiagram(doc);
    const center = (id: string) => {
      const n = layout.nodes.get(id) as NodeLayout;
      return n.x + n.width / 2;
    };
    const g = (id: string) => messageGeometry(layout.edges.get(id) as never);
    expect(g('m1').sourcePoint.x).toBeCloseTo(center('kunde'));
    // Kaldet aktiverer Shop, så pilen ender på aktiveringsbjælkens venstre kant.
    expect(g('m1').targetPoint.x).toBeCloseTo(center('shop') - 5);
    const ys = ['m1', 'm2', 'm3', 'm4', 'm5'].map((id) => g(id).sourcePoint.y);
    expect([...ys].sort((a, b) => a - b)).toEqual(ys);
    expect(g('m1').targetShape.fill).toBe('stroke');
    expect(g('m2').targetShape.fill).toBe('none');
    expect(g('m3').line).toBe('dashed');
    expect(g('m4').linePath.split('L').length).toBe(4);
    // Rækken efter en besked til sig selv får ekstra luft.
    const [, , y3 = 0, y4 = 0, y5 = 0] = ys;
    expect(y5 - y4).toBeGreaterThan(y4 - y3);
  });

  it('gør plads til lange beskeder mellem nabo-deltagere', () => {
    let doc = sample();
    const before = layoutSequenceDiagram(doc);
    const gap = (l: typeof before) =>
      (l.nodes.get('lager') as NodeLayout).x - (l.nodes.get('shop') as NodeLayout).x;
    doc = apply(
      doc,
      setMessageLabel(doc, 'm2', 'reserver(vare, antal, lagerplacering, kundenummer)'),
    );
    expect(gap(layoutSequenceDiagram(doc))).toBeGreaterThan(gap(before) + 50);
  });
});

describe('kommandoer og tastatur', () => {
  it('flytter en deltager til en ny plads ved træk og med Alt+pile', () => {
    const doc = sample();
    const layout = layoutSequenceDiagram(doc);
    const lager = layout.nodes.get('lager') as NodeLayout;
    const moved = apply(doc, moveParticipantTo(doc, 'kunde', lager.x + lager.width + 10));
    expect(moved.nodes.map((n) => n.id)).toEqual(['shop', 'lager', 'kunde']);
    expect(press(doc, 'shop', 'ArrowLeft', true).doc.nodes.map((n) => n.id)).toEqual([
      'shop',
      'kunde',
      'lager',
    ]);
    expect(press(doc, 'shop', 'ArrowRight').selection).toBe('lager');
  });

  it('flytter beskeder i tiden og navigerer mellem dem', () => {
    const doc = sample();
    expect(apply(doc, shiftMessage(doc, 'm3', -1)).edges.map((e) => e.id)).toEqual([
      'm1',
      'm3',
      'm2',
      'm4',
      'm5',
    ]);
    expect(shiftMessage(doc, 'm1', -1)).toBeNull();
    expect(press(doc, 'm2', 'ArrowDown', true).doc.edges.map((e) => e.id)).toEqual([
      'm1',
      'm3',
      'm2',
      'm4',
      'm5',
    ]);
    expect(press(doc, 'm2', 'ArrowDown').selection).toBe('m3');
    expect(press(doc, 'kunde', 'ArrowDown').selection).toBe('m1');
  });

  it('sletning af en deltager fjerner dens beskeder', () => {
    const next = press(sample(), 'lager', 'Delete').doc;
    expect(next.nodes.map((n) => n.id)).toEqual(['kunde', 'shop']);
    expect(next.edges.map((e) => e.id)).toEqual(['m1', 'm4', 'm5']);
  });

  it('connect lægger en ny besked efter den valgte og starter redigering', () => {
    const doc = sample();
    const effect = type.connect?.(ctx(doc, 'm2'), 'lager', 'lager', ASYNC_MESSAGE);
    expect(effect?.edit?.fresh).toBe(true);
    const next = applyEffect(ctx(doc, 'm2'), effect ?? null).doc;
    expect(next.edges.map((e) => e.id).indexOf(effect?.select as string)).toBe(2);
    expect(next.edges[2]).toMatchObject({ source: 'lager', target: 'lager', type: ASYNC_MESSAGE });
  });

  it('skifter beskedtype og tekst', () => {
    const doc = sample();
    expect(apply(doc, changeMessageKind(doc, 'm1', ASYNC_MESSAGE)).edges[0]?.type).toBe(
      ASYNC_MESSAGE,
    );
    expect(changeMessageKind(doc, 'm1', SYNC_MESSAGE)).toBeNull();
    expect(type.selectedConnectionKind?.(ctx(doc, 'm3'))).toBe(REPLY_MESSAGE);
    const labelled = apply(doc, setMessageLabel(doc, 'm1', JSON.stringify({ label: 'køb()' })));
    expect(labelled.edges[0]?.data).toEqual({ label: 'køb()' });
  });

  it('nyt dokument og indsættelse efter den valgte deltager', () => {
    const doc = type.createEmptyDocument();
    expect(doc.nodes.map((n) => [n.type, n.text])).toEqual([
      [SEQ_ACTOR_NODE, 'User'],
      [PARTICIPANT_NODE, 'System'],
    ]);
    expect(doc.edges).toHaveLength(1);
    const first = doc.nodes[0]?.id ?? '';
    const next = press(doc, first, 'Insert').doc;
    expect(next.nodes[1]?.text).toBe('Participant');
    expect(type.validate(next)).toEqual([]);
  });

  it('kan gemmes og indlæses', () => {
    const doc = sample();
    expect(parseDocument(serializeDocument(doc), { registry: createRegistry([type]) })).toEqual({
      ok: true,
      document: doc,
    });
  });
});

describe('PlantUML', () => {
  it('eksporterer deltagere og beskeder', () => {
    expect(toPlantUmlSequence(sample())).toBe(
      [
        '@startuml',
        'title Untitled sequence diagram',
        'actor "Kunde" as P1',
        'participant "Shop" as P2',
        'participant "Lager" as P3',
        'P1 -> P2 : bestil(vare)',
        'activate P2',
        'P2 ->> P3 : reserver',
        'P3 --> P2 : ok',
        'P2 -> P2 : log()',
        'activate P2',
        'deactivate P2',
        'P2 --> P1 : kvittering',
        'deactivate P2',
        '@enduml',
        '',
      ].join('\n'),
    );
  });

  it('importerer også andre deltagertyper, omvendte pile og implicitte deltagere', () => {
    const doc = fromPlantUmlSequence(
      [
        '@startuml',
        'actor Bruger',
        'database "Kunde DB" as DB',
        'Bruger -> App : log ind',
        'App -> DB : hent',
        'App <-- DB : data',
        'App ->> Bruger : svar',
        '@enduml',
      ].join('\n'),
    );
    expect(validateSequenceDiagram(doc)).toEqual([]);
    expect(doc.nodes.map((n) => [n.type, n.text])).toEqual([
      [SEQ_ACTOR_NODE, 'Bruger'],
      [PARTICIPANT_NODE, 'Kunde DB'],
      [PARTICIPANT_NODE, 'App'],
    ]);
    const name = (id: string) => doc.nodes.find((n) => n.id === id)?.text;
    expect(doc.edges.map((e) => [e.type, name(e.source), name(e.target), e.data.label])).toEqual([
      [SYNC_MESSAGE, 'Bruger', 'App', 'log ind'],
      [SYNC_MESSAGE, 'App', 'Kunde DB', 'hent'],
      [REPLY_MESSAGE, 'Kunde DB', 'App', 'data'],
      [ASYNC_MESSAGE, 'App', 'Bruger', 'svar'],
    ]);
  });

  it('frem og tilbage bevarer diagrammet', () => {
    const restored = fromPlantUmlSequence(toPlantUmlSequence(sample()));
    expect(toPlantUmlSequence(restored)).toBe(toPlantUmlSequence(sample()));
  });
});

describe('SVG', () => {
  it('tegner hoveder, livslinjer og beskeder', () => {
    const svg = renderSequenceSvg(sample(), layoutSequenceDiagram(sample()), { theme: 'dark' });
    expect(svg.match(/stroke-dasharray/g)?.length).toBeGreaterThanOrEqual(5);
    for (const t of ['Kunde', 'Shop', 'bestil(vare)', 'kvittering'])
      expect(svg).toContain(`>${t}</text>`);
  });
});
