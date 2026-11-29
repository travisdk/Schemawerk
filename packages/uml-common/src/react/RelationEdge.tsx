// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { EdgeLabelRenderer } from '@xyflow/react';
import { Icon, type DiagramEdgeProps } from '@schemawerk/editor';
import type { Point } from '@schemawerk/core';
import { DASH } from '../svg';
import type { EndShape, RelationGeometry, RelationLabels } from '../relations';
import { t } from '../messages';

export function relationGeometry(props: DiagramEdgeProps): RelationGeometry {
  return props.edge.data as unknown as RelationGeometry;
}

/** Kanttekster sendes til diagramtypens editText som JSON. */
export function encodeRelationLabels(labels: RelationLabels): string {
  return JSON.stringify(labels);
}

function Shape({ shape }: { shape: EndShape }) {
  if (!shape.path) return null;
  return <path className={`uml-end uml-end-${shape.fill}`} d={shape.path} />;
}

/** Hvilken kanttekst der redigeres/får fokus. */
type LabelField = 'label' | 'source' | 'target';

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

function LabelForm({
  geometry,
  focus,
  onCommit,
  onCancel,
}: {
  geometry: RelationGeometry;
  focus: LabelField;
  onCommit(text: string): void;
  onCancel(): void;
}) {
  const [label, setLabel] = useState(geometry.label);
  const [sourceLabel, setSourceLabel] = useState(geometry.sourceLabel);
  const [targetLabel, setTargetLabel] = useState(geometry.targetLabel);
  const form = useRef<HTMLDivElement>(null);
  const done = useRef(false);
  const all = geometry.labels === 'all';

  useEffect(() => {
    const el =
      form.current?.querySelector<HTMLInputElement>(`input[data-field="${focus}"]`) ??
      form.current?.querySelector<HTMLInputElement>('input');
    el?.focus();
    el?.select();
    // Kun ved start.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const finish = (commit: boolean) => {
    if (done.current) return;
    done.current = true;
    if (commit) onCommit(JSON.stringify({ label, sourceLabel, targetLabel }));
    else onCancel();
  };

  const onKeyDown = (e: KeyboardEvent) => {
    e.stopPropagation();
    if (e.key === 'Enter') {
      e.preventDefault();
      finish(true);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      finish(false);
    }
  };

  return (
    <EdgeLabelRenderer>
      <div
        ref={form}
        className="uml-label-form nodrag nopan"
        style={{
          transform: `translate(-50%, -50%) translate(${geometry.labelPoint.x}px, ${geometry.labelPoint.y}px)`,
        }}
        onKeyDown={onKeyDown}
        onBlur={(e) => {
          if (!form.current?.contains(e.relatedTarget as Node | null)) finish(true);
        }}
        onPointerDown={(e) => e.stopPropagation()}
      >
        {all && (
          <label>
            <span>{t('relation.from')}</span>
            <input
              data-field="source"
              aria-label={t('relation.sourceMultiplicity')}
              value={sourceLabel}
              size={5}
              placeholder="1"
              onChange={(e) => setSourceLabel(e.target.value)}
            />
          </label>
        )}
        <label>
          <span>{geometry.labelCaption ?? t('relation.name')}</span>
          <input
            data-field="label"
            aria-label={geometry.labelCaption ?? t('relation.nameLabel')}
            value={label}
            size={all ? 12 : 26}
            onChange={(e) => setLabel(e.target.value)}
          />
        </label>
        {all && (
          <label>
            <span>{t('relation.to')}</span>
            <input
              data-field="target"
              aria-label={t('relation.targetMultiplicity')}
              value={targetLabel}
              size={5}
              placeholder="0..*"
              onChange={(e) => setTargetLabel(e.target.value)}
            />
          </label>
        )}
      </div>
    </EdgeLabelRenderer>
  );
}

const HIDE_DELAY = 300;

/** Placeringen af værktøjslinjen: midt på linjen, skubbet væk fra navneteksten. */
function toolbarPoint(g: RelationGeometry): Point {
  const mid = g.midPoint;
  const dx = mid.x - g.labelPoint.x;
  const dy = mid.y - g.labelPoint.y;
  const length = Math.hypot(dx, dy);
  if (length < 0.5) return { x: mid.x, y: mid.y - 30 };
  return { x: mid.x + (dx / length) * 30, y: mid.y + (dy / length) * 30 };
}

const at = (p: Point) => ({
  transform: `translate(-50%, -50%) translate(${p.x}px, ${p.y}px)`,
});

/**
 * Generisk UML-relation: lige linje, ender efter relationstypen og tekster.
 * Med musen over linjen vises en lille værktøjslinje (redigér/slet) og
 * pladser til manglende multipliciteter; tekster redigeres med ét klik.
 */
export function RelationEdge(props: DiagramEdgeProps) {
  const g = relationGeometry(props);
  const { editing, selected, onEdit, onDelete } = props;
  const [hovered, setHovered] = useState(false);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const focusField = useRef<LabelField>('label');
  const editable = g.labels !== 'none';
  const all = g.labels === 'all';

  useEffect(
    () => () => {
      if (hideTimer.current) clearTimeout(hideTimer.current);
    },
    [],
  );

  const enter = () => {
    if (hideTimer.current) clearTimeout(hideTimer.current);
    hideTimer.current = null;
    setHovered(true);
  };
  const leave = () => {
    if (hideTimer.current) clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => setHovered(false), HIDE_DELAY);
  };
  const edit = (field: LabelField) => {
    focusField.current = field;
    setHovered(false);
    onEdit();
  };
  const hover = { onMouseEnter: enter, onMouseLeave: leave };
  const showTools = (hovered || selected) && !editing;
  const keepFocus = (e: { preventDefault(): void; stopPropagation(): void }) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const className = ['uml-relation', selected ? 'uml-selected' : '', hovered ? 'uml-hovered' : '']
    .filter(Boolean)
    .join(' ');
  return (
    <g className={className} data-testid="relation" data-relation-id={props.edge.id} {...hover}>
      <path className="uml-hit" d={g.linePath} />
      <path
        className="uml-line"
        d={g.linePath}
        strokeDasharray={g.line === 'dashed' ? DASH : undefined}
      />
      <Shape shape={g.sourceShape} />
      <Shape shape={g.targetShape} />
      {!editing && (
        <>
          <Label
            text={g.label}
            point={g.labelPoint}
            {...(editable ? { onClick: () => edit('label') } : {})}
          />
          <Label
            text={g.sourceLabel}
            point={g.sourceLabelPoint}
            small
            {...(all ? { onClick: () => edit('source') } : {})}
          />
          <Label
            text={g.targetLabel}
            point={g.targetLabelPoint}
            small
            {...(all ? { onClick: () => edit('target') } : {})}
          />
        </>
      )}
      {editing && editable && (
        <LabelForm
          geometry={g}
          focus={focusField.current}
          onCommit={props.onCommitText}
          onCancel={props.onCancelEdit}
        />
      )}
      {showTools && (
        <EdgeLabelRenderer>
          <div
            className="uml-edge-tools nodrag nopan"
            role="toolbar"
            aria-label={t('relation.toolbar')}
            style={at(toolbarPoint(g))}
            {...hover}
            onPointerDown={(e) => e.stopPropagation()}
          >
            {editable && (
              <button
                type="button"
                className="uml-edge-tool"
                aria-label={all ? t('relation.editAll') : t('relation.editText')}
                title={
                  all ? t('relation.editAllTitle') : (g.labelCaption ?? t('relation.editText'))
                }
                onMouseDown={keepFocus}
                onClick={() => edit('label')}
              >
                <Icon name="pencil" size={15} />
              </button>
            )}
            <button
              type="button"
              className="uml-edge-tool uml-edge-tool-danger"
              aria-label={t('relation.delete')}
              title={t('relation.deleteTitle')}
              onMouseDown={keepFocus}
              onClick={() => {
                setHovered(false);
                onDelete();
              }}
            >
              <Icon name="trash" size={15} />
            </button>
          </div>
          {all &&
            (
              [
                ['source', g.sourceLabel, g.sourceLabelPoint, t('relation.sourceMultiplicity')],
                ['target', g.targetLabel, g.targetLabelPoint, t('relation.targetMultiplicity')],
              ] as const
            )
              .filter(([, text]) => !text)
              .map(([field, , point, label]) => (
                <button
                  key={field}
                  type="button"
                  className="uml-mult-slot nodrag nopan"
                  aria-label={t('relation.addLabel', { label: label.toLowerCase() })}
                  title={label}
                  style={at(point)}
                  {...hover}
                  onPointerDown={(e) => e.stopPropagation()}
                  onMouseDown={keepFocus}
                  onClick={() => edit(field)}
                >
                  <Icon name="plus" size={11} />
                </button>
              ))}
        </EdgeLabelRenderer>
      )}
    </g>
  );
}
