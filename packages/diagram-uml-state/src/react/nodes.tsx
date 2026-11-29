// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { cssFont } from '@diagrammix/core';
import type { DiagramNodeProps } from '@diagrammix/editor';
import { FieldForm, useClickedField } from '@diagrammix/uml-common/react';
import { formatStateText } from '../commands';
import { STATE_STYLE, stateNodeData } from '../layout';

export function StateNode(props: DiagramNodeProps) {
  const { layout, selected, editing, onCommitText, onCancelEdit } = props;
  const clicked = useClickedField();
  const d = stateNodeData(layout);
  if (d.kind !== 'state') return null;
  return (
    <div
      className={selected ? 'st-state st-selected' : 'st-state'}
      data-kind="state"
      style={{ borderRadius: STATE_STYLE.radius }}
      onPointerDownCapture={clicked.onPointerDownCapture}
    >
      <div
        className="st-name"
        data-focus="field:name"
        style={{
          font: cssFont(STATE_STYLE.name),
          lineHeight: `${STATE_STYLE.nameLine}px`,
          padding: `${STATE_STYLE.paddingY}px ${STATE_STYLE.paddingX}px`,
          ...(d.activities.length === 0 ? { height: '100%', paddingTop: 0, paddingBottom: 0 } : {}),
        }}
      >
        {d.name}
      </div>
      {d.activities.length > 0 && (
        <div
          className="st-activities"
          data-focus="list:activities"
          style={{
            font: cssFont(STATE_STYLE.activity),
            lineHeight: `${STATE_STYLE.activityLine}px`,
            padding: `2px ${STATE_STYLE.paddingX}px`,
          }}
        >
          {d.activities.map((a, i) => (
            <div key={i} data-focus={`list:activities:${i}`}>
              {a}
            </div>
          ))}
        </div>
      )}
      {editing && (
        <FieldForm
          title="Tilstand"
          fields={[{ id: 'name', label: 'Tilstandsnavn', value: d.name, primary: true }]}
          lists={[
            {
              id: 'activities',
              label: 'Aktiviteter',
              itemLabel: 'Aktivitet',
              items: d.activities,
              placeholder: 'entry / handling',
            },
          ]}
          {...(clicked.recent() ? { focus: clicked.recent() } : {})}
          {...(editing.initialText !== undefined ? { initialText: editing.initialText } : {})}
          minWidth={Math.max(240, layout.width + 12)}
          onCommit={(values) =>
            onCommitText(
              formatStateText({
                name: values.fields.name || d.name,
                activities: (values.lists.activities ?? []).filter((a) => !/^-{2,}$/.test(a)),
              }),
            )
          }
          onCancel={onCancelEdit}
        />
      )}
    </div>
  );
}

export function PseudoStateNode(props: DiagramNodeProps) {
  const { layout, selected } = props;
  const d = stateNodeData(layout);
  const { width: w, height: h } = layout;
  return (
    <div className={selected ? 'st-pseudo st-selected' : 'st-pseudo'} data-kind={d.kind}>
      <svg width={w} height={h} aria-hidden="true" className="st-pseudo-shape">
        {d.kind === 'initial' && <circle className="st-fill" cx={w / 2} cy={h / 2} r={w / 2} />}
        {d.kind === 'final' && (
          <>
            <circle className="st-ring" cx={w / 2} cy={h / 2} r={w / 2 - 0.7} />
            <circle className="st-fill" cx={w / 2} cy={h / 2} r={w / 2 - 5} />
          </>
        )}
        {d.kind === 'choice' && (
          <path
            className="st-ring"
            d={`M ${w / 2} 0.7 L ${w - 0.7} ${h / 2} L ${w / 2} ${h - 0.7} L 0.7 ${h / 2} Z`}
          />
        )}
      </svg>
    </div>
  );
}
