// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useRef, useState } from 'react';
import type { Command, DiagramDocument } from '@schemawerk/core';
import { useEditorStore } from '../context';

let session = 0;

/** Udfører et felts kommando. Markeringen ændres ikke. */
export function useWrite() {
  const store = useEditorStore();
  return (make: (doc: DiagramDocument) => Command | null, merge?: string) => {
    const state = store.getState();
    const command = make(state.doc);
    if (command) state.dispatch({ command, ...(merge ? { merge } : {}) });
  };
}

/**
 * Et felt man skriver i: diagrammet opdateres for hvert tegn, men alt, indtil feltet forlades, er ét
 * fortryd-trin. Mens feltet har fokus, vises det skrevne (kommandoen må gerne trimme det).
 */
export function useDraft(value: string) {
  const [draft, setDraft] = useState<string | null>(null);
  const key = useRef('');
  const write = useWrite();
  return {
    value: draft ?? value,
    change(text: string, make: (doc: DiagramDocument) => Command | null) {
      setDraft(text);
      key.current ||= `panel-field-${++session}`;
      write(make, key.current);
    },
    end() {
      key.current = '';
      setDraft(null);
    },
  };
}
