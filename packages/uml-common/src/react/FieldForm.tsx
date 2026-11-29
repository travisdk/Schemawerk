// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Icon } from '@schemawerk/editor';
import { t } from '../messages';

/** Et enkelt felt øverst i formularen (fx stereotype eller navn). */
export interface FormField {
  readonly id: string;
  readonly label: string;
  readonly value: string;
  readonly placeholder?: string;
  /** Vises fremhævet (navnet). */
  readonly primary?: boolean;
}

/** En liste af linjer (fx attributter), hver i sit eget felt. */
export interface FormList {
  readonly id: string;
  readonly label: string;
  /** Navn på én linje, bruges til "Tilføj …" og feltets tilgængelige navn ("Attribut 2"). */
  readonly itemLabel: string;
  readonly items: readonly string[];
  readonly placeholder?: string;
}

/** Hvilket felt der får fokus: et topfelt, en linje i en liste, eller en ny linje sidst i listen. */
export type FormFocus =
  { readonly field: string } | { readonly list: string; readonly index?: number };

export interface FormValues {
  readonly fields: Readonly<Record<string, string>>;
  readonly lists: Readonly<Record<string, readonly string[]>>;
}

export interface FieldFormProps {
  /** Formularens tilgængelige navn (fx "Klasse"). */
  readonly title: string;
  readonly fields: readonly FormField[];
  readonly lists: readonly FormList[];
  readonly focus?: FormFocus;
  /** Tekst brugeren begyndte at skrive med; erstatter det første felt. */
  readonly initialText?: string;
  readonly minWidth: number;
  onCommit(values: FormValues): void;
  onCancel(): void;
}

interface Row {
  readonly key: number;
  readonly text: string;
}

let rowKey = 0;
const toRows = (items: readonly string[]): Row[] => items.map((text) => ({ key: ++rowKey, text }));

/**
 * Struktureret redigering af en node: ét felt pr. del i stedet for ét stort
 * tekstfelt med skillelinjer. Enter i en linje laver en ny linje under den,
 * Backspace i en tom linje fjerner den, ↑/↓ flytter mellem felter. Enter i et
 * topfelt, Ctrl/Cmd+Enter eller klik udenfor gemmer; Escape fortryder.
 */
