// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { NodeTextEditor, type DiagramNodeProps } from '@schemawerk/editor';
import { shapeParts, type ShapeId } from '@schemawerk/shapes';
import { SHAPE_FONT } from '../constants';
import { t } from '../messages';

/** En figur: omridset tegnet som stier, og teksten i tekstfeltet. Under redigering vises tekstfeltet. */
export function ShapeNode(props: DiagramNodeProps) {
  const { layout, selected, editing, node, onCommitText, onCancelEdit, onTabFromEdit } = props;
  const shape = layout.data.shape as ShapeId;
  const role = layout.data.role as string | null;
  const lines = (layout.data.lines as readonly string[]) ?? [];
  const area = layout.data.textArea as { x: number; y: number; width: number; height: number };
  const className = selected ? 'fc-shape fc-selected' : 'fc-shape';
  return (
    <div className={className} data-shape={shape} data-role={role ?? undefined}>
      <svg width={layout.width} height={layout.height} aria-hidden="true" className="fc-svg">
        {shapeParts(shape, layout.width, layout.height).map((part, i) => (
          <path key={i} d={part.d} className={part.fill ? 'fc-fill' : 'fc-line'} />
        ))}
      </svg>
      {editing ? (
        <NodeTextEditor
          text={node.text}
          {...(editing.initialText !== undefined ? { initialText: editing.initialText } : {})}
          font={SHAPE_FONT}
          minWidth={Math.max(120, area.width)}
          align="center"
          label={t('node.name')}
          onCommit={onCommitText}
          onCancel={onCancelEdit}
          onTab={onTabFromEdit}
        />
      ) : (
        <div
          className="fc-text"
          style={{ left: area.x, top: area.y, width: area.width, height: area.height }}
        >
          {lines.map((line, i) => (
            <div key={i}>{line}</div>
          ))}
        </div>
      )}
    </div>
  );
}
