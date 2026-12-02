// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  composite,
  matchesKey,
  type DiagramAction,
  type DiagramFragment,
  type EditorContext,
  type EditorEffect,
  type Point,
} from '@schemawerk/core';
import type { MenuItem } from './Menu';
import { selectedIds, type EditorActions, type EditorState } from './store';
import { t } from './messages';
import { MOD } from './platform-keys';

type State = EditorState & EditorActions;

const hasKey = (state: State, key: string) =>
  state.type.keyboard.some((b) => matchesKey(b, { key, shift: false, mod: false, alt: false }));

/** Øverste venstre hjørne af et kopieret udsnit (frit placerede noder: data.x/y). */
export function fragmentOrigin(fragment: DiagramFragment): Point | null {
  const xs = fragment.nodes.map((n) => n.data.x).filter((v): v is number => typeof v === 'number');
  const ys = fragment.nodes.map((n) => n.data.y).filter((v): v is number => typeof v === 'number');
  return xs.length > 0 && ys.length > 0 ? { x: Math.min(...xs), y: Math.min(...ys) } : null;
}

/**
 * Kører en oprettelseshandling og flytter den nye node, så dens midte står
 * ved `point` (ét undo-trin; redigering af den nye node bevares).
 */
export function runPlaced(state: State, action: DiagramAction, ctx: EditorContext, point: Point) {
  const effect = action.run(ctx);
  const id = effect?.select;
  if (!effect?.command || !id || !state.type.moveNode) {
    state.dispatch(effect);
    return;
  }
  let placed: EditorEffect = effect;
  try {
    const doc = effect.command.apply(ctx.doc).doc;
    const layout = state.type.layout(doc, { measureText: state.measure });
    const box = layout.nodes.get(id);
    const move = box
      ? state.type.moveNode({ ...ctx, doc, layout, selection: id }, id, {
          x: point.x - box.width / 2,
          y: point.y - box.height / 2,
        })
      : null;
    if (move?.command)
      placed = {
        ...effect,
        command: composite(effect.command.label, [effect.command, move.command]),
      };
  } catch {
    // Placeringen mislykkedes; elementet oprettes, hvor handlingen selv lægger det.
  }
  state.dispatch(placed);
}

/** Diagramtypens handlinger til en menu; grupper får en overskrift. */
function actionItems(
  state: State,
  actions: readonly DiagramAction[],
  ctx: EditorContext,
  place: Point | null,
): MenuItem[] {
  const items: MenuItem[] = [];
  let lastGroup: string | undefined;
  for (const action of actions) {
    if (!action.isEnabled(ctx)) continue;
    const section = action.group && action.group !== lastGroup ? action.group : undefined;
    lastGroup = action.group;
    items.push({
      id: `action:${action.id}`,
      label: action.label,
      ...(action.icon ? { icon: action.icon } : {}),
      ...(action.shortcut && !place ? { hint: action.shortcut } : {}),
      ...(action.checked ? { checked: action.checked(ctx) } : {}),
      ...(section ? { section } : {}),
      onSelect: () => {
        if (place && action.placeable) runPlaced(state, action, ctx, place);
        else state.dispatch(action.run(ctx));
      },
    });
  }
  return items;
}

/** Første punkt i en ny gruppe får en skillelinje (medmindre det har en overskrift). */
function group(items: MenuItem[], previous: readonly MenuItem[]): MenuItem[] {
  const [first, ...rest] = items;
  if (!first) return [];
  return previous.length > 0 ? [{ ...first, separator: true }, ...rest] : items;
}

export interface ElementMenuOps {
  /** Billedhandlinger, kun når diagramtypen understøtter billeder. */
  readonly image?: { choose(id: string): void; remove(id: string): void; has(id: string): boolean };
  /** Noter, kun når diagramtypen understøtter dem. */
  readonly note?: { edit(id: string): void };
  startEdit(id: string): void;
  copy(ids: readonly string[], cut: boolean): void;
  duplicate(ids: readonly string[]): void;
  paste(): void;
  readonly canPaste: boolean;
  remove(ids: readonly string[]): void;
}