export function FieldForm(props: FieldFormProps) {
  const { title, fields, lists, focus, initialText, minWidth, onCommit, onCancel } = props;
  const [values, setValues] = useState<Record<string, string>>(() => {
    const result = Object.fromEntries(fields.map((f) => [f.id, f.value]));
    const first = fields.find((f) => f.primary) ?? fields[0];
    if (first && initialText !== undefined) result[first.id] = initialText;
    return result;
  });
  const [rows, setRows] = useState<Record<string, Row[]>>(() => {
    const result = Object.fromEntries(lists.map((l) => [l.id, toRows(l.items)]));
    // Fokus på "ny linje": tilføj en tom linje at skrive i.
    if (focus && 'list' in focus && focus.index === undefined && result[focus.list])
      result[focus.list] = [...(result[focus.list] ?? []), { key: ++rowKey, text: '' }];
    return result;
  });
  const form = useRef<HTMLDivElement>(null);
  const done = useRef(false);
  /** Feltet der skal have fokus efter næste render (efter tilføj/fjern linje). */
  const pendingFocus = useRef<{ selector: string; caret: 'all' | 'end' } | null>(null);

  const finish = (commit: boolean) => {
    if (done.current) return;
    done.current = true;
    if (!commit) {
      onCancel();
      return;
    }
    const trimmed = Object.fromEntries(
      Object.entries(values).map(([id, v]) => [id, v.trim()]),
    ) as Record<string, string>;
    const listValues = Object.fromEntries(
      Object.entries(rows).map(([id, r]) => [id, r.map((x) => x.text.trim()).filter(Boolean)]),
    );
    onCommit({ fields: trimmed, lists: listValues });
  };

  const inputFor = (selector: string) =>
    form.current?.querySelector<HTMLElement>(`[data-field="${selector}"]`) ?? null;

  const focusInput = (el: HTMLElement | null | undefined, caret: 'all' | 'end') => {
    if (!el) return;
    el.focus({ preventScroll: true });
    if (!(el instanceof HTMLInputElement)) return;
    if (caret === 'all') el.select();
    else el.setSelectionRange(el.value.length, el.value.length);
  };

  // Første fokus.
  useLayoutEffect(() => {
    let selector: string | undefined;
    if (focus && 'field' in focus) selector = focus.field;
    else if (focus && 'list' in focus) {
      const count = rows[focus.list]?.length ?? 0;
      const index = focus.index ?? count - 1;
      if (count > 0) selector = `${focus.list}:${Math.min(index, count - 1)}`;
    }
    selector ??= (fields.find((f) => f.primary) ?? fields[0])?.id;
    const el = selector ? inputFor(selector) : null;
    focusInput(el, initialText !== undefined ? 'end' : 'all');
    // Kun ved start.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Fokus efter at linjer er tilføjet eller fjernet.
  useLayoutEffect(() => {
    const pending = pendingFocus.current;
    if (!pending) return;
    pendingFocus.current = null;
    focusInput(inputFor(pending.selector), pending.caret);
  });

  const setRow = (list: string, index: number, text: string) =>
    setRows((r) => ({
      ...r,
      [list]: (r[list] ?? []).map((row, i) => (i === index ? { ...row, text } : row)),
    }));

  const insertRow = (list: string, index: number) => {
    setRows((r) => {
      const next = [...(r[list] ?? [])];
      next.splice(index, 0, { key: ++rowKey, text: '' });
      return { ...r, [list]: next };
    });
    pendingFocus.current = { selector: `${list}:${index}`, caret: 'end' };
  };

  const removeRow = (list: string, index: number, focusAfter: 'previous' | 'same') => {
    const count = rows[list]?.length ?? 0;
    setRows((r) => ({ ...r, [list]: (r[list] ?? []).filter((_, i) => i !== index) }));
    const target = focusAfter === 'previous' ? index - 1 : Math.min(index, count - 2);
    pendingFocus.current =
      target >= 0
        ? { selector: `${list}:${target}`, caret: 'end' }
        : { selector: `add:${list}`, caret: 'end' };
  };

  /** Alle felter i rækkefølge, til ↑/↓. */
  const moveFocus = (from: HTMLElement, delta: number) => {
    const all = [...(form.current?.querySelectorAll<HTMLInputElement>('input[data-field]') ?? [])];
    const index = all.indexOf(from as HTMLInputElement);
    focusInput(all[index + delta], 'end');
  };

  const onFormKeyDown = (e: KeyboardEvent) => {
    e.stopPropagation();
    if (e.nativeEvent.isComposing) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      finish(false);
    } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      finish(true);
    }
  };

  const onFieldKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing || e.ctrlKey || e.metaKey) return;
    if (e.key === 'Enter') {
      e.preventDefault();
      finish(true);
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      moveFocus(e.currentTarget, e.key === 'ArrowDown' ? 1 : -1);
    }
  };

  const onRowKeyDown = (list: string, index: number) => (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
    const text = rows[list]?.[index]?.text ?? '';
    if (e.key === 'Enter') {
      e.preventDefault();
      // Enter i en tom linje afslutter; ellers ny linje under den aktuelle.
      if (!text.trim()) finish(true);
      else insertRow(list, index + 1);
    } else if (e.key === 'Backspace' && text === '') {
      e.preventDefault();
      removeRow(list, index, 'previous');
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      moveFocus(e.currentTarget, e.key === 'ArrowDown' ? 1 : -1);
    }
  };

  return (
    <div
      ref={form}
      className="uml-field-form nodrag nopan"
      role="group"
      aria-label={title}
      style={{ minWidth }}
      onKeyDown={onFormKeyDown}
      onBlur={(e) => {
        if (!form.current?.contains(e.relatedTarget as Node | null)) finish(true);
      }}
      onPointerDown={(e) => e.stopPropagation()}
      onMouseDown={(e) => {
        // Klik på knapper og tomme flader må ikke tage fokus fra feltet (det ville gemme
        // og lukke formularen, især i WebKit hvor knapper ikke får fokus ved klik).
        if (!(e.target instanceof HTMLInputElement)) e.preventDefault();
      }}
      onDoubleClick={(e) => e.stopPropagation()}
    >
      {fields.length > 0 && (
        <div className="uml-field-form-head">
          {fields.map((f) => (
            <input
              key={f.id}
              data-field={f.id}
              className={
                f.primary ? 'uml-ff-input uml-ff-primary' : 'uml-ff-input uml-ff-secondary'
              }
              aria-label={f.label}
              placeholder={f.placeholder}
              value={values[f.id] ?? ''}
              spellCheck={false}
              onChange={(e) => setValues((v) => ({ ...v, [f.id]: e.target.value }))}
              onKeyDown={onFieldKeyDown}
            />
          ))}
        </div>
      )}
      {lists.map((list) => (
        <div key={list.id} className="uml-field-form-list" role="group" aria-label={list.label}>
          <div className="uml-ff-caption" aria-hidden="true">
            {list.label}
          </div>
          {(rows[list.id] ?? []).map((row, index) => (
            <div key={row.key} className="uml-ff-row">
              <input
                data-field={`${list.id}:${index}`}
                className="uml-ff-input"
                aria-label={`${list.itemLabel} ${index + 1}`}
                placeholder={list.placeholder}
                value={row.text}
                spellCheck={false}
                onChange={(e) => setRow(list.id, index, e.target.value)}
                onKeyDown={onRowKeyDown(list.id, index)}
              />
              <button
                type="button"
                className="uml-ff-remove"
                aria-label={t('form.removeItem', {
                  item: list.itemLabel.toLowerCase(),
                  index: index + 1,
                })}
                title={t('form.removeLine')}
                tabIndex={-1}
                onClick={() => removeRow(list.id, index, 'same')}
              >
                <Icon name="x" size={14} />
              </button>
            </div>
          ))}
          <button
            type="button"
            className="uml-ff-add"
            data-field={`add:${list.id}`}
            onClick={() => insertRow(list.id, rows[list.id]?.length ?? 0)}
          >
            <Icon name="plus" size={14} />
            {t('form.addItem', { item: list.itemLabel.toLowerCase() })}
          </button>
        </div>
      ))}
      <div className="uml-ff-help" aria-hidden="true">
        <kbd>Enter</kbd> {t('form.helpNewLine')} · <kbd>↑↓</kbd> {t('form.helpSwitchField')} ·{' '}
        <kbd>Esc</kbd> {t('form.helpCancel')}
      </div>
    </div>
  );
}

/**
 * Husker hvilken del af en node der blev klikket på (elementer med
 * `data-focus="field:navn"`, `"list:attributes:2"` eller `"list:attributes"`),
 * så et dobbeltklik åbner formularen med fokus netop dér.
 */
export function useClickedField() {
  const last = useRef<{ focus: FormFocus; at: number } | null>(null);
  return {
    onPointerDownCapture(e: { target: EventTarget | null }) {
      const el = e.target instanceof Element ? e.target.closest('[data-focus]') : null;
      const spec = el?.getAttribute('data-focus');
      last.current = spec ? { focus: parseFocus(spec), at: Date.now() } : null;
    },
    /**
     * Fokus fra et nyligt klik (fx dobbeltklik på en linje), ellers undefined
     * (første felt). Rydder ikke, så StrictModes dobbelte initialisering ser det samme.
     */
    recent(): FormFocus | undefined {
      const value = last.current;
      return value && Date.now() - value.at < 1500 ? value.focus : undefined;
    },
  };
}

function parseFocus(spec: string): FormFocus {
  const [kind, id = '', index] = spec.split(':');
  if (kind === 'list')
    return index === undefined ? { list: id } : { list: id, index: Number(index) };
  return { field: id };
}
