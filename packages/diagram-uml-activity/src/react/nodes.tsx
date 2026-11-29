// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { cssFont } from '@diagrammix/core';
import { NodeTextEditor, type DiagramNodeProps } from '@diagrammix/editor';
import { ACTION_STYLE, activityNodeData, LANE_STYLE } from '../layout';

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
        label="Navn"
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
export function LaneNode(props: DiagramNodeProps) {
  const d = activityNodeData(props.layout);
  if (d.kind !== 'lane') return null;
  return (
    <div className={props.selected ? 'act-lane act-lane-selected' : 'act-lane'} data-kind="lane">
      <div
        className="act-lane-title dmx-hit"
        title="Træk for at flytte banen"
        style={{ font: cssFont(LANE_STYLE.font), height: LANE_STYLE.title }}
      >
        {d.title}
      </div>
      <div className="act-lane-edge act-lane-edge-left dmx-hit" />
      <div className="act-lane-edge act-lane-edge-right dmx-hit" />
      {d.members === 0 && <div className="act-lane-empty">Træk elementer herind</div>}
      <NameEditor {...props} font={LANE_STYLE.font} />
    </div>
  );
}
