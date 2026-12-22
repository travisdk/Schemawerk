// Copyright (c) 2026 Henrik Juhl. All rights reserved.
// En afledt relation: stiplet, uden redigering; markeret viser den, hvilke relationer den kommer fra.
import { EdgeLabelRenderer } from '@xyflow/react';
import { useEditor, useEditorStore, type DiagramEdgeProps } from '@schemawerk/editor';
import { RelationLabels, relationGeometry } from '@schemawerk/diagram-common/react';
import { DASH, type EndShape } from '@schemawerk/diagram-common';
import { derivedSources } from '../derived-sources';
import { t } from '../messages';

const Shape = ({ shape }: { shape: EndShape }) =>
  shape.path ? <path className={`uml-end uml-end-${shape.fill}`} d={shape.path} /> : null;

/** Panelet med de rigtige relationer; hver kan åbnes på det niveau, hvor den ligger. */
function Sources({ id, at }: { id: string; at: { x: number; y: number } }) {
  const store = useEditorStore();
  const doc = useEditor((s) => s.doc);
  const scope = useEditor((s) => s.scope);
  return (
    <EdgeLabelRenderer>
      <div
        className="c4-derived-panel nodrag nopan"
        role="dialog"
        aria-label={t('derived.title')}
        style={{ transform: `translate(-50%, 12px) translate(${at.x}px, ${at.y}px)` }}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
      >
        <strong>{t('derived.title')}</strong>
        <ul>
          {derivedSources(doc, scope, id).map((source) => (
            <li key={source.id}>
              <span>{source.text}</span>
              <button
                type="button"
                onClick={() =>
                  store.getState().dispatch({ scope: source.scope, select: source.id })
                }
              >
                {t('derived.open', { level: source.level })}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </EdgeLabelRenderer>
  );
}

export function DerivedEdge(props: DiagramEdgeProps) {
  const g = relationGeometry(props);
  const { selected, edge } = props;
  return (
    <g
      className={selected ? 'uml-relation uml-selected' : 'uml-relation'}
      data-testid="relation"
      data-relation-id={edge.id}
      data-derived="true"
    >
      <path className="uml-hit" d={g.linePath} />
      <path className="uml-line" d={g.linePath} strokeDasharray={DASH} />
      <Shape shape={g.sourceShape} />
      <Shape shape={g.targetShape} />
      <RelationLabels edge={props} geometry={g} editable={false} all={false} onEdit={() => {}} />
      {selected && <Sources id={edge.id} at={g.midPoint} />}
    </g>
  );
}
