// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { setNodeData } from '@schemawerk/core';
import { NoteDialog } from './NoteDialog';
import { t } from './messages';
import type { EditorStore } from './store';
import type { DialogSetters } from './useDialogs';

/** Noten på et element. Tom note fjerner den. Vises når et element er valgt til noten. */
export function NoteDialogHost({
  store,
  noteFor,
  set,
  refocus,
}: {
  readonly store: EditorStore;
  readonly noteFor: string | null;
  readonly set: DialogSetters;
  readonly refocus: () => void;
}) {
  if (noteFor === null) return null;
  return (
    <NoteDialog
      initial={String(store.getState().doc.nodes.find((n) => n.id === noteFor)?.data.note ?? '')}
      onSave={(text) => {
        const trimmed = text.trim() === '' ? undefined : text;
        store.getState().dispatch({
          command: setNodeData(noteFor, 'note', trimmed, t('note.command')),
        });
        set.setNoteFor(null);
        refocus();
      }}
      onClose={() => {
        set.setNoteFor(null);
        refocus();
      }}
    />
  );
}
