// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { CSSProperties } from 'react';
import type { Rect } from '@schemawerk/core';
import { IconGlyph, NodeTextEditor, type DiagramNodeProps } from '@schemawerk/editor';
import { shapeParts, type ShapeId } from '@schemawerk/shapes';
import { colorOf, colorPaint, type LaneAxis } from '@schemawerk/diagram-common';
import { LaneShell } from '@schemawerk/diagram-common/react';
import { LANE_STYLE, SHAPE_FONT } from '../constants';
import { ICON_GAP, ICON_SIZE, SHAPE_STYLE } from '../measure';
import { t } from '../messages';

/** Farverne for begge temaer; stilarket vælger dem, der gælder. */
function paintStyle(color: unknown): CSSProperties {
  const id = colorOf(color);
  if (!id) return {};
  const light = colorPaint(id, 'light');
  const dark = colorPaint(id, 'dark');
  return {
    '--fc-light-line': light.line,
    '--fc-light-fill': light.fill,
    '--fc-dark-line': dark.line,
    '--fc-dark-fill': dark.fill,
  } as CSSProperties;
}

/** Ikon og tekst midt i figurens tekstfelt, eller tekstfeltet under redigering. */
function Content(props: DiagramNodeProps) {
  const { layout, editing, node } = props;
  const lines = (layout.data.lines as readonly string[]) ?? [];
  const area = layout.data.textArea as Rect;
  const icon = layout.data.icon as string | null;
  if (editing)
    return (
      <div className="fc-editor">
        <NodeTextEditor
          text={node.text}
          {...(editing.initialText !== undefined ? { initialText: editing.initialText } : {})}
          font={SHAPE_FONT}
          minWidth={Math.max(120, area.width)}
          align="center"
          label={t('node.name')}
          onCommit={props.onCommitText}
          onCancel={props.onCancelEdit}
          onTab={props.onTabFromEdit}
        />
      </div>
    );
  return (
    <div
      className="fc-text"
      style={{ left: area.x, top: area.y, width: area.width, height: area.height }}
    >
      {icon && (
        <span
          className="fc-icon"
          data-icon={icon}
          style={{ height: ICON_SIZE, marginBottom: ICON_GAP }}
        >
          <IconGlyph icon={icon} size={ICON_SIZE} />
        </span>
      )}
      {lines.map((line, i) => (
        <div key={i} style={{ lineHeight: `${SHAPE_STYLE.lineHeight}px` }}>
          {line}
        </div>
      ))}
    </div>
  );
}

/** En figur: omridset som stier, og ikon og tekst inden for det. */
export function ShapeNode(props: DiagramNodeProps) {
  const { layout, selected } = props;
  const shape = layout.data.shape as ShapeId;
  const color = layout.data.color;
  return (
    <div
      className={selected ? 'fc-shape fc-selected' : 'fc-shape'}
      data-shape={shape}
      data-role={(layout.data.role as string | null) ?? undefined}
      data-color={(color as string | null) ?? undefined}
      style={paintStyle(color)}
    >
      <svg width={layout.width} height={layout.height} aria-hidden="true" className="fc-svg">
        {shapeParts(shape, layout.width, layout.height).map((part, i) => (
          <path key={i} d={part.d} className={part.fill ? 'fc-fill' : 'fc-line'} />
        ))}
      </svg>
      <Content {...props} />
      {Boolean(layout.data.lonely) && (
        <span
          className="fc-warning dmx-hit"
          role="img"
          aria-label={t('issue.decisionOutgoing')}
          title={t('issue.decisionOutgoing')}
        >
          !
        </span>
      )}
    </div>
  );
}

/** Svømmebane: den fælles banekomponent, lodret eller vandret efter forløbets retning. */
export function LaneNode(props: DiagramNodeProps) {
  const { data } = props.layout;
  return (
    <LaneShell
      {...props}
      axis={data.axis as LaneAxis}
      title={String(data.title)}
      members={Number(data.members)}
      minSize={Number(data.minSize)}
      titleSize={LANE_STYLE.title}
      font={LANE_STYLE.font}
      titleClass="fc-lane-title"
      texts={{
        drag: t('node.dragLane'),
        resize: t('node.resizeLane'),
        empty: t('node.laneEmpty'),
        name: t('node.laneName'),
      }}
    />
  );
}
