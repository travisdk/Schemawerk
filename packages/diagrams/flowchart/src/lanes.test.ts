// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { applyEffect, type DiagramDocument, type EditorContext } from '@schemawerk/core';
import { laneOf } from '@schemawerk/diagram-common';
import { isLane, isShape, directionOf } from './model';
import { createFlowchartType } from './type';

const type = createFlowchartType({}, {});
const ctxOf = (doc: DiagramDocument, selection: string | null = null): EditorContext => ({
  doc,
  layout: type.layout(doc),
  selection,
});
const run = (doc: DiagramDocument, id: string, selection: string | null = null) => {
  const ctx = ctxOf(doc, selection);
  const action = type.actions?.find((a) => a.id === id);
  if (!action) throw new Error(`ingen handling ${id}`);
  return applyEffect(ctx, action.run(ctx)).doc;
};
const fresh = () => type.createEmptyDocument({ id: 'd', title: 'x' });
const lanesOf = (doc: DiagramDocument) => doc.nodes.filter(isLane);
const rect = (doc: DiagramDocument, id: string) => {
  const found = type.layout(doc).nodes.get(id);
  if (!found) throw new Error(`ingen ${id}`);
  return found;
};
const drop = (doc: DiagramDocument, id: string, laneId: string) => {
  const lane = rect(doc, laneId);
  const node = rect(doc, id);
  const to = { x: lane.x + lane.width / 2 - node.width / 2, y: lane.y + 48 };
  return applyEffect(ctxOf(doc), type.moveNode?.(ctxOf(doc), id, to) ?? null).doc;
};

describe('svømmebaner', () => {
  it('lodrette baner lægges ved siden af figurerne og samles til én tabel', () => {
    const doc = run(run(fresh(), 'add-lane-vertical'), 'add-lane-vertical');
    const [a, b] = lanesOf(doc).map((l) => rect(doc, l.id));
    expect(a && b && Math.round(a.x + a.width)).toBe(b && Math.round(b.x));
    for (const shape of doc.nodes.filter(isShape)) {
      const r = rect(doc, shape.id);
      expect(r.x + r.width).toBeLessThanOrEqual(a?.x ?? 0);
    }
  });

  it('en figur der trækkes ind i en bane bliver medlem og flytter med banen', () => {
    let doc = run(fresh(), 'add-lane-vertical');
    const lane = lanesOf(doc)[0]?.id ?? '';
    const step = doc.nodes.find((n) => n.text === 'Step')?.id ?? '';
    doc = drop(doc, step, lane);
    expect(doc.nodes.find((n) => n.id === step)?.data.lane).toBe(lane);
    const before = rect(doc, step);
    const laneRect = rect(doc, lane);
    const moved = type.moveNode?.(ctxOf(doc), lane, { x: laneRect.x + 80, y: laneRect.y });
    const after = applyEffect(ctxOf(doc), moved ?? null).doc;
    expect(rect(after, step).x).toBe(before.x + 80);
  });

  it('en vandret bane vender forløbet, og den anden retning er så ikke mulig', () => {
    const doc = run(fresh(), 'add-lane-horizontal');
    expect(directionOf(doc)).toBe('right');
    const lane = rect(doc, lanesOf(doc)[0]?.id ?? '');
    expect(lane.width).toBeGreaterThan(lane.height);
    const vertical = type.actions?.find((a) => a.id === 'add-lane-vertical');
    expect(vertical?.isEnabled(ctxOf(doc))).toBe(false);
    expect(vertical?.disabledReason?.(ctxOf(doc))).toBeTruthy();
  });

  it('arrangering lægger hver figur inden for sin bane, i begge retninger', () => {
    for (const add of ['add-lane-vertical', 'add-lane-horizontal']) {
      let doc = run(run(fresh(), add), add);
      const [first, second] = lanesOf(doc).map((l) => l.id);
      const shapes = doc.nodes.filter(isShape).map((n) => n.id);
      shapes.forEach((id, i) => {
        doc = drop(doc, id, (i % 2 === 0 ? first : second) ?? '');
      });
      doc = run(doc, 'arrange');
      // Banerne står som én tabel: den ene begynder, hvor den anden slutter.
      const [a, b] = [rect(doc, first ?? ''), rect(doc, second ?? '')];
      if (add === 'add-lane-vertical') expect(a.x + a.width).toBe(b.x);
      else expect(a.y + a.height).toBe(b.y);
      for (const id of shapes) {
        const node = doc.nodes.find((n) => n.id === id);
        const own = rect(doc, (node && laneOf(node)) ?? '');
        const r = rect(doc, id);
        expect(r.x).toBeGreaterThanOrEqual(own.x);
        expect(r.y).toBeGreaterThanOrEqual(own.y);
        expect(r.x + r.width).toBeLessThanOrEqual(own.x + own.width);
        expect(r.y + r.height).toBeLessThanOrEqual(own.y + own.height);
      }
    }
  });

  it('en slettet bane frigør sine figurer', () => {
    let doc = run(fresh(), 'add-lane-vertical');
    const lane = lanesOf(doc)[0]?.id ?? '';
    const step = doc.nodes.find((n) => n.text === 'Step')?.id ?? '';
    doc = drop(doc, step, lane);
    doc = run(doc, 'delete', lane);
    expect(lanesOf(doc)).toHaveLength(0);
    expect(doc.nodes.find((n) => n.id === step)?.data.lane).toBeUndefined();
  });

  it('en bane kan gøres bredere og tilpasses igen', () => {
    let doc = run(fresh(), 'add-lane-vertical');
    const lane = lanesOf(doc)[0]?.id ?? '';
    const width = rect(doc, lane).width;
    doc = run(doc, 'lane-wider', lane);
    expect(rect(doc, lane).width).toBe(width + 40);
    doc = run(doc, 'lane-fit', lane);
    expect(rect(doc, lane).width).toBe(width);
  });
});

