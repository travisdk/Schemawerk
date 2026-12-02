// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { normalizeIcons, normalizeMarkers, type DiagramDocument } from '@schemawerk/core';
import type { MenuItem } from './Menu';
import { selectedIds } from './selection';
import { t } from './messages';

export interface DecorMenuOps {
  open(): void;
  clear(): void;
}

interface DecorMenuState {
  readonly type: { readonly decor?: boolean };
  readonly doc: DiagramDocument;
  readonly selection: string | null;
  readonly multi: readonly string[];
}

/** Punkterne for ikoner og markører i elementmenuen (kun når diagramtypen har dem). */
export function decorMenuItems(state: DecorMenuState, ops: DecorMenuOps | undefined): MenuItem[] {
  if (!ops || !state.type.decor) return [];
  const withDecor = selectedIds(state).some((id) => {
    const node = state.doc.nodes.find((n) => n.id === id);
    return (
      normalizeIcons(node?.data.icons).length > 0 || normalizeMarkers(node?.data.markers).length > 0
    );
  });
  const items: MenuItem[] = [
    { id: 'icons', label: t('menu.icons'), icon: 'smile-plus', hint: 'Alt+I', onSelect: ops.open },
  ];
  if (withDecor)
    items.push({ id: 'clear-decor', label: t('menu.clearDecor'), onSelect: ops.clear });
  return items;
}
