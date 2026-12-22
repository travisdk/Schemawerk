// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useRef, useState, type KeyboardEvent } from 'react';
import { cssFont } from '@schemawerk/core';
import { NodeTextEditor, type DiagramNodeProps } from '@schemawerk/editor';
import { COMPONENT_STYLE } from '../measure';
import { t } from '../messages';
import { descriptionOf } from '../model';
import { ZONE_STYLE } from '../zones';

export function ZoneEditor(props: DiagramNodeProps) {
  const { node, layout, editing, onCommitText, onCancelEdit, onTabFromEdit } = props;
  if (!editing) return null;
  return (
    <div className="arch-zone-editor">
      <NodeTextEditor
        text={node.text}
        {...(editing.initialText !== undefined ? { initialText: editing.initialText } : {})}
        font={ZONE_STYLE.font}
        minWidth={Math.min(220, layout.width - 16)}
        align="left"
        label={t('node.name')}
        onCommit={onCommitText}
        onCancel={onCancelEdit}
        onTab={onTabFromEdit}
      />
    </div>
  );
}

interface EditorKeys {
  commit(): void;
  cancel(): void;
  tab(): void;
}

/** Enter gemmer, Escape fortryder, Tab fra beskrivelsen giver diagramtypens Tab. */
const editorKeys = (actions: EditorKeys) => (e: KeyboardEvent<HTMLElement>) => {
  e.stopPropagation();
  if (e.nativeEvent.isComposing) return;
  const inName = e.target instanceof HTMLInputElement;
  if (e.key === 'Enter' && (inName || !e.shiftKey)) {
    e.preventDefault();
    actions.commit();
  } else if (e.key === 'Escape') {
    e.preventDefault();
    actions.cancel();
  } else if (e.key === 'Tab' && !inName && !e.shiftKey) {
    e.preventDefault();
    actions.tab();
  }
};

/** Navn og beskrivelse direkte i boksen: Enter gemmer, Tab går fra navn til beskrivelse. */
export function ElementEditor(props: DiagramNodeProps) {
  const { node, editing, onCommitText, onCancelEdit, onTabFromEdit } = props;
  const [name, setName] = useState(editing?.initialText ?? node.text);
  const [note, setNote] = useState(descriptionOf(node));
  const box = useRef<HTMLDivElement>(null);
  const done = useRef(false);
  // Altid to dele, så en tom beskrivelse slettes; uden linjeskift beholdes den (CLI og MCP).
  const value = () => `${name}\n${note}`;

  const finish = (action: () => void) => {
    if (done.current) return;
    done.current = true;
    action();
  };
  const onKeyDown = editorKeys({
    commit: () => finish(() => onCommitText(value())),
    cancel: () => finish(onCancelEdit),
    tab: () => finish(() => onTabFromEdit(value())),
  });

  return (
    <div
      ref={box}
      className="arch-editor nodrag nopan"
      onKeyDown={onKeyDown}
      onBlur={(e) => {
        if (!box.current?.contains(e.relatedTarget as Node | null))
          finish(() => onCommitText(value()));
      }}
      onPointerDown={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
    >
      <input
        className="dmx-text-input"
        aria-label={t('node.name')}
        value={name}
        spellCheck={false}
        autoFocus
        onFocus={(e) => (editing?.initialText === undefined ? e.target.select() : undefined)}
        style={{ font: cssFont(COMPONENT_STYLE.name) }}
        onChange={(e) => setName(e.target.value)}
      />
      <textarea
        className="dmx-text-input"
        aria-label={t('node.description')}
        placeholder={t('node.description')}
        value={note}
        rows={2}
        spellCheck={false}
        style={{ font: cssFont(COMPONENT_STYLE.note) }}
        onChange={(e) => setNote(e.target.value)}
      />
    </div>
  );
}
