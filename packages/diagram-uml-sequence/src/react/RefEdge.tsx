// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { EdgeLabelRenderer } from '@xyflow/react';
import { cssFont } from '@schemawerk/core';
import { Icon, type DiagramEdgeProps } from '@schemawerk/editor';
import { encodeRefForm } from '../commands';
import { refGeometry, SEQ_STYLE, type RefGeometry } from '../layout';
import { isParticipant } from '../structure';
import { fragmentTabPath } from '../svg';
import { t } from '../messages';

function RefForm({ props, geometry: g }: { props: DiagramEdgeProps; geometry: RefGeometry }) {
  const participants = props.doc.nodes.filter(isParticipant);
  const [label, setLabel] = useState(
    props.editing?.initialText !== undefined ? props.editing.initialText : g.label,
  );
  const [from, setFrom] = useState(props.edge.source);
  const [to, setTo] = useState(props.edge.target);
  const form = useRef<HTMLDivElement>(null);
  const done = useRef(false);

  useEffect(() => {
    const input = form.current?.querySelector('input');
    input?.focus();
    if (props.editing?.initialText === undefined) input?.select();
    // Kun ved start.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const finish = (commit: boolean) => {
    if (done.current) return;
    done.current = true;
    if (commit) props.onCommitText(encodeRefForm({ label, from, to }));
    else props.onCancelEdit();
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
  const choose = (value: string, onChange: (id: string) => void, aria: string) => (
    <select aria-label={aria} value={value} onChange={(e) => onChange(e.target.value)}>
      {participants.map((p) => (
        <option key={p.id} value={p.id}>
          {p.text}
        </option>
      ))}
    </select>
  );

  return (
    <EdgeLabelRenderer>
      <div
        ref={form}
        className="uml-label-form seq-ref-form nodrag nopan"
        style={{
          transform: `translate(-50%, -50%) translate(${g.x + g.width / 2}px, ${g.y + g.height / 2}px)`,
        }}
        onKeyDown={onKeyDown}
        onBlur={(e) => {
          if (!form.current?.contains(e.relatedTarget as Node | null)) finish(true);
        }}
        onPointerDown={(e) => e.stopPropagation()}
      >
        <label>
          <span>{t('ref.caption')}</span>
          <input
            aria-label={t('ref.nameLabel')}
            value={label}
            size={22}
            placeholder={t('ref.namePlaceholder')}
            onChange={(e) => setLabel(e.target.value)}
          />
        </label>
        <label>
          <span>{t('ref.from')}</span>
          {choose(from, setFrom, t('ref.coversFrom'))}
        </label>
        <label>
          <span>{t('ref.to')}</span>
          {choose(to, setTo, t('ref.coversTo'))}
        </label>
      </div>
    </EdgeLabelRenderer>
  );
}

/**
 * En ref-ramme: reference til et andet forløb hen over de dækkede
 * livslinjer. Klik markerer, dobbeltklik (eller blyanten) redigerer navn og
 * dækning.
 */
export function RefEdge(props: DiagramEdgeProps) {
  const g = refGeometry(props.edge);
  const [hovered, setHovered] = useState(false);
  if (!g) return null;
  const { selected, editing, onEdit, onDelete } = props;
  const showTools = (hovered || selected) && !editing;
  const keepFocus = (e: { preventDefault(): void; stopPropagation(): void }) => {
    e.preventDefault();
    e.stopPropagation();
  };
  return (
    <g
      className={selected ? 'seq-ref seq-ref-selected' : 'seq-ref'}
      data-testid="relation"
      data-relation-id={props.edge.id}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <rect className="seq-ref-box" x={g.x} y={g.y} width={g.width} height={g.height} rx={4} />
      <path className="seq-ref-tab" d={fragmentTabPath(g.x, g.y, g.tabWidth)} />
      <text
        className="seq-ref-tag"
        x={g.x + 8}
        y={g.y + SEQ_STYLE.tabHeight / 2}
        style={{ font: cssFont(SEQ_STYLE.frameFont) }}
      >
        ref
      </text>
      {!editing && (
        <text
          className="seq-ref-label"
          x={g.x + g.width / 2}
          y={g.y + g.height / 2 + 4}
          style={{ font: cssFont(SEQ_STYLE.participantFont) }}
        >
          {g.label}
        </text>
      )}
      {editing && <RefForm props={props} geometry={g} />}
      {showTools && (
        <EdgeLabelRenderer>
          <div
            className="uml-edge-tools nodrag nopan"
            role="toolbar"
            aria-label={t('ref.toolbar')}
            style={{
              transform: `translate(-100%, -50%) translate(${g.x + g.width - 6}px, ${g.y}px)`,
            }}
            onMouseEnter={() => setHovered(true)}
            onMouseLeave={() => setHovered(false)}
            onPointerDown={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className="uml-edge-tool"
              aria-label={t('ref.edit')}
              title={t('ref.editTitle')}
              onMouseDown={keepFocus}
              onClick={() => {
                setHovered(false);
                onEdit();
              }}
            >
              <Icon name="pencil" size={15} />
            </button>
            <button
              type="button"
              className="uml-edge-tool uml-edge-tool-danger"
              aria-label={t('ref.delete')}
              title={t('ref.deleteTitle')}
              onMouseDown={keepFocus}
              onClick={() => {
                setHovered(false);
                onDelete();
              }}
            >
              <Icon name="trash" size={15} />
            </button>
          </div>
        </EdgeLabelRenderer>
      )}
    </g>
  );
}
