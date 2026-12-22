// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { ViewportPortal } from '@xyflow/react';
import type { Point } from '@schemawerk/core';
import type { DiagramEdgeProps } from '@schemawerk/editor';
import type { PointerEvent as ReactPointerEvent, ReactNode } from 'react';
import type { RelationGeometry } from '../relations';
import { useLabelDrag } from './useLabelDrag';

function Label({
  text,
  point,
  small,
  onClick,
  onPointerDown,
}: {
  text: string;
  point: Point;
  small?: boolean;
  /** Ét klik på teksten åbner redigering af netop den. */
  onClick?(): void;
  /** Sat når teksten kan trækkes hen ad linjen. */
  onPointerDown?: ((event: ReactPointerEvent) => void) | undefined;
}) {
  if (!text) return null;
  const className = [
    'uml-label',
    small ? 'uml-label-small' : '',
    onClick ? 'uml-label-editable' : '',
  ]
    .filter(Boolean)
    .join(' ');
  return (
    <text
      className={className}
      x={point.x}
      y={point.y}
      onPointerDown={onPointerDown}
      onClick={
        onClick
          ? (e) => {
              e.stopPropagation();
              onClick();
            }
          : undefined
      }
    >
      {text}
    </text>
  );
}

/** Teksterne tegnes i et lag oven på elementerne, så de aldrig dækkes. */
function LabelLayer({ relation, children }: { relation: string; children: ReactNode }) {
  return (
    <ViewportPortal>
      <svg className="uml-label-layer" data-relation-labels={relation} width="1" height="1">
        {children}
      </svg>
    </ViewportPortal>
  );
}

/** En relations navn og endetekster. Et klik på en redigerbar tekst åbner netop dens felt. */
export function RelationLabels({
  edge,
  geometry: g,
  editable,
  all,
  onEdit,
}: {
  edge: Pick<DiagramEdgeProps, 'edge' | 'onMoveLabel'>;
  geometry: RelationGeometry;
  editable: boolean;
  /** Også enderne har tekster der kan redigeres. */
  all: boolean;
  onEdit(field: 'label' | 'source' | 'target'): void;
}) {
  const name = useLabelDrag(g, editable ? edge.onMoveLabel : undefined);
  return (
    <LabelLayer relation={edge.edge.id}>
      <Label
        text={g.label}
        point={name.point}
        onPointerDown={name.onPointerDown}
        {...(editable ? { onClick: () => onEdit('label') } : {})}
      />
      <Label
        text={g.sourceLabel}
        point={g.sourceLabelPoint}
        small
        {...(all ? { onClick: () => onEdit('source') } : {})}
      />
      <Label
        text={g.targetLabel}
        point={g.targetLabelPoint}
        small
        {...(all ? { onClick: () => onEdit('target') } : {})}
      />
    </LabelLayer>
  );
}
