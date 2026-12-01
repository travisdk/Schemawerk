// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useEffect } from 'react';
import { parseDocument } from '@schemawerk/core';
import type { PlatformServices } from './platform';
import { isDirty, type EditorStore } from './store';
import { errorText } from './errors';
import { t } from './messages';

/** Venter til en igangværende tekstredigering er slut, så den ikke afbrydes af en ændring udefra. */
function whenNotEditing(store: EditorStore): Promise<void> {
  if (!store.getState().editing) return Promise.resolve();
  return new Promise((resolve) => {
    const stop = store.subscribe((state) => {
      if (state.editing) return;
      stop();
      resolve();
    });
  });
}

/**
 * Indlæser en ændring af den åbne fil udefra (typisk en AI der redigerer via MCP-serveren).
 * Ugemte ændringer overskrives aldrig uden at spørge; afvises spørgsmålet, forbliver filen
 * som den er, indtil den ændres igen.
 */
export async function applyExternalText(
  store: EditorStore,
  platform: PlatformServices,
  text: string,
): Promise<void> {
  await whenNotEditing(store);
  const state = store.getState();
  const parsed = parseDocument(text, { registry: state.registry });
  if (!parsed.ok) {
    const message = parsed.errors.map((e) => e.message).join('; ');
    state.notify('error', t('notice.externalInvalid', { message }));
    return;
  }
  // Samme indhold som nu (fx en fil der blot er rørt): intet at indlæse.
  if (!isDirty({ doc: parsed.document, savedDoc: state.doc })) return;
  if (isDirty(state) && !(await platform.confirm(t('confirm.external')))) return;
  try {
    store.getState().applyExternal(parsed.document, t('command.external'));
    store.getState().notify('info', t('notice.externalUpdated'));
  } catch (error) {
    store.getState().notify('error', t('notice.externalInvalid', { message: errorText(error) }));
  }
}

/** Følger den åbne fil, hvis platformen kan det, og indlæser ændringer udefra. */
export function useExternalChanges(store: EditorStore, platform: PlatformServices): void {
  useEffect(() => {
    const { watchFile } = platform;
    if (!watchFile) return;
    let stop: (() => void) | null = null;
    let busy = false;
    let latest: string | null = null;
    const handle = async (text: string) => {
      latest = text;
      if (busy) return;
      busy = true;
      try {
        while (latest !== null) {
          const next = latest;
          latest = null;
          await applyExternalText(store, platform, next);
        }
      } finally {
        busy = false;
      }
    };
    const follow = (ref: unknown) => {
      stop?.();
      stop = ref === null ? null : watchFile.call(platform, ref, (text) => void handle(text));
    };
    follow(store.getState().fileRef);
    let current = store.getState().fileRef;
    const unsubscribe = store.subscribe((state) => {
      if (state.fileRef === current) return;
      current = state.fileRef;
      follow(current);
    });
    return () => {
      unsubscribe();
      stop?.();
    };
  }, [store, platform]);
}
