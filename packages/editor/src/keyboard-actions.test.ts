// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import type { KeyBinding } from '@schemawerk/core';
import { resolveKey, type KeyContext, type KeyPress } from './keyboard-actions';

const binding = (key: string, extra: Partial<KeyBinding> = {}): KeyBinding => ({
  key,
  description: key,
  run: () => null,
  ...extra,
});

const base: KeyContext = {
  isMac: false,
  welcome: false,
  editing: false,
  fileShortcuts: true,
  multiEnabled: false,
  canCopy: false,
  canPaste: false,
  hasClipboard: false,
  selection: null,
  selectedCount: 0,
  multiCount: 0,
  editOnType: true,
  keyboard: [],
  decor: false,
  canPrint: false,
  hasPanel: false,
};

function press(key: string, mods: Partial<Omit<KeyPress, 'key'>> = {}): KeyPress {
  return { key, shift: false, alt: false, ctrl: false, meta: false, onButton: false, ...mods };
}

const ctrl = { ctrl: true };
const shiftCtrl = { ctrl: true, shift: true };

describe('resolveKey: globale genveje', () => {
  it('Ctrl+, åbner indstillinger', () => {
    expect(resolveKey(press(','), { ...base })).toEqual({ kind: 'none' });
    expect(resolveKey(press(',', ctrl), base)).toEqual({ kind: 'preferences' });
  });

  it('på Mac er Cmd modifikatoren, og Ctrl gør ingenting', () => {
    const mac = { ...base, isMac: true };
    expect(resolveKey(press('z', { meta: true }), mac)).toEqual({ kind: 'undo' });
    expect(resolveKey(press('z', ctrl), mac)).toEqual({ kind: 'none' });
  });

  it('Ctrl+Z fortryder, Ctrl+Shift+Z og Ctrl+Y gentager', () => {
    expect(resolveKey(press('z', ctrl), base)).toEqual({ kind: 'undo' });
    expect(resolveKey(press('Z', shiftCtrl), base)).toEqual({ kind: 'redo' });
    expect(resolveKey(press('y', ctrl), base)).toEqual({ kind: 'redo' });
    expect(resolveKey(press('y', shiftCtrl), base)).toEqual({ kind: 'none' });
  });

  it('filgenveje: Ctrl+S, Ctrl+Shift+S, Ctrl+O og Ctrl+N', () => {
    expect(resolveKey(press('s', ctrl), base)).toEqual({ kind: 'file', action: 'save' });
    expect(resolveKey(press('s', shiftCtrl), base)).toEqual({ kind: 'file', action: 'saveAs' });
    expect(resolveKey(press('o', ctrl), base)).toEqual({ kind: 'file', action: 'open' });
    expect(resolveKey(press('n', ctrl), base)).toEqual({ kind: 'file', action: 'new' });
  });

  it('Ctrl+Shift+O og Ctrl+Shift+N er ikke filgenveje', () => {
    expect(resolveKey(press('o', shiftCtrl), base)).toEqual({ kind: 'none' });
    expect(resolveKey(press('n', shiftCtrl), base)).toEqual({ kind: 'none' });
  });

  it('uden fileShortcuts (værten har native menu) findes ingen filgenveje', () => {
    const native = { ...base, fileShortcuts: false };
    expect(resolveKey(press('s', ctrl), native)).toEqual({ kind: 'none' });
    expect(resolveKey(press('z', ctrl), native)).toEqual({ kind: 'undo' });
  });

  it('Alt med Ctrl er ikke en genvej', () => {
    expect(resolveKey(press('z', { ctrl: true, alt: true }), base)).toEqual({ kind: 'none' });
  });

  it('menutasten og Shift+F10 åbner kontekstmenuen', () => {
    expect(resolveKey(press('ContextMenu'), base)).toEqual({ kind: 'contextMenu' });
    expect(resolveKey(press('F10', { shift: true }), base)).toEqual({ kind: 'contextMenu' });
    expect(resolveKey(press('F10'), base)).toEqual({ kind: 'none' });
  });
});

