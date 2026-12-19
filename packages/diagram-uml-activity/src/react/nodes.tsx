// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { useStore } from '@xyflow/react';
import { cssFont } from '@schemawerk/core';
import { NodeTextEditor, type DiagramNodeProps } from '@schemawerk/editor';
import { ACTION_STYLE, activityNodeData, LANE_STYLE } from '../layout';
import { t } from '../messages';

function NameEditor(props: DiagramNodeProps & { readonly font: { size: number; weight: number } }) {
  const { node, layout, editing, font, onCommitText, onCancelEdit, onTabFromEdit } = props;
  if (!editing) return null;
  return (
    <div className="act-editor">
      <NodeTextEditor
        text={node.text}
        {...(editing.initialText !== undefined ? { initialText: editing.initialText } : {})}
        font={font}
        minWidth={Math.max(140, layout.width)}
        align="center"
        label={t('node.name')}
        onCommit={onCommitText}
        onCancel={onCancelEdit}
        onTab={onTabFromEdit}
      />
    </div>
  );
}

export function ActionNode(props: DiagramNodeProps) {
  const d = activityNodeData(props.layout);
  if (d.kind !== 'action') return null;
  return (
    <div
      className={props.selected ? 'act-action act-selected' : 'act-action'}
      data-kind="action"
      style={{ borderRadius: ACTION_STYLE.radius }}
    >
      <div style={{ font: cssFont(ACTION_STYLE.font), lineHeight: `${ACTION_STYLE.line}px` }}>
        {d.lines.map((l, i) => (
          <div key={i}>{l}</div>
        ))}
      </div>
      <NameEditor {...props} font={ACTION_STYLE.font} />
    </div>
  );
}

export function ControlNode(props: DiagramNodeProps) {
  const { layout, selected } = props;
  const d = activityNodeData(layout);
  const { width: w, height: h } = layout;
  const k = (w / 2) * 0.7;
  return (
    <div className={selected ? 'act-control act-selected' : 'act-control'} data-kind={d.kind}>
      <svg width={w} height={h} aria-hidden="true" className="act-shape">
        {d.kind === 'start' && <circle className="act-fill" cx={w / 2} cy={h / 2} r={w / 2} />}
        {d.kind === 'end' && (
          <>
            <circle className="act-ring" cx={w / 2} cy={h / 2} r={w / 2 - 0.7} />
            <circle className="act-fill" cx={w / 2} cy={h / 2} r={w / 2 - 5} />
          </>
        )}
        {d.kind === 'flow-end' && (
          <>
            <circle className="act-ring" cx={w / 2} cy={h / 2} r={w / 2 - 0.7} />
            <path
              className="act-cross"
              d={`M ${w / 2 - k} ${h / 2 - k} L ${w / 2 + k} ${h / 2 + k} M ${w / 2 + k} ${h / 2 - k} L ${w / 2 - k} ${h / 2 + k}`}
            />
          </>
        )}
        {d.kind === 'decision' && (
          <path
            className="act-ring"
            d={`M ${w / 2} 0.7 L ${w - 0.7} ${h / 2} L ${w / 2} ${h - 0.7} L 0.7 ${h / 2} Z`}
          />
        )}
        {d.kind === 'bar' && <rect className="act-fill" x={0} y={0} width={w} height={h} rx={2} />}
      </svg>
    </div>
  );
}

/** Svømmebane: kun titlen og kanterne kan klikkes; klik inde i banen går igennem. */
/**
 * Svømmebane: titlen flytter banen; kanterne trækkes for at gøre den bredere
 * (eller smallere igen, ned til indholdets bredde).
 */
function laneClass(props: DiagramNodeProps): string {
  const flags = [props.selected && 'act-lane-selected', props.dropTarget && 'act-lane-drop'];
  return ['act-lane', ...flags].filter(Boolean).join(' ');
}

export function LaneNode(props: DiagramNodeProps) {
  const d = activityNodeData(props.layout);
  const zoom = useStore((s) => s.transform[2]);
  // Forhåndsvisning under træk: hvor meget hver kant er flyttet (diagramkoordinater).
  const [drag, setDrag] = useState<{ left: number; right: number } | null>(null);
  const start = useRef<{ side: 'left' | 'right'; x: number } | null>(null);
  if (d.kind !== 'lane') return null;
  const { layout } = props;
  const slack = layout.width - d.minWidth;

  const delta = (side: 'left' | 'right', clientX: number) => {
    const begin = start.current;
    if (!begin) return { left: 0, right: 0 };
    const dx = (clientX - begin.x) / zoom;
    // Venstre kant mod højre og højre kant mod venstre gør banen smallere.
    return side === 'left'
      ? { left: Math.min(dx, slack), right: 0 }
      : { left: 0, right: Math.max(dx, -slack) };
  };
  const handle = (side: 'left' | 'right') => ({
    onPointerDown: (e: ReactPointerEvent) => {
      if (e.button !== 0) return;
      e.stopPropagation();
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      start.current = { side, x: e.clientX };
      setDrag({ left: 0, right: 0 });
    },
    onPointerMove: (e: ReactPointerEvent) => {
      if (start.current?.side === side) setDrag(delta(side, e.clientX));
    },
    onPointerUp: (e: ReactPointerEvent) => {
      if (start.current?.side !== side) return;
      const moved = delta(side, e.clientX);
      start.current = null;
      setDrag(null);
      if (moved.left === 0 && moved.right === 0) return;
      props.onResize({
        x: layout.x + moved.left,
        y: layout.y,
        width: layout.width - moved.left + moved.right,
        height: layout.height,
      });
    },
    onPointerCancel: () => {
      start.current = null;
      setDrag(null);
    },
  });
  return (
    <div
      className={laneClass(props)}
      data-kind="lane"
      style={drag ? { left: drag.left, right: -drag.right } : undefined}
    >
      <div
        className="act-lane-title dmx-hit"
        title={t('node.dragLane')}
        style={{ font: cssFont(LANE_STYLE.font), height: LANE_STYLE.title }}
      >
        {d.title}
      </div>
      <div
        className="act-lane-edge act-lane-edge-left dmx-hit nodrag"
        title={t('node.resizeLane')}
        data-resize="left"
        {...handle('left')}
      />
      <div
        className="act-lane-edge act-lane-edge-right dmx-hit nodrag"
        title={t('node.resizeLane')}
        data-resize="right"
        {...handle('right')}
      />
      {d.members === 0 && <div className="act-lane-empty">{t('node.laneEmpty')}</div>}
      <NameEditor {...props} font={LANE_STYLE.font} />
    </div>
  );
}
