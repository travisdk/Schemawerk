// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { CSSProperties } from 'react';
import type { Rect, NodeImage } from '@schemawerk/core';
import { AssetImage, IconGlyph, NodeTextEditor, type DiagramNodeProps } from '@schemawerk/editor';
import { shapeParts, type ShapeId } from '@schemawerk/shapes';
import type { Appearance } from '../appearance';
import { SHAPE_FONT } from '../constants';
import { ICON_GAP, ICON_SIZE } from '../measure';
import { t } from '../messages';
import { paintVars, strokeStyle } from './paint-vars';

const appearanceOf = (props: DiagramNodeProps): Appearance =>
  (props.layout.data.appearance as Appearance | undefined) ?? {};

/** Et diskret hængelås-mærke på låste elementer. */
function LockMark() {
  return (
    <svg
      className="ff-lock"
      width="12"
      height="12"
      viewBox="0 0 24 24"
      aria-label={t('node.locked')}
      role="img"
    >
      <rect x="5" y="11" width="14" height="10" rx="2" fill="currentColor" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" fill="none" stroke="currentColor" strokeWidth="2.4" />
    </svg>
  );
}

/** Billedet og ikonet over teksten. */
function Media({ image, icon }: { image: NodeImage | null; icon: string | null }) {
  return (
    <>
      {image && <AssetImage className="ff-image" {...image} />}
      {icon && (
        <span
          className="ff-icon"
          data-icon={icon}
          style={{ height: ICON_SIZE, marginBottom: ICON_GAP }}
        >
          <IconGlyph icon={icon} size={ICON_SIZE} />
        </span>
      )}
    </>
  );
}

/** Teksten (og et ikon over den) i figurens tekstfelt, justeret som valgt, eller tekstfeltet under redigering. */
function Content(props: DiagramNodeProps & { readonly a: Appearance }) {
  const { layout, editing, node, a } = props;
  const lines = (layout.data.lines as readonly string[]) ?? [];
  const area = layout.data.textArea as Rect;
  const icon = layout.data.icon as string | null;
  const image = layout.data.image as NodeImage | null;
  const size = typeof a.fontSize === 'number' ? a.fontSize : SHAPE_FONT.size;
  const font = { size, weight: a.bold === true ? 700 : 400 };
  if (editing)
    return (
      <div className="fc-editor ff-editor">
        <NodeTextEditor
          text={node.text}
          {...(editing.initialText !== undefined ? { initialText: editing.initialText } : {})}
          font={font}
          minWidth={Math.max(120, area.width)}
          align={a.align === 'left' ? 'left' : 'center'}
          label={t('node.text')}
          onCommit={props.onCommitText}
          onCancel={props.onCancelEdit}
          onTab={props.onTabFromEdit}
        />
      </div>
    );
  const justify = a.valign === 'top' ? 'flex-start' : a.valign === 'bottom' ? 'flex-end' : 'center';
  const align = a.align === 'left' ? 'flex-start' : a.align === 'right' ? 'flex-end' : 'center';
  const style: CSSProperties = {
    left: area.x,
    top: area.y,
    width: area.width,
    height: area.height,
    justifyContent: justify,
    alignItems: align,
    textAlign: a.align === 'left' || a.align === 'right' ? a.align : 'center',
    fontSize: size,
    fontWeight: font.weight,
    ...(a.italic === true ? { fontStyle: 'italic' } : {}),
  };
  const lineHeight = Math.round(size * 1.3);
  return (
    <div className="ff-text" style={style}>
      <Media image={image} icon={icon} />
      {lines.map((line, i) => (
        <div key={i} style={{ lineHeight: `${lineHeight}px` }}>
          {line}
        </div>
      ))}
    </div>
  );
}

/** En figur eller tekstboks: omridset som stier, og tekst og ikon inden for det. */
export function ShapeNode(props: DiagramNodeProps) {
  const { layout, selected } = props;
  const a = appearanceOf(props);
  const shape = layout.data.shape as ShapeId;
  const style: CSSProperties = {
    ...paintVars(a),
    ...(typeof a.opacity === 'number' ? { opacity: a.opacity } : {}),
  };
  const stroke = strokeStyle(a, a.dash);
  return (
    <div
      className={[
        'ff-shape',
        selected ? 'ff-selected' : '',
        a.fill === undefined ? '' : 'ff-filled',
        a.stroke === undefined ? '' : 'ff-stroked',
      ]
        .filter(Boolean)
        .join(' ')}
      data-shape={shape}
      data-locked={layout.data.locked ? 'true' : undefined}
      data-group={(layout.data.group as string | null) ?? undefined}
      style={style}
    >
      <svg width={layout.width} height={layout.height} aria-hidden="true" className="ff-svg">
        {shapeParts(shape, layout.width, layout.height).map((part, i) => (
          <path key={i} d={part.d} className={part.fill ? 'ff-fill' : 'ff-line'} style={stroke} />
        ))}
      </svg>
      <Content {...props} a={a} />
      {Boolean(layout.data.locked) && <LockMark />}
    </div>
  );
}

/** Et ikon som selvstændigt element, der kan skaleres. */
export function IconNode(props: DiagramNodeProps) {
  const { layout, selected } = props;
  const a = appearanceOf(props);
  const style: CSSProperties = {
    ...paintVars(a),
    ...(typeof a.opacity === 'number' ? { opacity: a.opacity } : {}),
  };
  return (
    <div
      className={[
        'ff-icon-node',
        selected ? 'ff-selected' : '',
        a.stroke === undefined ? '' : 'ff-stroked',
      ]
        .filter(Boolean)
        .join(' ')}
      data-icon={layout.data.icon as string}
      data-locked={layout.data.locked ? 'true' : undefined}
      data-group={(layout.data.group as string | null) ?? undefined}
      style={style}
    >
      <IconGlyph icon={layout.data.icon as string} size={layout.width} />
      {Boolean(layout.data.locked) && <LockMark />}
    </div>
  );
}

/** Et frit linjeende er usynligt: kun håndtaget på den markerede linje viser det. */
export function PointNode() {
  return <div className="ff-point" aria-hidden="true" />;
}
