// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { Point } from '@schemawerk/core';
import { Icon, type DiagramEdgeProps } from '@schemawerk/editor';
import type { RelationGeometry } from '../relations';
import { t } from '../messages';
import type { useEdgeHover } from './useEdgeTools';

/** Hvilken kanttekst der redigeres/får fokus. */
export type LabelField = 'label' | 'source' | 'target';

/** Navnene på elementerne i hver ende (tomme, hvis de ikke findes). */
export interface EndNames {
  readonly source: string;
  readonly target: string;
}

export function endNames(props: DiagramEdgeProps): EndNames {
  const name = (id: string) => props.doc.nodes.find((n) => n.id === id)?.text.trim() ?? '';
  return { source: name(props.edge.source), target: name(props.edge.target) };
}

/** «Multiplicitet ved Order», ellers den generelle tekst for enden. */
export function endLabel(names: EndNames, end: 'source' | 'target'): string {
  return names[end]
    ? t('relation.multiplicityAt', { name: names[end] })
    : t(end === 'source' ? 'relation.sourceMultiplicity' : 'relation.targetMultiplicity');
}

export function MultField(props: {
  readonly end: 'source' | 'target';
  readonly names: EndNames;
  readonly value: string;
  readonly placeholder: string;
  onChange(value: string): void;
}) {
  const { end, names, value, placeholder, onChange } = props;
  const name = names[end];
  const fallback = t(end === 'source' ? 'relation.from' : 'relation.to');
  return (
    <label>
      <span>{name ? t('relation.at', { name }) : fallback}</span>
      <input
        data-field={end}
        aria-label={endLabel(names, end)}
        value={value}
        size={5}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}

export const at = (p: Point) => ({
  transform: `translate(-50%, -50%) translate(${p.x}px, ${p.y}px)`,
});

type Hover = ReturnType<typeof useEdgeHover>['hover'];

/** «+»-pladser ved de ender, der endnu ingen multiplicitet har. */
export function MultSlots(props: {
  readonly geometry: RelationGeometry;
  readonly names: EndNames;
  readonly hover: Hover;
  readonly keepFocus: (e: { preventDefault(): void; stopPropagation(): void }) => void;
  onEdit(field: LabelField): void;
}) {
  const { geometry: g, names, hover, keepFocus, onEdit } = props;
  const ends = [
    ['source', g.sourceLabel, g.sourceLabelPoint],
    ['target', g.targetLabel, g.targetLabelPoint],
  ] as const;
  return (
    <>
      {ends
        .filter(([, text]) => !text)
        .map(([field, , point]) => {
          const label = endLabel(names, field);
          return (
            <button
              key={field}
              type="button"
              className="uml-mult-slot nodrag nopan"
              aria-label={t('relation.addLabel', {
                label: label.charAt(0).toLowerCase() + label.slice(1),
              })}
              title={label}
              style={at(point)}
              {...hover}
              onPointerDown={(e) => e.stopPropagation()}
              onMouseDown={keepFocus}
              onClick={() => onEdit(field)}
            >
              <Icon name="plus" size={11} />
            </button>
          );
        })}
    </>
  );
}
