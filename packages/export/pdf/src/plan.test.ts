// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { DEFAULT_PAGE_SETUP, PageSetupError, type PageSetup } from '@schemawerk/core';
import { BLANK_EDGE, OVERLAP, PT_PER_MM, PT_PER_PX, planPages } from './plan';
import { must } from './testing';

const setup = (over: Partial<PageSetup> = {}): PageSetup => ({ ...DEFAULT_PAGE_SETUP, ...over });
const wide = { width: 2000, height: 1000 };
const tall = { width: 500, height: 1500 };

describe('planPages', () => {
  it('vælger retning efter diagrammets form, med mindre den er valgt', () => {
    expect(planPages(wide, setup())).toMatchObject({ widthMm: 297, heightMm: 210 });
    expect(planPages(tall, setup())).toMatchObject({ widthMm: 210, heightMm: 297 });
    expect(planPages(wide, setup({ orientation: 'portrait' }))).toMatchObject({ widthMm: 210 });
    expect(planPages(tall, setup({ orientation: 'landscape' }))).toMatchObject({ widthMm: 297 });
  });

  it('kender alle papirstørrelser og brugerdefinerede mål', () => {
    const size = (paper: PageSetup['paper']) => {
      const p = planPages(tall, setup({ paper, customWidth: 120, customHeight: 80 }));
      return [p.widthMm, p.heightMm];
    };
    expect(size('a3')).toEqual([297, 420]);
    expect(size('a5')).toEqual([148, 210]);
    expect(size('letter')).toEqual([215.9, 279.4]);
    expect(size('legal')).toEqual([215.9, 355.6]);
    expect(size('custom')).toEqual([80, 120]);
  });

  it('tilpasser til siden inden for margenerne og centrerer', () => {
    const margins = { top: 20, right: 30, bottom: 40, left: 10 };
    const plan = planPages(wide, setup({ margins }));
    const content = { width: (297 - 40) * PT_PER_MM, height: (210 - 60) * PT_PER_MM };
    expect(plan.content.x).toBeCloseTo(10 * PT_PER_MM);
    expect(plan.content.y).toBeCloseTo(20 * PT_PER_MM);
    expect(plan.content.width).toBeCloseTo(content.width);
    expect(plan.content.height).toBeCloseTo(content.height);
    expect(plan.scale).toBeCloseTo(Math.min(content.width / 2000, content.height / 1000));
    expect(plan.pages).toHaveLength(1);
    const { target } = must(plan.pages[0]);
    expect(target.x - plan.content.x).toBeCloseTo((content.width - target.width) / 2);
    expect(target.y - plan.content.y).toBeCloseTo((content.height - target.height) / 2);
  });

  it('tilpasser til bredden, 100 procent og valgfri procent', () => {
    const fitWidth = planPages(tall, setup({ scaling: 'width' }));
    expect(fitWidth.scale).toBeCloseTo(fitWidth.content.width / 500);
    expect(fitWidth.columns).toBe(1);
    expect(fitWidth.rows).toBeGreaterThan(1);
    expect(planPages(tall, setup({ scaling: 'actual' })).scale).toBe(PT_PER_PX);
    expect(planPages(tall, setup({ scaling: 'percent', percent: 50 })).scale).toBe(PT_PER_PX / 2);
  });

  it('fordeler på sider med overlapning, der dækker hele diagrammet', () => {
    const diagram = { width: 3000, height: 2000 };
    const plan = planPages(diagram, setup({ scaling: 'actual', orientation: 'portrait' }));
    expect(plan.pages).toHaveLength(plan.columns * plan.rows);
    expect(plan.columns).toBeGreaterThan(1);
    const [first, second] = plan.pages;
    const shared = must(first).source.x + must(first).source.width - must(second).source.x;
    expect(shared * plan.scale).toBeCloseTo(OVERLAP);
    const last = must(plan.pages.at(-1)).source;
    expect(last.x + last.width).toBeCloseTo(diagram.width);
    expect(last.y + last.height).toBeCloseTo(diagram.height);
  });

  it('holder plads til sidehoved, og til sidefod med numre når der er flere sider', () => {
    const one = planPages(tall, setup());
    const header = planPages(tall, setup({ header: ['name'] }));
    expect(header.content.y).toBeGreaterThan(one.content.y);
    const many = planPages(tall, setup({ scaling: 'percent', percent: 400 }));
    expect(many.content.height).toBeLessThan(
      planPages(tall, setup({ orientation: 'portrait' })).content.height,
    );
  });

  it('afviser margener uden plads og for mange sider', () => {
    const margins = { top: 100, right: 100, bottom: 100, left: 100 };
    expect(() => planPages(wide, setup({ margins }))).toThrow(PageSetupError);
    expect(() => planPages(wide, setup({ scaling: 'percent', percent: 1000 }))).toThrow(/pages/);
  });

  it('laver ikke en side for den tomme luft langs kanten, men gerne for indhold', () => {
    const setup = { ...DEFAULT_PAGE_SETUP, scaling: 'actual' as const, footer: [] };
    const { content, scale } = planPages({ width: 100, height: 100 }, setup);
    const full = { width: content.width / scale, height: content.height / scale };
    const rows = (extra: number) =>
      planPages({ width: full.width - 1, height: full.height + extra }, setup).rows;
    expect(rows(BLANK_EDGE)).toBe(1);
    expect(rows(BLANK_EDGE + 60)).toBe(2);
  });
});
