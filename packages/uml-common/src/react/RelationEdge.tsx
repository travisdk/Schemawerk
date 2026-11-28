import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { EdgeLabelRenderer } from '@xyflow/react';
import type { DiagramEdgeProps } from '@diagrammix/editor';
import { DASH } from '../svg';
import type { EndShape, RelationGeometry, RelationLabels } from '../relations';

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

function Label({ text, x, y, small }: { text: string; x: number; y: number; small?: boolean }) {
  if (!text) return null;
  return (
    <text className={small ? 'uml-label uml-label-small' : 'uml-label'} x={x} y={y}>
      {text}
    </text>
  );
}

function LabelForm({
  geometry,
  onCommit,
  onCancel,
}: {
  geometry: RelationGeometry;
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
    form.current?.querySelector('input')?.focus();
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
            <span>Fra</span>
            <input
              aria-label="Multiplicitet ved kilden"
              value={sourceLabel}
              size={5}
              placeholder="1"
              onChange={(e) => setSourceLabel(e.target.value)}
            />
          </label>
        )}
        <label>
          <span>{geometry.labelCaption ?? 'Navn'}</span>
          <input
            aria-label={geometry.labelCaption ?? 'Relationens navn'}
            value={label}
            size={all ? 12 : 26}
            onChange={(e) => setLabel(e.target.value)}
          />
        </label>
        {all && (
          <label>
            <span>Til</span>
            <input
              aria-label="Multiplicitet ved målet"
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

/** Generisk UML-relation: lige linje, ender efter relationstypen og tekster. */
export function RelationEdge(props: DiagramEdgeProps) {
  const g = relationGeometry(props);
  const className = ['uml-relation', props.selected ? 'uml-selected' : '']
    .filter(Boolean)
    .join(' ');
  return (
    <g className={className} data-testid="relation" data-relation-id={props.edge.id}>
      <path className="uml-hit" d={g.linePath} />
      <path
        className="uml-line"
        d={g.linePath}
        strokeDasharray={g.line === 'dashed' ? DASH : undefined}
      />
      <Shape shape={g.sourceShape} />
      <Shape shape={g.targetShape} />
      {!props.editing && (
        <>
          <Label text={g.label} x={g.labelPoint.x} y={g.labelPoint.y} />
          <Label text={g.sourceLabel} x={g.sourceLabelPoint.x} y={g.sourceLabelPoint.y} small />
          <Label text={g.targetLabel} x={g.targetLabelPoint.x} y={g.targetLabelPoint.y} small />
        </>
      )}
      {props.editing && g.labels !== 'none' && (
        <LabelForm geometry={g} onCommit={props.onCommitText} onCancel={props.onCancelEdit} />
      )}
    </g>
  );
}
