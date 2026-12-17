// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { cssFont } from '@schemawerk/core';
import { NodeTextEditor, type DiagramNodeProps } from '@schemawerk/editor';
import type { FrameData, PortData } from '../boundary';
import { elementData } from '../layout';
import { DFD_STYLE } from '../measure';
import { t } from '../messages';
import { elementShape } from '../shapes';

/** Proces, datalager eller ekstern enhed i den valgte notation; «!» viser en advarsel. */
export function ElementNode(props: DiagramNodeProps) {
  const { node, layout, selected, editing, onCommitText, onCancelEdit, onTabFromEdit } = props;
  const d = elementData(layout);
  const { width, height } = layout;
  const shape = elementShape(d, width, height);
  const warning = d.warnings.join(' ');
  return (
    <div
      className={selected ? 'dfd-element dfd-selected' : 'dfd-element'}
      data-kind={d.kind}
      data-notation={d.notation}
      data-decomposed={d.decomposed || undefined}
    >
      <svg width={width} height={height} aria-hidden="true">
        <path className="dfd-fill" d={shape.fill} />
        <path className="dfd-stroke" d={shape.stroke} />
        {shape.mark && <path className="dfd-stroke" data-copy-mark d={shape.mark} />}
        {shape.texts.map((line, i) =>
          editing && !line.number ? null : (
            <text
              key={i}
              className={line.number ? 'dfd-number' : 'dfd-name'}
              x={line.x}
              y={line.y}
              style={{ font: cssFont(line.number ? DFD_STYLE.number : DFD_STYLE.name) }}
            >
              {line.text}
            </text>
          ),
        )}
      </svg>
      {warning && (
        <span className="dfd-warning" title={warning} role="img" aria-label={warning}>
          !
        </span>
      )}
      {editing && (
        <NodeTextEditor
          text={node.text}
          {...(editing.initialText !== undefined ? { initialText: editing.initialText } : {})}
          font={DFD_STYLE.name}
          minWidth={width - 8}
          align="center"
          className="dfd-input"
          onCommit={onCommitText}
          onCancel={onCancelEdit}
          onTab={onTabFromEdit}
        />
      )}
    </div>
  );
}

/** Rammen om et underdiagram: den nedbrudte proces. Klik går igennem. */
export function FrameNode({ layout }: DiagramNodeProps) {
  const d = layout.data as unknown as FrameData;
  return (
    <div className="dfd-frame" aria-label={t('node.frame', { name: d.title })} role="group">
      <div className="dfd-frame-title">{d.title}</div>
    </div>
  );
}

/** En af forælderens strømme på rammens kant; herfra trækkes den ind til en delproces. */
export function PortNode({ layout, selected }: DiagramNodeProps) {
  const d = layout.data as unknown as PortData;
  const classes = ['dfd-port', d.missing ? 'dfd-port-missing' : '', selected ? 'dfd-selected' : ''];
  return (
    <div
      className={classes.filter(Boolean).join(' ')}
      data-kind="port"
      data-input={d.input}
      data-missing={d.missing || undefined}
    >
      <div className="dfd-port-name">{d.name}</div>
      <div className="dfd-port-other">{d.other}</div>
    </div>
  );
}
