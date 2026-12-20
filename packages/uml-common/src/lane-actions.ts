// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramAction, DiagramNode, EditorContext, Rect } from '@schemawerk/core';
import { laneExtra, type createLanes } from './lanes';
import { selectedNode } from './type-kit';

/** Hvor meget Bredere/Smallere ændrer en bane. */
const LANE_STEP = 40;

export interface LaneActionOptions {
  readonly lanes: ReturnType<typeof createLanes>;
  readonly laneType: string;
  readonly labels: {
    readonly wider: string;
    readonly narrower: string;
    readonly fit: string;
    readonly group: string;
  };
}

/** Banen med sin viste firkant, spejlet så den altid regnes som lodret. */
function target(ctx: EditorContext, laneType: string) {
  const node = selectedNode(ctx);
  if (node?.type !== laneType) return undefined;
  const shown = ctx.layout.nodes.get(node.id);
  return shown ? { node, shown } : undefined;
}

const slack = (node: DiagramNode) => laneExtra(node).left + laneExtra(node).right;

/** Ændrer banens bredde med `before` og `after` på tværs af banerne. */
function widen(
  options: LaneActionOptions,
  ctx: EditorContext,
  id: string,
  shown: Rect,
  before: number,
  after: number,
) {
  const rows = options.lanes.axis(ctx.doc) === 'rows';
  const bounds = rows
    ? { ...shown, y: shown.y + before, height: shown.height - before + after }
    : { ...shown, x: shown.x + before, width: shown.width - before + after };
  const command = options.lanes.resize(ctx.doc, id, bounds);
  return command ? { command } : null;
}

/** Højreklikpunkterne «Bredere», «Smallere» og «Tilpas bredden til indholdet» for en bane. */
export function laneSizeActions(options: LaneActionOptions): readonly DiagramAction[] {
  const { labels, laneType } = options;
  const step = (id: string, label: string, icon: string, sign: 1 | -1): DiagramAction => ({
    id,
    menu: 'element',
    label,
    icon,
    group: labels.group,
    isEnabled: (ctx) => {
      const found = target(ctx, laneType);
      return Boolean(found && (sign > 0 || slack(found.node) > 0));
    },
    run: (ctx) => {
      const found = target(ctx, laneType);
      if (!found) return null;
      const extra = laneExtra(found.node);
      // Smallere: først luften efter indholdet, så før.
      const fromEnd = sign > 0 ? LANE_STEP : -Math.min(LANE_STEP, extra.right);
      const fromStart = sign > 0 ? 0 : Math.min(LANE_STEP + fromEnd, extra.left);
      return widen(options, ctx, found.node.id, found.shown, fromStart, fromEnd);
    },
  });
  return [
    step('lane-wider', labels.wider, 'wider', 1),
    step('lane-narrower', labels.narrower, 'narrower', -1),
    {
      id: 'lane-fit',
      menu: 'element',
      label: labels.fit,
      icon: 'columns',
      group: labels.group,
      isEnabled: (ctx) => {
        const found = target(ctx, laneType);
        return Boolean(found && slack(found.node) > 0);
      },
      run: (ctx) => {
        const found = target(ctx, laneType);
        if (!found) return null;
        const extra = laneExtra(found.node);
        return widen(options, ctx, found.node.id, found.shown, extra.left, -extra.right);
      },
    },
  ];
}
