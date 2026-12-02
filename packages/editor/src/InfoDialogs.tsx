// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { AboutDialog, type AboutInfo } from './AboutDialog';
import { IconPickerDialog } from './IconPickerDialog';
import { NoteDialogHost } from './NoteDialogHost';
import { PreferencesDialog } from './PreferencesDialog';
import { savePreferences } from './preferences-save';
import type { EditorStore } from './store';
import type { DialogSetters, DialogState } from './useDialogs';

/** Ikonvælgeren, noter, om og indstillinger. Den åbne vises. */
export function InfoDialogs({
  store,
  about,
  state,
  set,
  refocus,
}: {
  readonly store: EditorStore;
  readonly about: AboutInfo;
  readonly state: DialogState;
  readonly set: DialogSetters;
  readonly refocus: () => void;
}) {
  const { noteFor, aboutOpen, prefsOpen, iconsOpen } = state;
  return (
    <>
      <NoteDialogHost store={store} noteFor={noteFor} set={set} refocus={refocus} />
      {iconsOpen && (
        <IconPickerDialog
          onClose={() => {
            set.setIconsOpen(false);
            refocus();
          }}
        />
      )}
      {aboutOpen && (
        <AboutDialog
          info={about}
          onClose={() => {
            set.setAboutOpen(false);
            refocus();
          }}
        />
      )}
      {prefsOpen && (
        <PreferencesDialog
          onSave={(next, language) =>
            savePreferences(store, next, language, () => set.setPrefsOpen(false), refocus)
          }
          onClose={() => {
            set.setPrefsOpen(false);
            refocus();
          }}
        />
      )}
    </>
  );
}
