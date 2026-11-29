// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { cssFont, type FontSpec } from '@schemawerk/core';
import { useEditor } from './context';
import { t } from './messages';

export interface NodeTextEditorProps {
  /** Teksten der redigeres. */
  readonly text: string;
  /** Sat når redigering startede ved at brugeren begyndte at skrive. */
  readonly initialText?: string;
  readonly font: FontSpec;
  readonly minWidth: number;
  readonly align?: 'left' | 'center';
  /** Flere linjer: Enter giver ny linje, Ctrl/Cmd+Enter gemmer. */
  readonly multiline?: boolean;
  /** Tekstområde der markeres ved start (ellers: alt for én linje, slutningen for flere). */
  readonly selectRange?: readonly [number, number];
  readonly label?: string;
  readonly className?: string;
  readonly style?: CSSProperties;
  onCommit(text: string): void;
  onCancel(): void;
  onTab(text: string): void;
}

/**
 * Indlejret tekstfelt til node- og kantkomponenter. Enter bekræfter (i
 * flerlinjetilstand Ctrl/Cmd+Enter), Escape afbryder, Tab bekræfter og lader
 * diagramtypen håndtere Tab; fokus væk bekræfter.
 */
export function NodeTextEditor(props: NodeTextEditorProps) {
  const {
    text,
    initialText,
    font,
    minWidth,
    align = 'left',
    multiline = false,
    selectRange,
    label = multiline ? t('text.elementLabel') : t('text.topicLabel'),
    className,
    style,
    onCommit,
    onCancel,
    onTab,
  } = props;
  const measure = useEditor((s) => s.measure);
  const [value, setValue] = useState(initialText ?? text);
  const field = useRef<HTMLInputElement & HTMLTextAreaElement>(null);
  const done = useRef(false);

  useLayoutEffect(() => {
    const el = field.current;
    if (!el) return;
    el.focus({ preventScroll: true });
    if (selectRange && initialText === undefined)
      el.setSelectionRange(selectRange[0], selectRange[1]);
    else if (initialText === undefined && !multiline) el.select();
    else el.setSelectionRange(el.value.length, el.value.length);
    // Kun ved start af redigeringen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const finish = (action: () => void) => {
    if (done.current) return;
    done.current = true;
    action();
  };

  const lines = value.split('\n');
  const widest = Math.max(...lines.map((l) => Math.ceil(measure(l || ' ', font))));
  const width = Math.max(minWidth, widest + 18);
  const lineHeight = Math.round(font.size * 1.45);

  const onKeyDown = (e: KeyboardEvent) => {
    e.stopPropagation();
    if (e.nativeEvent.isComposing) return;
    if (e.key === 'Enter' && (!multiline || e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      finish(() => onCommit(value));
    } else if (e.key === 'Escape') {
      e.preventDefault();
      finish(onCancel);
    } else if (e.key === 'Tab') {
      e.preventDefault();
      finish(() => onTab(value));
    }
  };

  const common = {
    ref: field,
    className: className ? `dmx-text-input ${className}` : 'dmx-text-input',
    'aria-label': label,
    value,
    spellCheck: false,
    onKeyDown,
    onBlur: () => finish(() => onCommit(value)),
    onPointerDown: (e: { stopPropagation(): void }) => e.stopPropagation(),
    onDoubleClick: (e: { stopPropagation(): void }) => e.stopPropagation(),
  };

  return multiline ? (
    <textarea
      {...common}
      rows={lines.length}
      style={{
        font: cssFont(font),
        lineHeight: `${lineHeight}px`,
        width,
        height: lines.length * lineHeight + 10,
        textAlign: align,
        resize: 'none',
        overflow: 'hidden',
        whiteSpace: 'pre',
        ...style,
      }}
      onChange={(e) => setValue(e.target.value)}
    />
  ) : (
    <input
      {...common}
      style={{ font: cssFont(font), width, textAlign: align, ...style }}
      onChange={(e) => setValue(e.target.value)}
    />
  );
}
