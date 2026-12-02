// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { EditorContext } from '@schemawerk/core';
import type { MenuItem } from './Menu';
import { t } from './messages';
import type { EditorActions, EditorState } from './store';

/** Relationstype og linjeføring for en markeret relation (kun for diagramtyper der har dem). */
export function relationMenuItems(
  state: EditorState & EditorActions,
  ctx: EditorContext,
): MenuItem[] {
  const items: MenuItem[] = [];
  const kinds = state.type.connectionKinds;
  const setKind = state.type.setConnectionKind?.bind(state.type);
  if (kinds && kinds.length > 1 && setKind) {
    const current = state.type.selectedConnectionKind?.(ctx) ?? null;
    items.push(
      ...kinds
        .filter((kind) => setKind(ctx, kind.id) !== null || kind.id === current)
        .map((kind, i) => ({
          id: `kind:${kind.id}`,
          label: kind.label,
          checked: kind.id === current,
          ...(i === 0 ? { section: t('menu.relationType') } : {}),
          onSelect: () => {
            state.setConnectionKind(kind.id);
            state.dispatch(setKind(ctx, kind.id));
          },
        })),
    );
  }
  const lineStyles = state.type.lineStyles;
  const setLine = state.type.setLineStyle?.bind(state.type);
  if (lineStyles && setLine) {
    const current = state.type.currentLineStyle?.(ctx) ?? null;
    items.push(
      ...lineStyles.map((option, i) => ({
        id: `line:${option.id}`,
        label: option.label,
        checked: option.id === current,
        ...(i === 0 ? { section: t('menu.lineStyle') } : {}),
        onSelect: () => state.dispatch(setLine(ctx, option.id)),
      })),
    );
  }
  return items;
}
