// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useCallback, useEffect, useRef } from 'react';
import type { DragEvent } from 'react';
import type { PlatformServices } from './platform';
import type { EditorStore } from './store';
import { insertImage } from './image-insert';
import { t } from './messages';

/**
 * Billedhandlinger: vælg fra disken (knap og højreklik), indsæt fra udklipsholder
 * (i useKeyboardShortcuts.ts) og træk ind på en node.
 */
export function useImageActions(
  store: EditorStore,
  platform: PlatformServices,
  refocus: () => void,
  supportsImages: boolean,
) {
  const chooseImage = useCallback(async () => {
    const picked = await platform.openBinaryFile?.([
      { name: t('image.filter'), extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg'] },
    ]);
    if (picked)
      await insertImage(store, new Blob([picked.bytes as BlobPart]), store.getState().selection);
    refocus();
  }, [platform, refocus, store]);

  /** Indsæt-billede-handlingen i API'et (sat efter at chooseImage er oprettet). */
  const imageAction = useRef<() => void>(() => undefined);
  useEffect(() => {
    imageAction.current = () => void chooseImage();
  }, [chooseImage]);

  const onDragOver = useCallback(
    (e: DragEvent<HTMLElement>) => {
      if (supportsImages && [...e.dataTransfer.files].some((f) => f.type.startsWith('image/')))
        e.preventDefault();
    },
    [supportsImages],
  );

  const onDrop = useCallback(
    (e: DragEvent<HTMLElement>) => {
      if (!supportsImages) return;
      const file = [...e.dataTransfer.files].find((f) => f.type.startsWith('image/'));
      if (!file) return;
      e.preventDefault();
      // Slippes på en node, sættes billedet på den; ellers vises en besked.
      const target = (e.target as HTMLElement).closest?.('[data-node-id]');
      void insertImage(store, file, target?.getAttribute('data-node-id') ?? null);
    },
    [store, supportsImages],
  );

  return { chooseImage, imageAction, onDragOver, onDrop };
}
