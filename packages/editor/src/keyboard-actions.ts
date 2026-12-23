// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { matchesKey, type KeyInput } from '@schemawerk/core';
import type { EditorDiagramType } from './types';
import type { DecorOp } from './decor-ops';

type KeyBinding = EditorDiagramType['keyboard'][number];

/** Et tastetryk uden DOM, så oversættelsen kan testes direkte. */
export interface KeyPress {
  readonly key: string;
  readonly shift: boolean;
  readonly alt: boolean;
  readonly ctrl: boolean;
  readonly meta: boolean;
  /** Fokus er på en knap: Enter og mellemrum aktiverer knappen, ikke en genvej. */
  readonly onButton: boolean;
  /** Den fysiske tast (fx "Digit1", "KeyP"), så Alt-genveje virker også hvor Alt giver specialtegn. */
  readonly code?: string;
}

/** Det editoren ved om tilstanden, da tasten trykkes. */
export interface KeyContext {
  readonly isMac: boolean;
  readonly welcome: boolean;
  readonly editing: boolean;
  readonly fileShortcuts: boolean;
  readonly multiEnabled: boolean;
  readonly canCopy: boolean;
  readonly canPaste: boolean;
  readonly hasClipboard: boolean;
  readonly selection: string | null;
  /** Antal markerede elementer (også ét). */
  readonly selectedCount: number;
  /** Antal i en flervalgsmarkering (0 når der kun er ét eller intet). */
  readonly multiCount: number;
  readonly editOnType: boolean;
  readonly keyboard: readonly KeyBinding[];
  /** Diagramtypen kan have ikoner og markører (så Alt-genvejene til dem gælder). */
  readonly decor: boolean;
  /** Editoren kan udskrive (værten leverer en PDF-tjeneste). */
  readonly canPrint: boolean;
  /** Diagramtypen har et sidepanel. */
  readonly hasPanel: boolean;
}

export type FileAction = 'open' | 'save' | 'saveAs' | 'new';

/** Hvad et tastetryk skal gøre. `none` betyder at tasten ikke er editorens. */
export type KeyAction =
  | { readonly kind: 'none' }
  | { readonly kind: 'preferences' }
  | { readonly kind: 'file'; readonly action: FileAction }
  | { readonly kind: 'undo' }
  | { readonly kind: 'redo' }
  | { readonly kind: 'contextMenu' }
  | { readonly kind: 'selectAll' }
  | { readonly kind: 'copy'; readonly cut: boolean }
  | { readonly kind: 'duplicate' }
  | { readonly kind: 'pasteFromClipboard' }
  | { readonly kind: 'clearSelection' }
  | { readonly kind: 'groupDelete' }
  | { readonly kind: 'groupBinding'; readonly binding: KeyBinding }
  | { readonly kind: 'binding'; readonly binding: KeyBinding }
  | { readonly kind: 'startEdit'; readonly nodeId: string; readonly text: string }
  | { readonly kind: 'decor'; readonly op: DecorOp }
  | { readonly kind: 'iconPicker' }
  | { readonly kind: 'minimap' }
  | { readonly kind: 'sidePanel'; readonly focusOnly: boolean }
  | { readonly kind: 'print' };

const NONE: KeyAction = { kind: 'none' };

/** Taster der ved flere markerede elementer anvendes på dem alle. */
const GROUP_KEYS = new Set([
  'Delete',
  'Backspace',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
]);

/**
 * Oversætter et tastetryk til en handling. Rækkefølgen er vigtig: globale genveje først,
 * derefter flervalg, diagramtypens taster og til sidst "skriv for at redigere".
 */
export function resolveKey(press: KeyPress, ctx: KeyContext): KeyAction {
  if (ctx.editing) return NONE;
  const mod = ctx.isMac ? press.meta : press.ctrl;
  const key = press.key.toLowerCase();
  if (mod && !press.alt && !press.shift && press.key === ',') return { kind: 'preferences' };
  if (ctx.welcome) return welcomeAction(press, ctx, mod, key);
  return (
    firstAction([
      () => printAction(press, ctx, mod, key),
      () => (mod && !press.alt ? modifierAction(key, press.shift, ctx.fileShortcuts) : null),
      () => minimapAction(press),
      () => sidePanelAction(press, ctx),
      () => decorAction(press, ctx),
      () => contextMenuAction(press),
      () => multiAction(press, key, mod, ctx),
      () => (press.onButton && (press.key === 'Enter' || press.key === ' ') ? NONE : null),
      () => bindingAction(press, ctx, mod),
    ]) ?? NONE
  );
}

/** Det første resolveren giver en handling for (NONE tæller også, og stopper søgningen). */
function firstAction(resolvers: readonly (() => KeyAction | null)[]): KeyAction | null {
  for (const resolve of resolvers) {
    const action = resolve();
    if (action) return action;
  }
  return null;
}

/** Intet dokument endnu: kun "Åbn" giver mening (Ny vælges på skærmen). */
function welcomeAction(press: KeyPress, ctx: KeyContext, mod: boolean, key: string): KeyAction {
  return ctx.fileShortcuts && mod && !press.alt && !press.shift && key === 'o'
    ? { kind: 'file', action: 'open' }
    : NONE;
}

