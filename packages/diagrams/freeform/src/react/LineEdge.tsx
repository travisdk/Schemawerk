// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { CSSProperties, PointerEvent } from 'react';
import type { Point } from '@schemawerk/core';
import type { DiagramEdgeProps } from '@schemawerk/editor';
import type { EndShape } from '@schemawerk/diagram-common';
import type { Appearance } from '../appearance';
import { LabelForm } from './LabelForm';
import { paintVars, strokeStyle } from './paint-vars';
import { useLabelDrag } from './useLabelDrag';

function End({ shape }: { shape: EndShape }) {
  if (!shape.path) return null;
  return <path className={`ff-end ff-end-${shape.fill}`} d={shape.path} />;
}

interface TextProps extends Pick<
  DiagramEdgeProps,
  'editing' | 'onEdit' | 'onCommitText' | 'onCancelEdit'
> {
  readonly label: string;
  readonly at: Point;
  readonly font: CSSProperties;
  readonly onDrag: (e: PointerEvent<SVGTextElement>) => void;
}

/** Teksten på linjen, eller feltet hvor den redigeres. */
function LineText({ label, at, font, onDrag, editing, ...edit }: TextProps) {
  if (editing)
    return (
      <LabelForm text={label} at={at} onCommit={edit.onCommitText} onCancel={edit.onCancelEdit} />
    );
  if (!label) return null;
  return (
    <text
      className="ff-line-label"
      x={at.x}
      y={at.y}
      textAnchor="middle"
      dominantBaseline="central"
      style={font}
      onPointerDown={onDrag}
      onDoubleClick={(e) => {
        e.stopPropagation();
        edit.onEdit();
      }}
    >
      {label}
    </text>
  );
}

/** En fri linje: sti med pilespidser, stregtype og tekst, som kan trækkes hen ad linjen. */
export function LineEdge(props: DiagramEdgeProps) {
  const { edge, selected } = props;
  const data = edge.data;
  const a = (data.appearance as Appearance | undefined) ?? {};
  const label = data.label as string;
  const drag = useLabelDrag(data.samples as readonly Point[], Boolean(label), props.onMoveLabel);
  const labelPoint = drag.at ?? (data.labelPoint as Point);
  const style: CSSProperties = {
    ...paintVars(a),
    ...(typeof a.opacity === 'number' ? { opacity: a.opacity } : {}),
  };
  const stroke = strokeStyle(a, data.dash);
  const font: CSSProperties = {
    fontSize: typeof a.fontSize === 'number' ? a.fontSize : 12,
    fontWeight: a.bold === true ? 700 : 400,
    fontStyle: a.italic === true ? 'italic' : 'normal',
  };
  return (
    <g
      className={[
        'ff-line-group',
        selected ? 'ff-selected' : '',
        a.stroke === undefined ? '' : 'ff-stroked',
      ]
        .filter(Boolean)
        .join(' ')}
      data-testid="free-line"
      data-line-id={edge.id}
      data-dash={data.dash as string}
      data-kind={data.kind as string}
      style={style}
    >
      <path className="ff-hit" d={data.path as string} />
      <path className="ff-stroke" d={data.path as string} style={stroke} />
      <g className="ff-ends" style={stroke}>
        <End shape={data.sourceShape as EndShape} />
        <End shape={data.targetShape as EndShape} />
      </g>
      <LineText {...props} label={label} at={labelPoint} font={font} onDrag={drag.start} />
    </g>
  );
}
