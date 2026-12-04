// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { MiniMap, useReactFlow } from '@xyflow/react';
import type { ColorChoice } from '@schemawerk/core';
import { useEditor } from './context';
import type { FlowNode } from './flow-elements';
import { currentTheme } from './export-actions';
import { t } from './messages';
import { choiceFor, minimapFill } from './minimap-visibility';
import { useMinimapSync } from './useMinimapSync';

/** Rammer (fx en systemgrænse eller en livslinjeramme) er kun en kontur, ikke en udfyldt flade. */
function isFrame(node: FlowNode): boolean {
  return node.className?.includes('dmx-pass-through') ?? false;
}

function fillOf(node: FlowNode, choices: readonly ColorChoice[] | undefined, dark: boolean) {
  if (isFrame(node)) return 'none';
  return minimapFill(choiceFor(node.data.layout.data.color, choices), dark);
}

/** Minikortet over diagrammet i hjørnet. Vises efter indstillingen; tegner noderne, ikke forbindelserne. */
export function DiagramMinimap() {
  const shown = useMinimapSync();
  const choices = useEditor((s) => s.type.colorChoices);
  const flow = useReactFlow();
  if (!shown) return null;
  const dark = currentTheme() === 'dark';
  // Et klik centrerer udsnittet på det klikkede punkt; et træk panorerer (håndteres af MiniMap selv).
  const center = (_event: unknown, point: { x: number; y: number }) =>
    void flow.setCenter(point.x, point.y, { zoom: flow.getZoom(), duration: 200 });
  return (
    <MiniMap<FlowNode>
      className="dmx-minimap"
      ariaLabel={t('minimap.label')}
      onClick={center}
      pannable
      zoomable
      nodeColor={(node) => fillOf(node, choices, dark)}
      nodeStrokeColor={(node) => (isFrame(node) ? 'var(--dmx-minimap-frame)' : 'none')}
      nodeClassName={(node) => node.className ?? ''}
    />
  );
}
