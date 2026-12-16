// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { RefObject } from 'react';
import type { CanvasHandle, ContextTarget } from './Canvas';
import { canvasMenuItems, elementMenuItems } from './context-menu-items';
import { clipboardEntry } from './clipboard';
import { copyElements, duplicateElements, pasteFromClipboard } from './clipboard-actions';
import { removeImage } from './image-insert';
import { runDecor } from './decor-actions';
import { dropMenuItems } from './drop-new';
import type { MenuItem } from './Menu';
import { t } from './messages';
import type { ContextMenuOptions } from './useContextMenu';

/** Menuens punkter for et højreklik: lærredets (pane) eller elementets, med de handlinger der gælder nu. */
export function menuItemsFor(
  target: ContextTarget,
  opts: ContextMenuOptions,
  canvas: RefObject<CanvasHandle | null>,
): readonly MenuItem[] {
  const { store } = opts;
  const state = store.getState();
  const clipboard = clipboardEntry();
  const canPaste = Boolean(clipboard && state.type.paste);
  if (target.kind === 'drop') return dropMenuItems(state, target.id ?? '', target.point);
  if (target.kind === 'pane')
    return canvasMenuItems(state, target.point, {
      paste: (at) => pasteFromClipboard(store, at),
      canPaste,
      fit: () => canvas.current?.fit(),
    });
  return elementMenuItems(state, {
    startEdit: (id) => store.getState().startEdit(id),
    copy: (ids, cut) => copyElements(store, ids, cut),
    duplicate: (ids) => duplicateElements(store, ids),
    paste: () => pasteFromClipboard(store),
    canPaste,
    remove: (ids) => store.getState().deleteElements(ids, t('command.delete')),
    decor: {
      open: opts.openIconPicker,
      clear: () => runDecor(store, { kind: 'clearAll' }),
    },
    ...(opts.supportsNotes ? { note: { edit: opts.editNote } } : {}),
    ...(opts.supportsImages
      ? {
          image: {
            choose: opts.chooseImageFor,
            remove: (id: string) => removeImage(store, id),
            has: (id: string) =>
              Boolean(store.getState().doc.nodes.find((n) => n.id === id)?.data.image),
          },
        }
      : {}),
  });
}
