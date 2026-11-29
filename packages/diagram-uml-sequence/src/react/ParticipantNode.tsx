// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { cssFont } from '@schemawerk/core';
import { NodeTextEditor, type DiagramNodeProps } from '@schemawerk/editor';
import { participantData, SEQ_STYLE } from '../layout';
import { sequenceActorPath } from '../svg';
import { t } from '../messages';

/**
 * Deltager med livslinje. Noden fylder hele højden, men kun hovedet og en
 * smal stribe om livslinjen kan klikkes; resten lader klik gå til beskederne.
 */
export function ParticipantNode(props: DiagramNodeProps) {
  const { node, layout, selected, editing, onCommitText, onCancelEdit, onTabFromEdit } = props;
  const d = participantData(layout);
  const actor = d.kind === 'actor';
  const font = actor ? SEQ_STYLE.actorFont : SEQ_STYLE.participantFont;
  const cx = layout.width / 2;
  return (
    <div
      className={selected ? 'seq-participant seq-selected' : 'seq-participant'}
      data-kind={d.kind}
    >
      <div className="seq-header dmx-hit" style={{ height: d.headerHeight }}>
        {actor ? (
          <>
            <svg
              className="seq-figure"
              width={layout.width}
              height={SEQ_STYLE.actorFigure + 2}
              aria-hidden="true"
            >
              <circle cx={cx} cy={8} r={8} />
              <path d={sequenceActorPath(cx, 0)} />
            </svg>
            <div
              className="seq-name"
              style={{
                font: cssFont(font),
                lineHeight: `${SEQ_STYLE.line}px`,
                top: SEQ_STYLE.actorFigure + SEQ_STYLE.actorGap,
              }}
            >
              {d.lines.map((l, i) => (
                <div key={i}>{l}</div>
              ))}
            </div>
          </>
        ) : (
          <div
            className="seq-box"
            style={{ font: cssFont(font), lineHeight: `${SEQ_STYLE.line}px` }}
          >
            {d.lines.map((l, i) => (
              <div key={i}>{l}</div>
            ))}
          </div>
        )}
      </div>
      <div className="seq-lifeline dmx-hit" style={{ top: d.headerHeight }} />
      {d.bars.map((bar, i) => (
        <div
          key={i}
          className="seq-bar"
          style={{ left: cx + bar.x, top: bar.y, width: SEQ_STYLE.barWidth, height: bar.height }}
        />
      ))}
      {editing && (
        <div className="seq-editor">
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
      )}
    </div>
  );
}
