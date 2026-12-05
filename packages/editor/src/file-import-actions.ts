// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { TextImport } from '@schemawerk/core';
import { importBytes, importText } from './file-actions';
import {
  candidatesFor,
  chooseTextImporter,
  extensionOf,
  importableExtensions,
} from './file-import';
import { errorText } from './errors';
import { t } from './messages';
import type { BinaryFile, FileRef, PlatformServices } from './platform';
import type { EditorStore } from './store';
import type { DialogSetters } from './useDialogs';

/** Den import der venter på et valg i dialog: en liste af formater, eller et binært ark-valg. */
export type ImportFlow =
  | {
      readonly kind: 'choose';
      readonly candidates: readonly TextImport[];
      readonly text: string;
      readonly base: FileRef | null;
    }
  | { readonly kind: 'binary'; readonly importer: TextImport; readonly file: BinaryFile };

/**
 * Importerer en fil valgt i en filvælger. Formatet udledes af endelsen; kun når teksten ikke kan
 * afgøre formatet, åbnes en kort liste. Binære filer med flere ark får ark-valget.
 */
export async function importFromFile(
  store: EditorStore,
  platform: PlatformServices,
  set: Pick<DialogSetters, 'setImportFlow'>,
): Promise<boolean> {
  const state = store.getState();
  if (!platform.openBinaryFile) {
    state.notify('error', t('import.noFileApi'));
    return false;
  }
  const importers = state.registry.types.flatMap((type) => type.textImports ?? []);
  try {
    const file = await platform.openBinaryFile([
      { name: t('import.fileFilter'), extensions: importableExtensions(importers) },
    ]);
    if (!file) return false;
    const candidates = candidatesFor(importers, extensionOf(file.name));
    if (candidates.length === 0) {
      state.notify('error', t('import.unsupported', { name: file.name }));
      return false;
    }
    const binary = candidates.find((c) => c.binary);
    if (binary) return importBinary(store, platform, set, binary, file);
    const text = new TextDecoder().decode(file.bytes);
    const choice = chooseTextImporter(candidates, text);
    if (!choice) return false;
    const base = file.ref ?? null;
    if (choice.kind === 'one') return importText(store, platform, text, choice.importer.id, base);
    set.setImportFlow({ kind: 'choose', candidates: choice.candidates, text, base });
    return true;
  } catch (error) {
    state.notify('error', t('notice.importFailed', { message: errorText(error) }));
    return false;
  }
}

async function importBinary(
  store: EditorStore,
  platform: PlatformServices,
  set: Pick<DialogSetters, 'setImportFlow'>,
  importer: TextImport,
  file: BinaryFile,
): Promise<boolean> {
  if ((importer.sheets?.(file.bytes) ?? []).length > 1) {
    set.setImportFlow({ kind: 'binary', importer, file });
    return true;
  }
  return importBytes(store, platform, file.bytes, importer, 0);
}
