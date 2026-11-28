import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { cssFont, type FontSpec } from '@diagrammix/core';
import { useEditor } from './context';

export interface NodeTextEditorProps {
  /** Teksten der redigeres. */
  readonly text: string;
  /** Sat når redigering startede ved at brugeren begyndte at skrive. */
  readonly initialText?: string;
  readonly font: FontSpec;
  readonly minWidth: number;
  readonly align?: 'left' | 'center';
  readonly className?: string;
  readonly style?: CSSProperties;
  onCommit(text: string): void;
  onCancel(): void;
  onTab(text: string): void;
}

/**
 * Indlejret tekstfelt til nodekomponenter. Enter bekræfter, Escape afbryder,
 * Tab bekræfter og lader diagramtypen håndtere Tab; fokus væk bekræfter.
 */
export function NodeTextEditor(props: NodeTextEditorProps) {
  const {
    text,
    initialText,
    font,
    minWidth,
    align = 'left',
    className,
    style,
    onCommit,
    onCancel,
    onTab,
  } = props;
  const measure = useEditor((s) => s.measure);
  const [value, setValue] = useState(initialText ?? text);
  const input = useRef<HTMLInputElement>(null);
  const done = useRef(false);

  useLayoutEffect(() => {
    const el = input.current;
    if (!el) return;
    el.focus({ preventScroll: true });
    if (initialText === undefined) el.select();
    else el.setSelectionRange(el.value.length, el.value.length);
  }, [initialText]);

  const finish = (action: () => void) => {
    if (done.current) return;
    done.current = true;
    action();
  };

  const width = Math.max(minWidth, Math.ceil(measure(value || ' ', font)) + 18);

  return (
    <input
      ref={input}
      className={className ? `dmx-text-input ${className}` : 'dmx-text-input'}
      aria-label="Emnetekst"
      value={value}
      spellCheck={false}
      style={{ font: cssFont(font), width, textAlign: align, ...style }}
      onChange={(e) => setValue(e.target.value)}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.nativeEvent.isComposing) return;
        if (e.key === 'Enter') {
          e.preventDefault();
          finish(() => onCommit(value));
        } else if (e.key === 'Escape') {
          e.preventDefault();
          finish(onCancel);
        } else if (e.key === 'Tab') {
          e.preventDefault();
          finish(() => onTab(value));
        }
      }}
      onBlur={() => finish(() => onCommit(value))}
      onPointerDown={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
    />
  );
}
