// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { RefObject } from 'react';
import { Canvas, type CanvasHandle, type ContextTarget } from './Canvas';
import { KeyHints } from './KeyHints';
import { LineLimitNotice } from './LineLimitNotice';
import { Notices } from './Notices';
import { ViewControls } from './ViewControls';

/** Hovedområdet under værktøjslinjen: lærredet med zoom, tastaturtip og beskeder. */
export function EditorStage({
  canvas,
  onContextMenu,
  refocus,
}: {
  canvas: RefObject<CanvasHandle | null>;
  onContextMenu: (target: ContextTarget) => void;
  refocus: () => void;
}) {
  return (
    <main className="dmx-stage">
      <Canvas ref={canvas} onContextMenu={onContextMenu} />
      <ViewControls canvas={canvas} refocus={refocus} />
      <KeyHints />
      <Notices />
      <LineLimitNotice />
    </main>
  );
}
