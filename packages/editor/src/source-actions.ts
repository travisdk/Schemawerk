// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  serializeDocument,
  setCodeSourceCommand,
  withCodeSource,
  type DiagramDocument,
} from '@schemawerk/core';
import { t } from './messages';
import type { FileRef, PlatformServices, SaveRequest } from './platform';
import type { EditorStore } from './store';

/** Husker placeringen for et dokument; et lager der fejler må ikke vælte importen. */
export async function rememberSource(
  platform: PlatformServices,
  docId: string,
  location: unknown,
  file: FileRef | null,
): Promise<void> {
  if (location === undefined) return;
  await platform.sources?.remember(docId, location, file).catch(() => undefined);
}

/** Glemmer placeringen her og fjerner den relative sti fra dokumentet. */
export async function forgetSource(store: EditorStore, platform: PlatformServices): Promise<void> {
  const { doc, dispatch } = store.getState();
  await platform.sources?.forget(doc.id).catch(() => undefined);
  if (doc.metadata.codeSource)
    dispatch({ command: setCodeSourceCommand(undefined, t('command.forgetSource')) });
}

/**
 * Det der skal gemmes: kildestien afhænger af, hvor filen ender, så den sættes, når platformen
 * kender den (efter gem-dialogen). `written` er dokumentet, som det blev skrevet.
 */
export function documentToSave(platform: PlatformServices, doc: DiagramDocument) {
  const result: { written: DiagramDocument; textFor?: SaveRequest['textFor'] } = { written: doc };
  const savedAs = platform.sources?.savedAs?.bind(platform.sources);
  if (savedAs)
    result.textFor = async (ref) => {
      const codeSource = doc.metadata.codeSource;
      const known = { id: doc.id, ...(codeSource ? { codeSource } : {}) };
      const source = await savedAs(known, ref).catch(() => undefined);
      result.written = source === undefined ? doc : withCodeSource(doc, source ?? undefined);
      return serializeDocument(result.written);
    };
  return result;
}