describe('resolveKey: velkomstskærm og redigering', () => {
  it('på velkomstskærmen virker kun Ctrl+O', () => {
    const welcome = { ...base, welcome: true };
    expect(resolveKey(press('o', ctrl), welcome)).toEqual({ kind: 'file', action: 'open' });
    expect(resolveKey(press('z', ctrl), welcome)).toEqual({ kind: 'none' });
    expect(resolveKey(press('ContextMenu'), welcome)).toEqual({ kind: 'none' });
    expect(resolveKey(press('o', ctrl), { ...welcome, fileShortcuts: false })).toEqual({
      kind: 'none',
    });
  });

  it('mens der redigeres, får editoren ingen taster', () => {
    const editing = { ...base, editing: true, selection: 'a' };
    expect(resolveKey(press('z', ctrl), editing)).toEqual({ kind: 'none' });
    expect(resolveKey(press('x'), editing)).toEqual({ kind: 'none' });
  });

  it('en tegnlinje på en markeret node starter redigering med tegnet', () => {
    const selected = { ...base, selection: 'n1' };
    expect(resolveKey(press('a'), selected)).toEqual({
      kind: 'startEdit',
      nodeId: 'n1',
      text: 'a',
    });
    expect(resolveKey(press('A', { shift: true }), selected)).toEqual({
      kind: 'startEdit',
      nodeId: 'n1',
      text: 'A',
    });
  });

  it('ingen redigering uden markering, med mellemrum, med Ctrl eller når diagramtypen slår det fra', () => {
    expect(resolveKey(press('a'), base)).toEqual({ kind: 'none' });
    const selected = { ...base, selection: 'n1' };
    expect(resolveKey(press(' '), selected)).toEqual({ kind: 'none' });
    expect(resolveKey(press('a', ctrl), selected)).toEqual({ kind: 'none' });
    expect(resolveKey(press('a'), { ...selected, editOnType: false })).toEqual({ kind: 'none' });
  });

  it('Enter og mellemrum på en knap aktiverer knappen, ikke en genvej', () => {
    const withBinding = { ...base, keyboard: [binding('Enter')] };
    expect(resolveKey(press('Enter', { onButton: true }), withBinding)).toEqual({ kind: 'none' });
    expect(resolveKey(press('Enter'), withBinding)).toMatchObject({ kind: 'binding' });
  });
});

describe('resolveKey: diagramtypens taster', () => {
  it('en binding matcher tast, Shift, Alt og Ctrl (mod)', () => {
    const b = binding('ArrowUp', { alt: true });
    const ctx = { ...base, keyboard: [b], selection: 'n1' };
    expect(resolveKey(press('ArrowUp', { alt: true }), ctx)).toEqual({
      kind: 'binding',
      binding: b,
    });
    expect(resolveKey(press('ArrowUp'), ctx)).toEqual({ kind: 'none' });
  });

  it('en binding med mod matcher Ctrl eller Cmd på Mac', () => {
    const b = binding('l', { mod: true });
    expect(resolveKey(press('l', ctrl), { ...base, keyboard: [b] })).toEqual({
      kind: 'binding',
      binding: b,
    });
    expect(resolveKey(press('l', { meta: true }), { ...base, keyboard: [b], isMac: true })).toEqual(
      {
        kind: 'binding',
        binding: b,
      },
    );
  });

  it('bindinger slår skrivning til redigering', () => {
    const b = binding('a');
    const ctx = { ...base, keyboard: [b], selection: 'n1' };
    expect(resolveKey(press('a'), ctx)).toEqual({ kind: 'binding', binding: b });
  });
});