function contextMenuAction(press: KeyPress): KeyAction | null {
  return press.key === 'ContextMenu' || (press.key === 'F10' && press.shift)
    ? { kind: 'contextMenu' }
    : null;
}

/** Bindinger fra diagramtypen, og ellers et tastetryk der starter redigering af det valgte element. */
function bindingAction(press: KeyPress, ctx: KeyContext, mod: boolean): KeyAction | null {
  const input: KeyInput = { key: press.key, shift: press.shift, mod, alt: press.alt };
  const binding = ctx.keyboard.find((b) => matchesKey(b, input));
  if (binding) return { kind: 'binding', binding };
  const printable =
    press.key.length === 1 && press.key !== ' ' && !mod && !press.ctrl && !press.meta && !press.alt;
  if (printable && ctx.selection && ctx.editOnType)
    return { kind: 'startEdit', nodeId: ctx.selection, text: press.key };
  return null;
}

/** Fortryd, gentag og filgenveje (Ctrl/Cmd + tast). */
function modifierAction(key: string, shift: boolean, fileShortcuts: boolean): KeyAction | null {
  if (key === 'z' && !shift) return { kind: 'undo' };
  if ((key === 'z' && shift) || (key === 'y' && !shift)) return { kind: 'redo' };
  if (!fileShortcuts) return null;
  const action: FileAction | null =
    key === 's' ? (shift ? 'saveAs' : 'save') : key === 'o' ? 'open' : key === 'n' ? 'new' : null;
  // Ctrl+Shift+O og Ctrl+Shift+N er ikke filgenveje.
  if (!action || (key !== 's' && shift)) return null;
  return { kind: 'file', action };
}

/** Ctrl+P (Cmd+P på Mac) udskriver diagrammet i stedet for skærmbilledet. */
function printAction(press: KeyPress, ctx: KeyContext, mod: boolean, key: string) {
  return ctx.canPrint && mod && !press.alt && !press.shift && key === 'p'
    ? ({ kind: 'print' } as const)
    : null;
}

/** Alt+M slår minikortet til og fra. Tastkoden bruges, så det også virker med Option på Mac. */
export function minimapAction(press: KeyPress): KeyAction | null {
  return press.alt && !press.ctrl && !press.meta && !press.shift && press.code === 'KeyM'
    ? { kind: 'minimap' }
    : null;
}

/** Alt+B folder sidepanelet sammen og ud; F6 giver det tastaturet. */
function sidePanelAction(press: KeyPress, ctx: KeyContext): KeyAction | null {
  if (!ctx.hasPanel || press.ctrl || press.meta || press.shift) return null;
  if (press.alt && press.code === 'KeyB') return { kind: 'sidePanel', focusOnly: false };
  return !press.alt && press.key === 'F6' ? { kind: 'sidePanel', focusOnly: true } : null;
}

/**
 * Alt+tal sætter prioritet (Alt+0 fjerner den), Alt+P skifter fremdrift og Alt+Shift+P fjerner den,
 * og Alt+I åbner ikonvælgeren. Gælder de markerede elementer, også flere af dem.
 */
function decorAction(press: KeyPress, ctx: KeyContext): KeyAction | null {
  if (!ctx.decor || !press.alt || press.ctrl || press.meta) return null;
  const code = press.code ?? '';
  const digit = /^Digit([0-9])$/.exec(code)?.[1];
  if (digit !== undefined && !press.shift) {
    return digit === '0'
      ? { kind: 'decor', op: { kind: 'clearCategory', category: 'priority' } }
      : { kind: 'decor', op: { kind: 'marker', markerId: `priority:${digit}` } };
  }
  if (code === 'KeyP')
    return press.shift
      ? { kind: 'decor', op: { kind: 'clearCategory', category: 'progress' } }
      : { kind: 'decor', op: { kind: 'cycle', category: 'progress' } };
  if (code === 'KeyI' && !press.shift) return { kind: 'iconPicker' };
  return null;
}

/** Kopi, indsæt, flere markerede elementer og taster for en flervalgsmarkering. */
function multiAction(
  press: KeyPress,
  key: string,
  mod: boolean,
  ctx: KeyContext,
): KeyAction | null {
  if (mod && !press.alt && !press.shift && ctx.multiEnabled) {
    if (key === 'a') return { kind: 'selectAll' };
    if ((key === 'c' || key === 'x') && ctx.canCopy && ctx.selectedCount > 0)
      return { kind: 'copy', cut: key === 'x' };
    if (key === 'd' && ctx.canCopy && ctx.selectedCount > 0) return { kind: 'duplicate' };
    if (key === 'v' && ctx.canPaste && ctx.hasClipboard) return { kind: 'pasteFromClipboard' };
  }
  if (ctx.multiCount <= 1) return null;
  if (press.key === 'Escape') return { kind: 'clearSelection' };
  if (!GROUP_KEYS.has(press.key)) return null;
  const input: KeyInput = { key: press.key, shift: press.shift, mod, alt: press.alt };
  const binding = ctx.keyboard.find((b) => matchesKey(b, input));
  if (!binding) return null;
  return press.key === 'Delete' || press.key === 'Backspace'
    ? { kind: 'groupDelete' }
    : { kind: 'groupBinding', binding };
}
