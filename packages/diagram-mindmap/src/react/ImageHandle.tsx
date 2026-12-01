// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { useCanvasZoom, type DiagramNodeProps } from '@schemawerk/editor';
import { t } from '../messages';

/**
 * Hjørnehåndtaget der ændrer billedets størrelse. Træk i skærmkoordinater omregnes med lærredets zoom, og
 * først ved slip sendes det som ét ændringstrin (fortryd virker som én handling).
 */
export function ImageHandle({ layout, onResize }: Pick<DiagramNodeProps, 'layout' | 'onResize'>) {
  const zoom = useCanvasZoom();
  const start = useRef<number | null>(null);
  const [dx, setDx] = useState(0);
  const pending = (clientX: number) =>
    start.current === null ? 0 : (clientX - start.current) / zoom;

  return (
    <div
      className="mm-image-handle"
      title={t('node.resizeImage')}
      aria-label={t('node.resizeImage')}
      role="slider"
      aria-valuenow={Math.round(layout.width)}
      style={{ transform: `translate(${dx}px, 0)` }}
      onPointerDown={(e: ReactPointerEvent) => {
        if (e.button !== 0 || !onResize) return;
        e.stopPropagation();
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        start.current = e.clientX;
      }}
      onPointerMove={(e: ReactPointerEvent) => {
        if (start.current !== null) setDx(pending(e.clientX));
      }}
      onPointerUp={(e: ReactPointerEvent) => {
        if (start.current === null) return;
        const moved = pending(e.clientX);
        start.current = null;
        setDx(0);
        if (moved !== 0 && onResize)
          onResize({
            x: layout.x,
            y: layout.y,
            width: layout.width + moved,
            height: layout.height,
          });
      }}
      onPointerCancel={() => {
        start.current = null;
        setDx(0);
      }}
    />
  );
}
