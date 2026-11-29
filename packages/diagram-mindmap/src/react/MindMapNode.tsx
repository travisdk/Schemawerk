// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { CSSProperties } from 'react';
import { cssFont } from '@schemawerk/core';
import { NodeTextEditor, type DiagramNodeProps } from '@schemawerk/editor';
import { paletteColor } from '../constants';
import { mindMapNodeData } from '../layout';
import { t } from '../messages';

export function branchColorValue(colorId: string | null): string {
  const color = paletteColor(colorId);
  return color ? `light-dark(${color.light}, ${color.dark})` : 'var(--dmx-muted)';
}

export function MindMapNode(props: DiagramNodeProps) {
  const { node, layout, selected, editing, dropTarget, onCommitText, onCancelEdit, onTabFromEdit } =
    props;
  const d = mindMapNodeData(layout);
  const side = d.side ?? 'center';
  const textInset = {
    left: side === 'left' ? d.badgeWidth : 0,
    right: side === 'left' ? 0 : d.badgeWidth,
  };
  const className = [
    'mm-node',
    `mm-${d.variant}`,
    `mm-side-${side}`,
    selected ? 'mm-selected' : '',
    dropTarget ? 'mm-drop' : '',
    d.collapsed ? 'mm-collapsed' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div
      className={className}
      style={{ '--branch': branchColorValue(d.color) } as CSSProperties}
      data-variant={d.variant}
      data-collapsed={d.collapsed ? 'true' : undefined}
    >
      <div
        className="mm-text"
        style={{
          left: textInset.left,
          right: textInset.right,
          padding: `${d.paddingY}px ${d.paddingX}px`,
          font: cssFont(d.font),
          lineHeight: `${d.lineHeight}px`,
          textAlign: d.variant === 'leaf' ? 'left' : 'center',
        }}
      >
        {d.empty ? (
          <div className="mm-placeholder">…</div>
        ) : (
          d.lines.map((line, i) => (
            <div key={i} className="mm-line">
              {line}
            </div>
          ))
        )}
      </div>
      {d.collapsed && (
        <span
          className="mm-badge"
          title={t('node.hiddenTopics', { count: d.hiddenCount })}
          aria-label={t('node.hiddenTopics', { count: d.hiddenCount })}
        >
          {d.hiddenCount}
        </span>
      )}
      {editing && (
        <div
          className={`mm-editor mm-editor-${d.variant === 'leaf' ? (side === 'left' ? 'end' : 'start') : 'center'}`}
        >
          <NodeTextEditor
            text={node.text}
            {...(editing.initialText !== undefined ? { initialText: editing.initialText } : {})}
            font={d.font}
            minWidth={Math.max(80, layout.width)}
            align={d.variant === 'leaf' ? 'left' : 'center'}
            onCommit={onCommitText}
            onCancel={onCancelEdit}
            onTab={onTabFromEdit}
          />
        </div>
      )}
    </div>
  );
}
