// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { matchesKey, type KeyInput } from '@schemawerk/core';
import type { EditorDiagramType } from './types';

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
  | { readonly kind: 'startEdit'; readonly nodeId: string; readonly text: string };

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
  if (ctx.welcome) {
    // Intet dokument endnu: kun "Åbn" giver mening (Ny vælges på skærmen).
    return ctx.fileShortcuts && mod && !press.alt && !press.shift && key === 'o'
      ? { kind: 'file', action: 'open' }
      : NONE;
  }
  if (mod && !press.alt) {
    const shortcut = modifierAction(key, press.shift, ctx.fileShortcuts);
    if (shortcut) return shortcut;
  }
  if (press.key === 'ContextMenu' || (press.key === 'F10' && press.shift))
    return { kind: 'contextMenu' };
  const multi = multiAction(press, key, mod, ctx);
  if (multi) return multi;
  if (press.onButton && (press.key === 'Enter' || press.key === ' ')) return NONE;
  const input: KeyInput = { key: press.key, shift: press.shift, mod, alt: press.alt };
  const binding = ctx.keyboard.find((b) => matchesKey(b, input));
  if (binding) return { kind: 'binding', binding };
  const printable =
    press.key.length === 1 && press.key !== ' ' && !mod && !press.ctrl && !press.meta && !press.alt;
  if (printable && ctx.selection && ctx.editOnType)
    return { kind: 'startEdit', nodeId: ctx.selection, text: press.key };
  return NONE;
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
