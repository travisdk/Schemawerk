// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { CSSProperties } from 'react';
import { useCanvasZoom } from './canvas-zoom';
import { useEditor } from './context';
import { t } from './messages';
import { useResizeDrag } from './useResizeDrag';

/** Håndtagene: hvilke kanter de flytter. */
const HANDLES = [
  { id: 'nw', edges: { left: true, top: true } },
  { id: 'n', edges: { top: true } },
  { id: 'ne', edges: { right: true, top: true } },
  { id: 'e', edges: { right: true } },
  { id: 'se', edges: { right: true, bottom: true } },
  { id: 's', edges: { bottom: true } },
  { id: 'sw', edges: { left: true, bottom: true } },
  { id: 'w', edges: { left: true } },
] as const;

/** Skaleringshåndtag på den ene valgte node, når typen tillader det. */
export function ResizeHandles({ id }: { id: string }) {
  const rules = useEditor((s) => s.type.resizeHandles?.(s.doc, id)?.axes ?? null);
  const single = useEditor((s) => s.selection === id && s.multi.length === 0 && !s.editing);
  const zoom = useCanvasZoom();
  const start = useResizeDrag(id);
  if (!rules || !single) return null;
  const shown = rules === 'width' ? HANDLES.filter((h) => h.id === 'e' || h.id === 'w') : HANDLES;
  return (
    <div className="dmx-resize" style={{ '--dmx-unzoom': 1 / zoom } as CSSProperties}>
      {shown.map((handle) => (
        <div
          key={handle.id}
          className={`dmx-resize-handle dmx-resize-${handle.id} nodrag nopan`}
          data-resize={handle.id}
          title={t('node.resize')}
          onPointerDown={(e) => start(e, handle.edges)}
          onClick={(e) => e.stopPropagation()}
          onDoubleClick={(e) => e.stopPropagation()}
        />
      ))}
    </div>
  );
}
