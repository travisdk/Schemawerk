// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { useStore } from '@xyflow/react';
import { cssFont, type FontSpec, type Rect } from '@schemawerk/core';
import { NodeTextEditor, type DiagramNodeProps } from '@schemawerk/editor';
import type { LaneAxis } from '../lanes';
import './lanes.css';

export interface LaneShellProps extends DiagramNodeProps {
  readonly axis: LaneAxis;
  readonly title: string;
  readonly members: number;
  /** Banens mindste bredde på tværs (uden den ekstra bredde, brugeren har trukket). */
  readonly minSize: number;
  readonly titleSize: number;
  readonly font: FontSpec;
  /** Ekstra klasse på titlen, så en type kan kende sine egne baner. */
  readonly titleClass?: string;
  readonly texts: {
    readonly drag: string;
    readonly resize: string;
    readonly empty: string;
    readonly name: string;
  };
}

type Side = 'start' | 'end';
const SIDE_NAMES = { columns: ['left', 'right'], rows: ['top', 'bottom'] } as const;

/** Banens nye firkant, når kanterne er flyttet `moved`. */
function resized(layout: Rect, rows: boolean, moved: { start: number; end: number }): Rect {
  const size = moved.end - moved.start;
  return rows
    ? { x: layout.x, y: layout.y + moved.start, width: layout.width, height: layout.height + size }
    : { x: layout.x + moved.start, y: layout.y, width: layout.width + size, height: layout.height };
}

/** Træk i en banes kant: forhåndsvisning under trækket, og den nye størrelse ved slip. */
function useEdgeDrag(props: LaneShellProps) {
  const zoom = useStore((s) => s.transform[2]);
  const [drag, setDrag] = useState<{ start: number; end: number } | null>(null);
  const begin = useRef<{ side: Side; at: number } | null>(null);
  const { layout, axis } = props;
  const rows = axis === 'rows';
  const slack = (rows ? layout.height : layout.width) - props.minSize;
  const delta = (side: Side, e: ReactPointerEvent) => {
    const from = begin.current;
    if (!from) return { start: 0, end: 0 };
    const d = ((rows ? e.clientY : e.clientX) - from.at) / zoom;
    // Den første kant indad og den anden kant indad gør begge banen smallere.
    return side === 'start'
      ? { start: Math.min(d, slack), end: 0 }
      : { start: 0, end: Math.max(d, -slack) };
  };
  const finish = () => {
    begin.current = null;
    setDrag(null);
  };
  const handle = (side: Side) => ({
    onPointerDown: (e: ReactPointerEvent) => {
      if (e.button !== 0) return;
      e.stopPropagation();
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      begin.current = { side, at: rows ? e.clientY : e.clientX };
      setDrag({ start: 0, end: 0 });
    },
    onPointerMove: (e: ReactPointerEvent) => {
      if (begin.current?.side === side) setDrag(delta(side, e));
    },
    onPointerUp: (e: ReactPointerEvent) => {
      if (begin.current?.side !== side) return;
      const moved = delta(side, e);
      finish();
      if (moved.start === 0 && moved.end === 0) return;
      props.onResize(resized(layout, rows, moved));
    },
    onPointerCancel: finish,
  });
  const preview: CSSProperties | undefined = drag
    ? rows
      ? { top: drag.start, bottom: -drag.end }
      : { left: drag.start, right: -drag.end }
    : undefined;
  return { handle, preview };
}

/** Banens navn under redigering. */
function LaneName(props: LaneShellProps) {
  const { node, layout, editing, font, texts } = props;
  if (!editing) return null;
  return (
    <div className="uml-lane-editor">
      <NodeTextEditor
        text={node.text}
        {...(editing.initialText !== undefined ? { initialText: editing.initialText } : {})}
        font={font}
        minWidth={Math.max(140, props.axis === 'rows' ? 140 : layout.width)}
        align="center"
        label={texts.name}
        onCommit={props.onCommitText}
        onCancel={props.onCancelEdit}
        onTab={props.onTabFromEdit}
      />
    </div>
  );
}

/**
 * Svømmebane: titlen flytter banen; kanterne trækkes for at gøre den bredere (eller smallere igen,
 * ned til indholdets bredde). Klik inde i banen går igennem.
 */
export function LaneShell(props: LaneShellProps) {
  const { axis, texts, titleSize, font } = props;
  const { handle, preview } = useEdgeDrag(props);
  const [first, second] = SIDE_NAMES[axis];
  const classes = [
    'uml-lane',
    axis === 'rows' && 'uml-lane-rows',
    props.selected && 'uml-lane-selected',
    props.dropTarget && 'uml-lane-drop',
  ];
  const band = axis === 'rows' ? { width: titleSize } : { height: titleSize };
  return (
    <div className={classes.filter(Boolean).join(' ')} data-kind="lane" style={preview}>
      <div
        className={['uml-lane-title', 'dmx-hit', props.titleClass].filter(Boolean).join(' ')}
        title={texts.drag}
        style={{ font: cssFont(font), ...band }}
      >
        <span>{props.title}</span>
      </div>
      <div
        className={`uml-lane-edge uml-lane-edge-${first} dmx-hit nodrag`}
        title={texts.resize}
        data-resize={first}
        {...handle('start')}
      />
      <div
        className={`uml-lane-edge uml-lane-edge-${second} dmx-hit nodrag`}
        title={texts.resize}
        data-resize={second}
        {...handle('end')}
      />
      {props.members === 0 && <div className="uml-lane-empty">{texts.empty}</div>}
      <LaneName {...props} />
    </div>
  );
}
