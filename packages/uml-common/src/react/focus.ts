// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useRef } from 'react';
import type { FormFocus } from './FieldForm';

/**
 * Husker hvilken del af en node der blev klikket på (elementer med
 * `data-focus="field:navn"`, `"list:attributes:2"` eller `"list:attributes"`),
 * så et dobbeltklik åbner formularen med fokus netop dér.
 */
export function useClickedField() {
  const last = useRef<{ focus: FormFocus; at: number } | null>(null);
  return {
    onPointerDownCapture(e: { target: EventTarget | null }) {
      const el = e.target instanceof Element ? e.target.closest('[data-focus]') : null;
      const spec = el?.getAttribute('data-focus');
      last.current = spec ? { focus: parseFocus(spec), at: Date.now() } : null;
    },
    /**
     * Fokus fra et nyligt klik (fx dobbeltklik på en linje), ellers undefined
     * (første felt). Rydder ikke, så StrictModes dobbelte initialisering ser det samme.
     */
    recent(): FormFocus | undefined {
      const value = last.current;
      return value && Date.now() - value.at < 1500 ? value.focus : undefined;
    },
  };
}

/** Fokus ud fra `data-focus`-tekst: `field:navn`, `list:navn`, `list:navn:2`, evt. med `:end` til sidst. */
export function parseFocus(spec: string): FormFocus {
  const parts = spec.split(':');
  const caret = parts.at(-1) === 'end' ? ({ caret: 'end' } as const) : {};
  const [kind, id = '', index] = caret.caret ? parts.slice(0, -1) : parts;
  if (kind === 'list')
    return index === undefined
      ? { list: id, ...caret }
      : { list: id, index: Number(index), ...caret };
  return { field: id, ...caret };
}
