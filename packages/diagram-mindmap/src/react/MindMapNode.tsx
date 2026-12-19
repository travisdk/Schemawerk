// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { CSSProperties } from 'react';
import { normalizeMarkers, type DiagramNode } from '@schemawerk/core';
import { NodeTextEditor, useAssetUrl, type DiagramNodeProps } from '@schemawerk/editor';
import { paletteColor } from '../constants';
import { mindMapNodeData } from '../layout';
import type { MindMapNodeData } from '../layout-types';
import { ImageHandle } from './ImageHandle';
import { NodeText } from './NodeText';
import { nodeClassName } from './node-class';
import { useHighlight } from './highlight';
import { t } from '../messages';

export function branchColorValue(colorId: string | null): string {
  const color = paletteColor(colorId);
  return color ? `light-dark(${color.light}, ${color.dark})` : 'var(--dmx-muted)';
}

/** Nodens billede over teksten; URL'en hentes fra dokumentets billeder. */
function NodeImage({ id, width, height }: { id: string; width: number; height: number }) {
  const url = useAssetUrl(id);
  if (!url) return null;
  return (
    <img className="mm-image" src={url} alt="" draggable={false} width={width} height={height} />
  );
}

/** Markørerne på noden som tilgængelig tekst (til skærmlæsere og tests). */
function markersOf(node: DiagramNode): string {
  return normalizeMarkers(node.data.markers).join(' ');
}

/** «3 underemner skjult (12 i alt)»: til tooltip og skærmlæser. */
function hiddenText(d: MindMapNodeData): string {
  return t('node.hiddenTopics', { count: d.hiddenDirect, total: d.hiddenCount });
}

export function MindMapNode(props: DiagramNodeProps) {
  const { node, layout, selected, editing, dropTarget, onCommitText, onCancelEdit, onTabFromEdit } =
    props;
  const d = mindMapNodeData(layout);
  const side = d.side ?? 'center';
  const highlight = useHighlight(normalizeMarkers(node.data.markers));

  return (
    <div
      className={nodeClassName(d, { selected, dropTarget: Boolean(dropTarget), highlight })}
      style={{ '--branch': branchColorValue(d.color) } as CSSProperties}
      data-variant={d.variant}
      data-collapsed={d.collapsed ? 'true' : undefined}
      data-markers={markersOf(node) || undefined}
    >
      {d.image && (
        <div className="mm-image-box" style={{ top: d.paddingY, height: d.image.height }}>
          <div className="mm-image-wrap" style={{ width: d.image.width, height: d.image.height }}>
            <NodeImage id={d.image.id} width={d.image.width} height={d.image.height} />
            {selected && <ImageHandle layout={layout} onResize={props.onResize} />}
          </div>
        </div>
      )}
      <NodeText d={d} side={side} />
      {d.note && <span className="mm-note" title={d.note} aria-label={t('node.note')} />}
      {d.collapsed && (
        <button
          type="button"
          className="mm-badge"
          title={hiddenText(d)}
          aria-label={hiddenText(d)}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            props.onAction('toggle-fold');
          }}
        >
          +{d.hiddenDirect}
        </button>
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
