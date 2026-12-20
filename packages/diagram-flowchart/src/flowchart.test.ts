// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { applyEffect, type DiagramDocument, type EditorContext } from '@schemawerk/core';
import { createFlowchartType } from './type';
import { addShape, connectFlow, setArrowText, setShapeKind } from './commands';
import { layoutFlowchart } from './layout';
import { validateFlowchart } from './validate';
import { renderFlowchartSvg } from './svg';
import { FLOW_EDGE, SHAPE_NODE } from './constants';
import { t } from './messages';

const type = createFlowchartType({}, {});

function ctxOf(doc: DiagramDocument, selection: string | null = null): EditorContext {
  return { doc, layout: type.layout(doc), selection };
}

const idOf = (doc: DiagramDocument, text: string) =>
  doc.nodes.find((n) => n.text === text)?.id ?? '';

describe('et nyt flowchart', () => {
  const doc = type.createEmptyDocument({ id: 'd', title: 'x', now: '2026-01-01T00:00:00.000Z' });

  it('starter med start, trin, beslutning og slut, og beslutningen har Ja og Nej', () => {
    expect(doc.nodes.map((n) => n.type)).toEqual([SHAPE_NODE, SHAPE_NODE, SHAPE_NODE, SHAPE_NODE]);
    const decision = idOf(doc, t('default.decision'));
    const out = doc.edges.filter((e) => e.source === decision).map((e) => e.data.label);
    expect(out.sort()).toEqual([t('relation.no'), t('relation.yes')]);
  });

  it('giver ingen advarsler i det nye diagram', () => {
    expect(validateFlowchart(doc)).toEqual([]);
  });
});

describe('regler', () => {
  it('en start med indgående pil og en slut med udgående pil giver advarsler, ikke fejl', () => {
    const base = type.createEmptyDocument({ id: 'd', title: 'x', now: '2026-01-01T00:00:00.000Z' });
    const start = idOf(base, t('default.start'));
    const end = idOf(base, t('default.end'));
    const link = connectFlow(base, end, start);
    const doc = link ? link.command.apply(base).doc : base;
    const issues = validateFlowchart(doc).filter((i) => i.severity === 'warning');
    expect(issues.map((i) => i.message)).toEqual(
      expect.arrayContaining([t('issue.startIncoming'), t('issue.endOutgoing')]),
    );
    expect(validateFlowchart(doc).every((i) => i.severity === 'warning')).toBe(true);
  });

  it('en beslutning med kun én udgående pil får en diskret advarsel', () => {
    const base = type.createEmptyDocument({ id: 'd', title: 'x', now: '2026-01-01T00:00:00.000Z' });
    const decision = idOf(base, t('default.decision'));
    const edges = base.edges.filter(
      (e) => e.source === decision && e.data.label === t('relation.no'),
    );
    const removed = edges.reduce(
      (d, e) => ({ ...d, edges: d.edges.filter((x) => x.id !== e.id) }),
      base,
    );
    expect(validateFlowchart(removed).map((i) => i.message)).toContain(t('issue.decisionOutgoing'));
  });
});

describe('forbindelser og tekst', () => {
  it('en pil ud fra en beslutning får Ja og derefter Nej, og en tredje pil har ingen tekst', () => {
    const base = type.createEmptyDocument({ id: 'd', title: 'x', now: '2026-01-01T00:00:00.000Z' });
    const decision = idOf(base, t('default.decision'));
    const end = idOf(base, t('default.end'));
    const process = idOf(base, t('default.process'));
    const bare = { ...base, edges: base.edges.filter((e) => e.source !== decision) };
    const connectDoc = (doc: DiagramDocument, target: string): DiagramDocument => {
      const result = type.connect?.(ctxOf(doc), decision, target, FLOW_EDGE);
      if (!result?.command) throw new Error('ingen forbindelse');
      return result.command.apply(doc).doc;
    };
    const withFirst = connectDoc(bare, end);
    const withSecond = connectDoc(withFirst, end);
    const labels = withSecond.edges.filter((e) => e.source === decision).map((e) => e.data.label);
    expect(labels).toEqual([t('relation.yes'), t('relation.no')]);
    const withThird = connectDoc(withSecond, process);
    expect(withThird.edges.filter((e) => e.source === decision).at(-1)?.data.label).toBeUndefined();
  });

  it('teksten på en pil kan ændres, og ændrer ikke andet', () => {
    const base = type.createEmptyDocument({ id: 'd', title: 'x', now: '2026-01-01T00:00:00.000Z' });
    const edge = base.edges.find((e) => e.data.label === t('relation.yes'));
    expect(edge).toBeDefined();
    const command = setArrowText(base, edge?.id ?? '', 'Godkendt');
    const after = command?.apply(base).doc;
    expect(after?.edges.find((e) => e.id === edge?.id)?.data.label).toBe('Godkendt');
    expect(after?.nodes).toEqual(base.nodes);
  });

  it('en figur kan skifte figurtype og fortrydes', () => {
    const base = type.createEmptyDocument({ id: 'd', title: 'x', now: '2026-01-01T00:00:00.000Z' });
    const step = idOf(base, t('default.process'));
    const command = setShapeKind(base, step, 'database');
    const after = command?.apply(base).doc;
    expect(after?.nodes.find((n) => n.id === step)?.data.shape).toBe('database');
    const back = command && after ? command.apply(base).inverse.apply(after).doc : null;
    expect(back?.nodes.find((n) => n.id === step)?.data.shape).toBe('process');
  });
});

