// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { cssFont } from '@schemawerk/core';
import type { DiagramNodeProps } from '@schemawerk/editor';
import { FieldForm, useClickedField } from '@schemawerk/uml-common/react';
import { formatStateText } from '../commands';
import { STATE_STYLE, stateNodeData } from '../layout';
import { t } from '../messages';

export function StateNode(props: DiagramNodeProps) {
  const { layout, selected, dropTarget, editing, onCommitText, onCancelEdit } = props;
  const clicked = useClickedField();
  const d = stateNodeData(layout);
  if (d.kind !== 'state') return null;
  const composite = d.header !== undefined;
  const classes = [
    'st-state',
    composite ? 'st-composite' : '',
    selected ? 'st-selected' : '',
    dropTarget ? 'st-drop' : '',
  ]
    .filter(Boolean)
    .join(' ');
  const header = (
    <>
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
    </>
  );
  const form = editing && (
    <FieldForm
      title={t('form.title')}
      fields={[{ id: 'name', label: t('form.name'), value: d.name, primary: true }]}
      lists={[
        {
          id: 'activities',
          label: t('form.activities'),
          itemLabel: t('form.activity'),
          items: d.activities,
          placeholder: t('form.activityPlaceholder'),
        },
      ]}
      {...(clicked.recent() ? { focus: clicked.recent() } : {})}
      {...(editing.initialText !== undefined ? { initialText: editing.initialText } : {})}
      minWidth={Math.max(240, (composite ? Math.min(layout.width, 360) : layout.width) + 12)}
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
  );
  if (composite) {
    // Rammen om indholdet: kun hovedet og kanten fanger klik, resten går igennem.
    return (
      <div
        className={classes}
        data-kind="state"
        data-composite="true"
        style={{ borderRadius: STATE_STYLE.radius }}
        onPointerDownCapture={clicked.onPointerDownCapture}
      >
        <div
          className="st-composite-header dmx-hit"
          title={t('node.dragComposite')}
          style={{ height: d.header }}
        >
          {header}
        </div>
        <div className="st-composite-edge st-composite-edge-left dmx-hit" />
        <div className="st-composite-edge st-composite-edge-right dmx-hit" />
        <div className="st-composite-edge st-composite-edge-bottom dmx-hit" />
        {form && <div className="st-composite-form">{form}</div>}
      </div>
    );
  }
  return (
    <div
      className={classes}
      data-kind="state"
      style={{ borderRadius: STATE_STYLE.radius }}
      onPointerDownCapture={clicked.onPointerDownCapture}
    >
      {header}
      {form}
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