describe('resolveKey: flervalg', () => {
  const multi = { ...base, multiEnabled: true, selection: 'a', selectedCount: 2, multiCount: 2 };

  it('Ctrl+A markerer alt, når flervalg er slået til', () => {
    expect(resolveKey(press('a', ctrl), multi)).toEqual({ kind: 'selectAll' });
    expect(resolveKey(press('a', ctrl), { ...multi, multiEnabled: false })).toEqual({
      kind: 'none',
    });
  });

  it('Ctrl+C og Ctrl+X kopierer og klipper, Ctrl+D dupliker, kun når typen kan kopiere', () => {
    const copy = { ...multi, canCopy: true };
    expect(resolveKey(press('c', ctrl), copy)).toEqual({ kind: 'copy', cut: false });
    expect(resolveKey(press('x', ctrl), copy)).toEqual({ kind: 'copy', cut: true });
    expect(resolveKey(press('d', ctrl), copy)).toEqual({ kind: 'duplicate' });
    expect(resolveKey(press('c', ctrl), multi)).toEqual({ kind: 'none' });
  });

  it('kopi kræver mindst én markeret', () => {
    const none = { ...multi, canCopy: true, selectedCount: 0 };
    expect(resolveKey(press('c', ctrl), none)).toEqual({ kind: 'none' });
  });

  it('Ctrl+V indsætter fra editorens udklipsholder, kun når den har indhold og typen kan indsætte', () => {
    const paste = { ...multi, canPaste: true, hasClipboard: true };
    expect(resolveKey(press('v', ctrl), paste)).toEqual({ kind: 'pasteFromClipboard' });
    expect(resolveKey(press('v', ctrl), { ...paste, hasClipboard: false })).toEqual({
      kind: 'none',
    });
    expect(resolveKey(press('v', ctrl), { ...paste, canPaste: false })).toEqual({ kind: 'none' });
  });

  it('Escape fjerner en flervalgsmarkering, men ikke en enkelt markering', () => {
    expect(resolveKey(press('Escape'), multi)).toEqual({ kind: 'clearSelection' });
    expect(resolveKey(press('Escape'), { ...multi, multiCount: 0 })).toEqual({ kind: 'none' });
  });

  it('Delete og Backspace sletter hele markeringen', () => {
    expect(resolveKey(press('Delete'), { ...multi, keyboard: [binding('Delete')] })).toEqual({
      kind: 'groupDelete',
    });
    expect(resolveKey(press('Backspace'), { ...multi, keyboard: [binding('Backspace')] })).toEqual({
      kind: 'groupDelete',
    });
  });

  it('piletaster flytter hele markeringen med diagramtypens binding', () => {
    const b = binding('ArrowLeft');
    expect(resolveKey(press('ArrowLeft'), { ...multi, keyboard: [b] })).toEqual({
      kind: 'groupBinding',
      binding: b,
    });
  });

  it('gruppetaster gælder ikke for en enkelt markering', () => {
    const b = binding('ArrowLeft');
    const single = { ...multi, multiCount: 0, keyboard: [b] };
    expect(resolveKey(press('ArrowLeft'), single)).toEqual({ kind: 'binding', binding: b });
  });
});

describe('resolveKey: ikoner og markører (kun når typen kan have dem)', () => {
  const decorCtx: KeyContext = { ...base, decor: true };
  const alt = (code: string, mods: Partial<KeyPress> = {}) =>
    press(mods.key ?? '', { alt: true, code, ...mods });

  it('Alt+1…9 sætter prioritet, Alt+0 fjerner den', () => {
    expect(resolveKey(alt('Digit3', { key: '3' }), decorCtx)).toEqual({
      kind: 'decor',
      op: { kind: 'marker', markerId: 'priority:3' },
    });
    expect(resolveKey(alt('Digit0', { key: '0' }), decorCtx)).toEqual({
      kind: 'decor',
      op: { kind: 'clearCategory', category: 'priority' },
    });
  });

  it('Alt+P skifter fremdrift, Alt+Shift+P fjerner den, Alt+I åbner ikonvælgeren', () => {
    expect(resolveKey(alt('KeyP', { key: 'p' }), decorCtx)).toEqual({
      kind: 'decor',
      op: { kind: 'cycle', category: 'progress' },
    });
    expect(resolveKey(alt('KeyP', { key: 'P', shift: true }), decorCtx)).toEqual({
      kind: 'decor',
      op: { kind: 'clearCategory', category: 'progress' },
    });
    expect(resolveKey(alt('KeyI', { key: 'i' }), decorCtx)).toEqual({ kind: 'iconPicker' });
  });

  it('genvejene gælder ikke for typer uden ikoner, og ikke mens man redigerer tekst', () => {
    expect(resolveKey(alt('Digit3', { key: '3' }), base)).toEqual({ kind: 'none' });
    expect(resolveKey(alt('Digit3', { key: '3' }), { ...decorCtx, editing: true })).toEqual({
      kind: 'none',
    });
  });
});

