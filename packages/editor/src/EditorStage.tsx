// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { RefObject } from 'react';
import { useEditor } from './context';
import { Canvas, type CanvasHandle, type ContextTarget } from './Canvas';
import { KeyHints } from './KeyHints';
import { LevelPath } from './LevelPath';
import { LineLimitNotice } from './LineLimitNotice';
import { Notices } from './Notices';
import { ViewControls } from './ViewControls';
import { SidePanel } from './panel/SidePanel';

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
  const hasPanel = useEditor((s) => Boolean(s.type.sidePanel));
  const name = useEditor((s) => s.type.displayName);
  const stage = (
    <main className="dmx-stage">
      <Canvas ref={canvas} onContextMenu={onContextMenu} />
      <LevelPath refocus={refocus} />
      <ViewControls canvas={canvas} refocus={refocus} />
      <KeyHints />
      <Notices />
      <LineLimitNotice />
    </main>
  );
  if (!hasPanel) return stage;
  return (
    <div className="dmx-stage-row">
      <SidePanel label={name} refocus={refocus} canvas={canvas} />
      {stage}
    </div>
  );
}
