// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { cssFont } from '@schemawerk/core';
import { NodeTextEditor, type DiagramNodeProps } from '@schemawerk/editor';
import { NOTE_STYLE, umlNodeData } from '../layout';
import { t } from '../messages';

export function NoteNode(props: DiagramNodeProps) {
  const { node, layout, selected, editing, onCommitText, onCancelEdit, onTabFromEdit } = props;
  const d = umlNodeData(layout);
  if (d.kind !== 'note') return null;
  const f = NOTE_STYLE.fold;
  const { width: w, height: h } = layout;
  return (
    <div className={selected ? 'uml-note uml-note-selected' : 'uml-note'} data-kind="note">
      <svg className="uml-note-shape" width={w} height={h} aria-hidden="true">
        <path d={`M 0.6 0.6 H ${w - f} L ${w - 0.6} ${f} V ${h - 0.6} H 0.6 Z`} />
        <path className="uml-note-fold" d={`M ${w - f} 0.6 V ${f} H ${w - 0.6}`} />
      </svg>
      <div
        className="uml-note-text"
        style={{
          font: cssFont(NOTE_STYLE.font),
          lineHeight: `${NOTE_STYLE.line}px`,
          padding: NOTE_STYLE.padding,
        }}
      >
        {d.lines.map((line, i) => (
          <div key={i}>{line || ' '}</div>
        ))}
      </div>
      {editing && (
        <div className="uml-editor">
          <NodeTextEditor
            text={node.text}
            {...(editing.initialText !== undefined ? { initialText: editing.initialText } : {})}
            multiline
            selectRange={[0, node.text.length]}
            label={t('note.label')}
            font={NOTE_STYLE.font}
            minWidth={Math.max(200, layout.width)}
            onCommit={onCommitText}
            onCancel={onCancelEdit}
            onTab={onTabFromEdit}
          />
          <div className="uml-editor-help">{t('note.help')}</div>
        </div>
      )}
    </div>
  );
}