describe('layout og eksport', () => {
  it('lægger figurer top til bund, og en beslutnings to grene ligger ikke oven i hinanden', () => {
    const doc = type.createEmptyDocument({ id: 'd', title: 'x', now: '2026-01-01T00:00:00.000Z' });
    const layout = layoutFlowchart(doc);
    const trin = layout.nodes.get(idOf(doc, t('default.process')));
    const beslutning = layout.nodes.get(idOf(doc, t('default.decision')));
    const slut = layout.nodes.get(idOf(doc, t('default.end')));
    expect(trin && beslutning && slut).toBeTruthy();
    expect((beslutning?.y ?? 0) > (trin?.y ?? 0)).toBe(true);
    expect((slut?.y ?? 0) > (beslutning?.y ?? 0)).toBe(true);
    expect(layout.edges.size).toBe(doc.edges.length);
  });

  it('arrangeret fra venstre mod højre går forløbet ud i x-retningen', () => {
    const base = type.createEmptyDocument({ id: 'd', title: 'x', now: '2026-01-01T00:00:00.000Z' });
    const action = type.actions?.find((a) => a.id === 'arrange-right');
    const effect = action?.run(ctxOf(base));
    const right = effect?.command ? effect.command.apply(base).doc : base;
    const layout = layoutFlowchart(right);
    const start = layout.nodes.get(idOf(right, t('default.start')));
    const slut = layout.nodes.get(idOf(right, t('default.end')));
    expect((slut?.x ?? 0) > (start?.x ?? 0)).toBe(true);
  });

  it('SVG indeholder figurer og pilenes tekster', () => {
    const doc = type.createEmptyDocument({ id: 'd', title: 'x', now: '2026-01-01T00:00:00.000Z' });
    const svg = renderFlowchartSvg(doc, layoutFlowchart(doc), { theme: 'light' });
    expect(svg).toContain('data-node=');
    expect(svg).toContain('<path');
    expect(svg).toContain(`>${t('relation.yes')}<`);
    expect(svg).toContain(`>${t('relation.no')}<`);
  });
});

describe('tastatur og oprettelse', () => {
  it('Insert lægger et trin under det valgte og forbinder det med en pil', () => {
    const doc = type.createEmptyDocument({ id: 'd', title: 'x', now: '2026-01-01T00:00:00.000Z' });
    const start = idOf(doc, t('default.start'));
    const insert = type.keyboard.find((k) => k.key === 'Insert');
    const effect = insert?.run(ctxOf(doc, start));
    const after = applyEffect(ctxOf(doc, start), effect ?? null).doc;
    expect(after.nodes.length).toBe(doc.nodes.length + 1);
    expect(after.edges.length).toBe(doc.edges.length + 1);
    const added = after.nodes.find((n) => !doc.nodes.some((o) => o.id === n.id));
    expect(after.edges.some((e) => e.source === start && e.target === added?.id)).toBe(true);
  });

  it('en ny figur på et punkt får den figurtype der bruges', () => {
    const doc = type.createEmptyDocument({ id: 'd', title: 'x', now: '2026-01-01T00:00:00.000Z' });
    const added = addShape('document', 'Rapport', { x: 400, y: 0 });
    const after = added.command.apply(doc).doc;
    const node = after.nodes.find((n) => n.id === added.nodeId);
    expect(node?.data.shape).toBe('document');
    expect(node?.text).toBe('Rapport');
    expect(FLOW_EDGE).toBe('flowchart.flow');
  });
});
