// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { ViewportPortal } from '@xyflow/react';
import type { Point } from '@schemawerk/core';
import type { ReactNode } from 'react';
import type { RelationGeometry } from '../relations';

function Label({
  text,
  point,
  small,
  onClick,
}: {
  text: string;
  point: Point;
  small?: boolean;
  /** Ét klik på teksten åbner redigering af netop den. */
  onClick?(): void;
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
  relation,
  geometry: g,
  editable,
  all,
  onEdit,
}: {
  relation: string;
  geometry: RelationGeometry;
  editable: boolean;
  /** Også enderne har tekster der kan redigeres. */
  all: boolean;
  onEdit(field: 'label' | 'source' | 'target'): void;
}) {
  return (
    <LabelLayer relation={relation}>
      <Label
        text={g.label}
        point={g.labelPoint}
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
