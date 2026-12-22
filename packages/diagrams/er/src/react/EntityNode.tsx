// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { cssFont } from '@schemawerk/core';
import type { DiagramNodeProps } from '@schemawerk/editor';
import { useClickedField } from '@schemawerk/diagram-common/react';
import { ENTITY_STYLE, entityNodeData } from '../layout';
import { t } from '../messages';
import { AttributeRow } from './AttributeRow';
import { EntityForm } from './EntityForm';

/** Kant og polstring står i `ENTITY_STYLE`, så layoutet regner rækkernes plads ud fra de samme mål. */
const FRAME_STYLE = { borderWidth: ENTITY_STYLE.border };
const BODY_STYLE = { paddingTop: ENTITY_STYLE.bodyPadding };
const INDEX_STYLE = {
  height: ENTITY_STYLE.indexRow,
  padding: `0 ${ENTITY_STYLE.paddingX}px`,
  font: cssFont(ENTITY_STYLE.index),
};

/** En entitet: navnet øverst (med en advarsel uden primærnøgle), derefter attributterne. */
export function EntityNode(props: DiagramNodeProps) {
  const { node, layout, selected, editing, onCommitText, onCancelEdit } = props;
  const clicked = useClickedField();
  const d = entityNodeData(layout);
  const noKey = d.attributes.length > 0 && !d.attributes.some((a) => a.pk);
  const focus = clicked.recent();
  return (
    <div
      className={selected ? 'er-entity er-entity-selected' : 'er-entity'}
      style={FRAME_STYLE}
      onPointerDownCapture={clicked.onPointerDownCapture}
    >
      <div
        className="er-entity-header"
        data-focus="field:name"
        style={{ height: ENTITY_STYLE.headerHeight, font: cssFont(ENTITY_STYLE.name) }}
      >
        {d.name}
        {noKey && (
          <span
            className="er-entity-warning"
            title={t('node.noPrimaryKey')}
            role="img"
            aria-label={t('node.noPrimaryKey')}
          >
            !
          </span>
        )}
      </div>
      <div className="er-entity-body" data-focus="list:attributes" style={BODY_STYLE}>
        {d.attributes.map((a, i) => (
          <AttributeRow key={i} attribute={a} index={i} />
        ))}
      </div>
      {d.indexes.length > 0 && (
        <div className="er-entity-indexes" data-testid="er-indexes">
          {d.indexes.map((line, i) => (
            <div key={i} className="er-index" style={INDEX_STYLE}>
              {line}
            </div>
          ))}
        </div>
      )}
      {editing && (
        <EntityForm
          name={node.text}
          attributes={d.attributes}
          {...(focus ? { focus } : {})}
          {...(editing.initialText !== undefined ? { initialText: editing.initialText } : {})}
          minWidth={Math.max(320, layout.width + 12)}
          onCommit={onCommitText}
          onCancel={onCancelEdit}
        />
      )}
    </div>
  );
}