describe('udseende', () => {
  it('farve og ikon gemmes, gør figuren højere og tegnes i SVG', () => {
    let doc = fresh();
    const step = doc.nodes.find((n) => n.text === 'Step')?.id ?? '';
    const before = rect(doc, step).height;
    const color = type.setColor?.(ctxOf(doc, step), 'teal');
    doc = applyEffect(ctxOf(doc, step), color ?? null).doc;
    const icon = type.iconSlot?.set(ctxOf(doc, step), step, 'lucide:user');
    doc = applyEffect(ctxOf(doc, step), icon ?? null).doc;
    expect(doc.nodes.find((n) => n.id === step)?.data.color).toBe('teal');
    expect(rect(doc, step).height).toBeGreaterThanOrEqual(before);
    const icons = new Map([['lucide:user', '<circle cx="12" cy="8" r="4"/>']]);
    const svg = type.renderSvg?.(doc, type.layout(doc), { theme: 'light', icons });
    expect(svg).toContain('<circle cx="12" cy="8" r="4"/>');
    expect(svg).toContain('#1f8078');
  });

  it('teksten på en pil læses fra formularens JSON', () => {
    const doc = fresh();
    const edge = doc.edges[0]?.id ?? '';
    const command = type.editText(ctxOf(doc), edge, JSON.stringify({ label: 'Godkendt' }));
    expect(command?.apply(doc).doc.edges[0]?.data.label).toBe('Godkendt');
  });

  it('en figur kan skaleres og få automatisk størrelse igen', () => {
    let doc = fresh();
    const step = doc.nodes.find((n) => n.text === 'Step')?.id ?? '';
    const r = rect(doc, step);
    const resized = type.resizeNode?.(ctxOf(doc, step), step, { ...r, width: 240, height: 96 });
    doc = applyEffect(ctxOf(doc, step), resized ?? null).doc;
    expect(rect(doc, step).width).toBe(240);
    doc = run(doc, 'auto-size', step);
    expect(rect(doc, step).width).toBe(r.width);
  });

  it('kopiér og indsæt giver nye figurer med pilene imellem', () => {
    const doc = fresh();
    const ids = doc.nodes.slice(0, 2).map((n) => n.id);
    const fragment = type.copy?.(doc, ids);
    const pasted = fragment ? type.paste?.(ctxOf(doc), fragment, { x: 32, y: 32 }) : null;
    const after = applyEffect(ctxOf(doc), pasted ?? null).doc;
    expect(after.nodes).toHaveLength(doc.nodes.length + 2);
    expect(after.edges).toHaveLength(doc.edges.length + 1);
  });
});
