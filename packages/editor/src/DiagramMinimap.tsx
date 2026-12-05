// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useMemo, useRef } from 'react';
import { Panel, useStore } from '@xyflow/react';
import { useEditor } from './context';
import { t } from './messages';
import { buildDrawing } from './minimap-drawing';
import { MINIMAP_SIZE, minimapFrame, visibleRect } from './minimap-frame';
import { MinimapDrawingView } from './MinimapDrawingView';
import { useMinimapPanZoom } from './useMinimapPanZoom';
import { useMinimapSync } from './useMinimapSync';
import { useSettledValue } from './useSettledValue';
import { useThemeName } from './useThemeName';

/** Så længe skal layoutet stå stille, før minikortet tegnes om. */
const SETTLE_MS = 150;

function MinimapPanel() {
  const type = useEditor((s) => s.type);
  // Under træk og skrivning ændres kun udsnittet; indholdet tegnes når layoutet er færdigt.
  const layout = useSettledValue(
    useEditor((s) => s.layout),
    SETTLE_MS,
  );
  const theme = useThemeName();
  const drawing = useMemo(() => buildDrawing(type, layout, theme), [type, layout, theme]);
  const transform = useStore((s) => s.transform);
  const width = useStore((s) => s.width);
  const height = useStore((s) => s.height);
  const view = visibleRect(transform, width, height);
  const { box, scale } = minimapFrame(layout.nodes.size > 0 ? layout.bounds : null, view);
  const svg = useRef<SVGSVGElement>(null);
  const onClick = useMinimapPanZoom(svg, scale);
  const outer = `M${box.x},${box.y}h${box.width}v${box.height}h${-box.width}z`;
  const hole = `M${view.x},${view.y}h${view.width}v${view.height}h${-view.width}z`;
  return (
    <Panel position="bottom-right" className="dmx-minimap">
      <svg
        ref={svg}
        width={MINIMAP_SIZE.width}
        height={MINIMAP_SIZE.height}
        viewBox={`${box.x} ${box.y} ${box.width} ${box.height}`}
        role="img"
        aria-label={t('minimap.label')}
        onClick={onClick}
      >
        <MinimapDrawingView drawing={drawing} />
        <path className="dmx-minimap-mask" d={`${outer}${hole}`} fillRule="evenodd" />
      </svg>
    </Panel>
  );
}

/** Minikortet over diagrammet i hjørnet, med forbindelserne. Vises efter indstillingen. */
export function DiagramMinimap() {
  return useMinimapSync() ? <MinimapPanel /> : null;
}