/** Menuen for den aktuelle markering (ét eller flere elementer). */
export function elementMenuItems(state: State, ops: ElementMenuOps): MenuItem[] {
  const ids = selectedIds(state);
  if (ids.length === 0) return [];
  const ctx = state.context();
  const single = ids.length === 1 ? (ids[0] ?? null) : null;
  const isEdge = (id: string) => state.doc.edges.some((e) => e.id === id);
  const hasNode = ids.some((id) => !isEdge(id));
  let items: MenuItem[] = [];

  if (single && (state.type.canEditText?.(state.doc, single) ?? true)) {
    items.push({
      id: 'edit',
      label: isEdge(single) ? t('menu.editText') : t('menu.edit'),
      icon: 'pencil',
      ...(hasKey(state, 'F2') ? { hint: 'F2' } : {}),
      onSelect: () => ops.startEdit(single),
    });
  }

  if (single && ops.note && !isEdge(single)) {
    items.push({
      id: 'note',
      label: t('menu.note'),
      icon: 'pencil',
      onSelect: () => ops.note?.edit(single),
    });
  }

  if (single && ops.image && !isEdge(single)) {
    const has = ops.image.has(single);
    items.push({
      id: 'image',
      label: has ? t('menu.replaceImage') : t('menu.addImage'),
      icon: 'image',
      onSelect: () => ops.image?.choose(single),
    });
    if (has)
      items.push({
        id: 'remove-image',
        label: t('menu.removeImage'),
        icon: 'trash',
        onSelect: () => ops.image?.remove(single),
      });
  }

  if (single) {
    // For en relation kun de handlinger der gælder den (fx kardinalitet i ER-diagrammer).
    const actions = (state.type.actions ?? []).filter(
      (a) => (a.menu === 'element' || a.menu === 'both') && (!isEdge(single) || a.isEnabled(ctx)),
    );
    items = items.concat(group(actionItems(state, actions, ctx, null), items));
  }

  // Relationstype for en enkelt relation.
  const kinds = state.type.connectionKinds;
  const setKind = state.type.setConnectionKind?.bind(state.type);
  if (single && isEdge(single) && kinds && kinds.length > 1 && setKind) {
    const current = state.type.selectedConnectionKind?.(ctx) ?? null;
    items = items.concat(
      kinds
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

  // Linjeføring for en enkelt relation.
  const lineStyles = state.type.lineStyles;
  const setLine = state.type.setLineStyle?.bind(state.type);
  if (single && isEdge(single) && lineStyles && setLine) {
    const current = state.type.currentLineStyle?.(ctx) ?? null;
    items = items.concat(
      lineStyles.map((option, i) => ({
        id: `line:${option.id}`,
        label: option.label,
        checked: option.id === current,
        ...(i === 0 ? { section: t('menu.lineStyle') } : {}),
        onSelect: () => state.dispatch(setLine(ctx, option.id)),
      })),
    );
  }

  if (state.type.copy && hasNode) {
    const clip: MenuItem[] = [
      {
        id: 'cut',
        label: t('menu.cut'),
        icon: 'scissors',
        hint: `${MOD}X`,
        onSelect: () => ops.copy(ids, true),
      },
      {
        id: 'copy',
        label: t('menu.copy'),
        icon: 'copy',
        hint: `${MOD}C`,
        onSelect: () => ops.copy(ids, false),
      },
      {
        id: 'duplicate',
        label: t('menu.duplicate'),
        icon: 'copy-plus',
        hint: `${MOD}D`,
        onSelect: () => ops.duplicate(ids),
      },
      ...(ops.canPaste
        ? [
            {
              id: 'paste',
              label: t('menu.paste'),
              icon: 'clipboard',
              hint: `${MOD}V`,
              onSelect: () => ops.paste(),
            },
          ]
        : []),
    ];
    items = items.concat(group(clip, items));
  }

  if (hasKey(state, 'Delete')) {
    items = items.concat(
      group(
        [
          {
            id: 'delete',
            label: ids.length > 1 ? t('menu.deleteMany', { count: ids.length }) : t('menu.delete'),
            icon: 'trash',
            hint: 'Delete',
            onSelect: () => ops.remove(ids),
          },
        ],
        items,
      ),
    );
  }
  return items;
}

export interface CanvasMenuOps {
  paste(at: Point): void;
  readonly canPaste: boolean;
  fit(): void;
}

/** Menuen for den tomme flade: opret her, indsæt her, markér alt, tilpas. */
export function canvasMenuItems(state: State, point: Point, ops: CanvasMenuOps): MenuItem[] {
  // Uden markering, så oprettelseshandlinger ikke forbinder til noget.
  const ctx: EditorContext = { ...state.context(), selection: null };
  const actions = (state.type.actions ?? []).filter(
    (a) => a.menu === 'canvas' || a.menu === 'both',
  );
  let items = actionItems(state, actions, ctx, point);

  const extra: MenuItem[] = [];
  if (ops.canPaste && state.type.paste) {
    extra.push({
      id: 'paste-here',
      label: t('menu.pasteHere'),
      icon: 'clipboard',
      hint: `${MOD}V`,
      onSelect: () => ops.paste(point),
    });
  }
  if ((state.type.multiSelect ?? Boolean(state.type.moveNode)) && state.doc.nodes.length > 0) {
    extra.push({
      id: 'select-all',
      label: t('menu.selectAll'),
      icon: 'box-select',
      hint: `${MOD}A`,
      onSelect: () => state.selectMany(state.doc.nodes.map((n) => n.id)),
    });
  }
  extra.push({ id: 'fit', label: t('menu.fit'), icon: 'maximize', onSelect: () => ops.fit() });
  items = items.concat(group(extra, items));
  return items;
}
