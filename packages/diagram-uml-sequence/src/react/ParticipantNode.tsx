// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { NodeTextEditor, type DiagramNodeProps } from '@schemawerk/editor';
import { participantData, SEQ_STYLE } from '../layout';
import { t } from '../messages';
import { ParticipantHead } from './ParticipantHead';

/**
 * Deltager med livslinje. Noden fylder hele højden, men kun hovedet og en
 * smal stribe om livslinjen kan klikkes; resten lader klik gå til beskederne.
 */
export function ParticipantNode(props: DiagramNodeProps) {
  const { node, layout, selected, editing, onCommitText, onCancelEdit, onTabFromEdit } = props;
  const d = participantData(layout);
  const font = d.kind === 'participant' ? SEQ_STYLE.participantFont : SEQ_STYLE.actorFont;
  const cx = layout.width / 2;
  return (
    <div
      className={selected ? 'seq-participant seq-selected' : 'seq-participant'}
      data-kind={d.kind}
    >
      <div className="seq-header dmx-hit" style={{ height: d.headerHeight }}>
        <ParticipantHead data={d} width={layout.width} />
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
