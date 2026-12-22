// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { RelationLabels } from './RelationLabels';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { EdgeLabelRenderer } from '@xyflow/react';
import { Icon, type DiagramEdgeProps } from '@schemawerk/editor';
import { DASH } from '../svg';
import type { EndShape, RelationGeometry } from '../relations';
import { t } from '../messages';
import { useEdgeHover, useToolbarSpot } from './useEdgeTools';
import { endNames, MultField, MultSlots, type EndNames, type LabelField } from './RelationEnds';

export function relationGeometry(props: DiagramEdgeProps): RelationGeometry {
  return props.edge.data as unknown as RelationGeometry;
}

/** Feltet en handling beder om at få fokus (`source`, `target` eller `label`). */
const editFocus = (focus: string | undefined): LabelField | undefined =>
  focus === 'source' || focus === 'target' || focus === 'label' ? focus : undefined;

const focusFor = (editing: { readonly focus?: string } | null, fallback: LabelField): LabelField =>
  editFocus(editing?.focus) ?? fallback;

function Shape({ shape }: { shape: EndShape }) {
  if (!shape.path) return null;
  return <path className={`uml-end uml-end-${shape.fill}`} d={shape.path} />;
}

function LabelForm({
  geometry,
  names,
  focus,
  onCommit,
  onCancel,
}: {
  geometry: RelationGeometry;
  names: EndNames;
  focus: LabelField;
  onCommit(text: string): void;
  onCancel(): void;
}) {
  const [label, setLabel] = useState(geometry.label);
  const [sourceLabel, setSourceLabel] = useState(geometry.sourceLabel);
  const [targetLabel, setTargetLabel] = useState(geometry.targetLabel);
  // Formularen får den nærmeste plads, der ikke dækker klasserne eller andre tekster.
  const { ref: form, style: place } = useToolbarSpot(geometry, true);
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
        style={place}
        onKeyDown={onKeyDown}
        onBlur={(e) => {
          if (!form.current?.contains(e.relatedTarget as Node | null)) finish(true);
        }}
        onPointerDown={(e) => e.stopPropagation()}
      >
        {all && (
          <MultField
            end="source"
            names={names}
            value={sourceLabel}
            placeholder="1"
            onChange={setSourceLabel}
          />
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
          <MultField
            end="target"
            names={names}
            value={targetLabel}
            placeholder="0..*"
            onChange={setTargetLabel}
          />
        )}
      </div>
    </EdgeLabelRenderer>
  );
}

/**
 * Generisk UML-relation: lige linje, ender efter relationstypen og tekster.
 * Med musen over linjen vises en lille værktøjslinje (redigér/slet) og
 * pladser til manglende multipliciteter; tekster redigeres med ét klik.
 */
export function RelationEdge(props: DiagramEdgeProps) {
  const g = relationGeometry(props);
  const names = endNames(props);
  const { editing, selected, onEdit, onDelete } = props;
  const { hovered, setHovered, hover } = useEdgeHover();
  const focusField = useRef<LabelField>('label');
  const editable = g.labels !== 'none';
  const all = g.labels === 'all';
  const edit = (field: LabelField) => {
    focusField.current = field;
    setHovered(false);
    onEdit();
  };
  const showTools = (hovered || selected) && !editing;
  const spot = useToolbarSpot(g, showTools);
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
        <RelationLabels edge={props} geometry={g} editable={editable} all={all} onEdit={edit} />
      )}
      {editing && editable && (
        <LabelForm
          geometry={g}
          names={names}
          focus={focusFor(props.editing, focusField.current)}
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
            ref={spot.ref}
            style={spot.style}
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
          {all && (
            <MultSlots
              geometry={g}
              names={names}
              hover={hover}
              onEdit={edit}
              keepFocus={keepFocus}
            />
          )}
        </EdgeLabelRenderer>
      )}
    </g>
  );
}
