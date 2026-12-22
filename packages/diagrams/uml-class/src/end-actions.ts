// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  setEdgeData,
  type DiagramAction,
  type DiagramEdge,
  type EditorContext,
} from '@schemawerk/core';
import { RELATIONS } from './constants';
import { t } from './messages';

type End = 'source' | 'target';

const MULTIPLICITIES = ['1', '0..1', '0..*', '1..*'] as const;
const KEY: Record<End, 'sourceLabel' | 'targetLabel'> = {
  source: 'sourceLabel',
  target: 'targetLabel',
};

/** Den markerede relation, når dens ender har tekster (association, aggregering, komposition). */
function endedRelation(ctx: EditorContext): DiagramEdge | undefined {
  const edge = ctx.selection ? ctx.doc.edges.find((e) => e.id === ctx.selection) : undefined;
  const rules = edge ? (RELATIONS as Record<string, { labels: string }>)[edge.type] : undefined;
  return rules?.labels === 'all' ? edge : undefined;
}

/** Enden skrives som multiplicitet og (efter et mellemrum) rolle, fx `0..* ordrer`. */
export function splitEnd(label: unknown): { multiplicity: string; role: string } {
  const text = typeof label === 'string' ? label.trim() : '';
  const found = /^(0\.\.1|0\.\.\*|1\.\.\*|1|\*)(?:\s+(.*))?$/.exec(text);
  return found
    ? { multiplicity: found[1] ?? '', role: found[2] ?? '' }
    : { multiplicity: '', role: text };
}

const joinEnd = (multiplicity: string, role: string) =>
  [multiplicity, role].filter(Boolean).join(' ');

/** «Ved Order»: den klasse enden hører til, ellers enhedens generelle navn. */
function groupLabel(ctx: EditorContext, end: End): string {
  const edge = endedRelation(ctx);
  const id = edge && (end === 'source' ? edge.source : edge.target);
  const name = ctx.doc.nodes.find((n) => n.id === id)?.text;
  return name
    ? t('group.at', { name })
    : t(end === 'source' ? 'group.sourceEnd' : 'group.targetEnd');
}

function endActions(end: End): DiagramAction[] {
  const common = {
    menu: 'element' as const,
    group: t(end === 'source' ? 'group.sourceEnd' : 'group.targetEnd'),
    groupLabel: (ctx: EditorContext) => groupLabel(ctx, end),
    isEnabled: (ctx: EditorContext) => endedRelation(ctx) !== undefined,
  };
  const multiplicities = MULTIPLICITIES.map<DiagramAction>((value) => ({
    ...common,
    id: `multiplicity-${end}-${value}`,
    label: value,
    checked: (ctx) => splitEnd(endedRelation(ctx)?.data[KEY[end]]).multiplicity === value,
    run: (ctx) => {
      const edge = endedRelation(ctx);
      if (!edge) return null;
      const { multiplicity, role } = splitEnd(edge.data[KEY[end]]);
      const next = joinEnd(multiplicity === value ? '' : value, role);
      return { command: setEdgeData(edge.id, KEY[end], next, t('action.multiplicity')) };
    },
  }));
  const role: DiagramAction = {
    ...common,
    id: `role-${end}`,
    label: t('action.role'),
    checked: (ctx) => splitEnd(endedRelation(ctx)?.data[KEY[end]]).role !== '',
    run: (ctx) => {
      const edge = endedRelation(ctx);
      return edge ? { edit: { nodeId: edge.id, focus: end } } : null;
    },
  };
  return [...multiplicities, role];
}

/** Multiplicitet og rolle i hver ende af den markerede association, i menuer navngivet efter klasserne. */
export const endActionList: readonly DiagramAction[] = [
  ...endActions('source'),
  ...endActions('target'),
];
