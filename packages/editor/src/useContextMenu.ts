// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useCallback, useState, type RefObject } from 'react';
import type { CanvasHandle, ContextTarget } from './Canvas';
import { canvasMenuItems, elementMenuItems } from './context-menu-items';
import { clipboardEntry } from './clipboard';
import { copyElements, duplicateElements, pasteFromClipboard } from './clipboard-actions';
import { removeImage } from './image-insert';
import type { MenuItem } from './Menu';
import { t } from './messages';
import type { EditorStore } from './store';

export interface ContextMenuState {
  readonly x: number;
  readonly y: number;
  readonly label: string;
  readonly items: readonly MenuItem[];
}

export interface ContextMenuOptions {
  readonly store: EditorStore;
  readonly canvas: RefObject<CanvasHandle | null>;
  readonly supportsImages: boolean;
  readonly supportsNotes: boolean;
  /** Vælger elementet og åbner billedvælgeren. */
  readonly chooseImageFor: (id: string) => void;
  readonly editNote: (id: string) => void;
  /** Lukning: fokus tilbage til lærredet, medmindre menupunktet åbnede en dialog. */
  readonly refocus: () => void;
}

/** Højreklikmenuen (lærred og elementer) og menutasten; menuens punkter bygges af context-menu-items. */
export function useContextMenu(opts: ContextMenuOptions) {
  const { store, canvas, supportsImages, supportsNotes, chooseImageFor, editNote } = opts;
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);

  const closeContextMenu = useCallback(() => {
    setContextMenu(null);
    // Fokus tilbage til lærredet, medmindre menupunktet åbnede en dialog eller redigering.
    requestAnimationFrame(() => {
      // En ny menu kan være åbnet i mellemtiden (fx Esc og straks Shift+F10).
      if (document.querySelector('.dmx-context-menu')) return;
      const active = document.activeElement;
      if (active && active !== document.body && active.closest('.dmx-context-menu') === null)
        return;
      canvas.current?.focus();
    });
  }, [canvas]);

  /** Bygger og åbner højreklikmenuen for et element (den aktuelle markering) eller for lærredet. */
  const openContextMenu = useCallback(
    (target: ContextTarget) => {
      const state = store.getState();
      const clipboard = clipboardEntry();
      const canPaste = Boolean(clipboard && state.type.paste);
      const items =
        target.kind === 'pane'
          ? canvasMenuItems(state, target.point, {
              paste: (at) => pasteFromClipboard(store, at),
              canPaste,
              fit: () => canvas.current?.fit(),
            })
          : elementMenuItems(state, {
              startEdit: (id) => store.getState().startEdit(id),
              copy: (ids, cut) => copyElements(store, ids, cut),
              duplicate: (ids) => duplicateElements(store, ids),
              paste: () => pasteFromClipboard(store),
              canPaste,
              remove: (ids) => store.getState().deleteElements(ids, t('command.delete')),
              ...(supportsNotes ? { note: { edit: editNote } } : {}),
              ...(supportsImages
                ? {
                    image: {
                      choose: chooseImageFor,
                      remove: (id: string) => removeImage(store, id),
                      has: (id: string) =>
                        Boolean(store.getState().doc.nodes.find((n) => n.id === id)?.data.image),
                    },
                  }
                : {}),
            });
      if (items.length === 0) return;
      setContextMenu({
        x: target.clientX,
        y: target.clientY,
        label: target.kind === 'pane' ? t('menu.canvas') : t('menu.element'),
        items,
      });
    },
    [canvas, chooseImageFor, editNote, store, supportsImages, supportsNotes],
  );

  /** Menutasten eller Shift+F10: menuen for markeringen (eller lærredet). */
  const openContextMenuFromKeyboard = useCallback(() => {
    const state = store.getState();
    const id = state.selection;
    const at = id ? canvas.current?.clientPointOf(id) : null;
    if (id && at) {
      const center = canvas.current?.center();
      openContextMenu({
        kind: state.doc.edges.some((e) => e.id === id) ? 'edge' : 'node',
        id,
        clientX: at.x,
        clientY: at.y,
        point: center?.point ?? { x: 0, y: 0 },
      });
      return;
    }
    const center = canvas.current?.center();
    if (center)
      openContextMenu({
        kind: 'pane',
        id: null,
        clientX: center.client.x,
        clientY: center.client.y,
        point: center.point,
      });
  }, [canvas, openContextMenu, store]);

  return { contextMenu, closeContextMenu, openContextMenu, openContextMenuFromKeyboard };
}
