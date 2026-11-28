import { cssFont } from '@diagrammix/core';
import { NodeTextEditor, type DiagramNodeProps } from '@diagrammix/editor';
import { formatStateText } from '../commands';
import { STATE_STYLE, stateNodeData } from '../layout';

export function StateNode(props: DiagramNodeProps) {
  const { layout, selected, editing, onCommitText, onCancelEdit, onTabFromEdit } = props;
  const d = stateNodeData(layout);
  if (d.kind !== 'state') return null;
  const text = formatStateText({ name: d.name, activities: d.activities });
  return (
    <div
      className={selected ? 'st-state st-selected' : 'st-state'}
      data-kind="state"
      style={{ borderRadius: STATE_STYLE.radius }}
    >
      <div
        className="st-name"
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
          style={{
            font: cssFont(STATE_STYLE.activity),
            lineHeight: `${STATE_STYLE.activityLine}px`,
            padding: `2px ${STATE_STYLE.paddingX}px`,
          }}
        >
          {d.activities.map((a, i) => (
            <div key={i}>{a}</div>
          ))}
        </div>
      )}
      {editing && (
        <div className="st-editor">
          <NodeTextEditor
            text={text}
            {...(editing.initialText !== undefined ? { initialText: editing.initialText } : {})}
            multiline
            selectRange={[0, d.name.length]}
            label="Tilstand"
            font={STATE_STYLE.activity}
            minWidth={Math.max(200, layout.width)}
            onCommit={onCommitText}
            onCancel={onCancelEdit}
            onTab={onTabFromEdit}
          />
          <div className="uml-editor-help">
            Første linje: navn · derefter aktiviteter, fx «entry / tænd lys» · Ctrl+Enter gemmer
          </div>
        </div>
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