describe('resolveKey: Alt+M slår minikortet til og fra', () => {
  const altM = { alt: true, code: 'KeyM' };

  it('Alt+M giver minikort-handlingen, også på Mac (Option giver et andet tegn)', () => {
    expect(resolveKey(press('m', altM), base)).toEqual({ kind: 'minimap' });
    expect(resolveKey(press('µ', altM), { ...base, isMac: true })).toEqual({ kind: 'minimap' });
  });

  it('kræver Alt alene: Ctrl, Cmd eller Shift giver ikke minikortet', () => {
    expect(resolveKey(press('m', { ...altM, ctrl: true }), base)).not.toEqual({
      kind: 'minimap',
    });
    expect(resolveKey(press('m', { ...altM, meta: true }), base)).not.toEqual({
      kind: 'minimap',
    });
    expect(resolveKey(press('M', { ...altM, shift: true }), base)).not.toEqual({
      kind: 'minimap',
    });
  });

  it('ikke i velkomstskærmen og ikke mens teksten redigeres', () => {
    expect(resolveKey(press('m', altM), { ...base, welcome: true })).toEqual({ kind: 'none' });
    expect(resolveKey(press('m', altM), { ...base, editing: true })).toEqual({ kind: 'none' });
  });

  it('kolliderer ikke med Alt+tal (prioritet) og Alt+I (ikoner)', () => {
    const decor = { ...base, decor: true, selection: 'a', selectedCount: 1, multiCount: 1 };
    expect(resolveKey(press('1', { alt: true, code: 'Digit1' }), decor)).toEqual({
      kind: 'decor',
      op: { kind: 'marker', markerId: 'priority:1' },
    });
    expect(resolveKey(press('i', { alt: true, code: 'KeyI' }), decor)).toEqual({
      kind: 'iconPicker',
    });
  });
});

describe('udskrift (Ctrl/Cmd+P)', () => {
  const press = (over: Partial<KeyPress> = {}): KeyPress => ({
    key: 'p',
    shift: false,
    alt: false,
    ctrl: true,
    meta: false,
    onButton: false,
    ...over,
  });

  it('udskriver med Ctrl, og med Cmd på Mac', () => {
    expect(resolveKey(press(), { ...base, canPrint: true })).toEqual({ kind: 'print' });
    expect(
      resolveKey(press({ ctrl: false, meta: true }), { ...base, isMac: true, canPrint: true }),
    ).toEqual({ kind: 'print' });
  });

  it('lader tasten være uden udskrift, ved redigering og med Shift', () => {
    expect(resolveKey(press(), base)).toEqual({ kind: 'none' });
    expect(resolveKey(press(), { ...base, canPrint: true, editing: true })).toEqual({
      kind: 'none',
    });
    expect(resolveKey(press({ shift: true }), { ...base, canPrint: true }).kind).not.toBe('print');
  });
});

describe('resolveKey: sidepanelet', () => {
  const withPanel = { ...base, hasPanel: true };
  const altB = press('∫', { alt: true, code: 'KeyB' });

  it('Alt+B folder sammen og ud, også hvor Option giver et andet tegn', () => {
    expect(resolveKey(altB, withPanel)).toEqual({ kind: 'sidePanel', focusOnly: false });
  });

  it('F6 går til panelet', () => {
    expect(resolveKey(press('F6'), withPanel)).toEqual({ kind: 'sidePanel', focusOnly: true });
  });

  it('gælder kun typer med et panel og ikke under redigering', () => {
    expect(resolveKey(altB, base)).toEqual({ kind: 'none' });
    expect(resolveKey(altB, { ...withPanel, editing: true })).toEqual({ kind: 'none' });
  });
});
