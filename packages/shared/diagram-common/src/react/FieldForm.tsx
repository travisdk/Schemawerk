// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Icon } from '@schemawerk/editor';
import { t } from '../messages';
import { useLiftIntoView } from './form-lift';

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
  /** Grå hjælpetekst under listen, fx formatet for linjerne. */
  readonly hint?: string;
}

/**
 * Hvilket felt der får fokus: et topfelt, en linje i en liste, eller en ny linje sidst i listen.
 * `caret: 'end'` sætter markøren sidst i feltet i stedet for at markere teksten.
 */
export type FormFocus =
  | { readonly field: string; readonly caret?: 'end' }
  | { readonly list: string; readonly index?: number; readonly caret?: 'end' };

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
  /** Diskret besked under felterne, beregnet ud fra det brugeren har skrevet nu (ingen blokering). */
  readonly notice?: (values: FormValues) => string | null;
  onCommit(values: FormValues): void;
  onCancel(): void;
}

/** Feltet der får fokus ved åbning: det der er peget ud, ellers det primære felt. */
function initialSelector(
  focus: FormFocus | undefined,
  rows: Record<string, Row[]>,
  fields: readonly FormField[],
): string | undefined {
  if (focus && 'field' in focus) return focus.field;
  if (focus && 'list' in focus) {
    const count = rows[focus.list]?.length ?? 0;
    if (count > 0) return `${focus.list}:${Math.min(focus.index ?? count - 1, count - 1)}`;
  }
  return (fields.find((f) => f.primary) ?? fields[0])?.id;
}

/** Det brugeren har skrevet: felterne og listerne, med mellemrum i enderne væk og tomme linjer ude. */
function collectValues(values: Record<string, string>, rows: Record<string, Row[]>): FormValues {
  return {
    fields: Object.fromEntries(Object.entries(values).map(([id, v]) => [id, v.trim()])),
    lists: Object.fromEntries(
      Object.entries(rows).map(([id, r]) => [id, r.map((x) => x.text.trim()).filter(Boolean)]),
    ),
  };
}

type Row = { readonly key: number; readonly text: string };

let rowKey = 0;
const toRows = (items: readonly string[]): Row[] => items.map((text) => ({ key: ++rowKey, text }));

/**
 * Struktureret redigering af en node: ét felt pr. del i stedet for ét stort
 * tekstfelt med skillelinjer. Enter i en linje laver en ny linje under den,
 * Backspace i en tom linje fjerner den, ↑/↓ flytter mellem felter. Enter i et
 * topfelt, Ctrl/Cmd+Enter eller klik udenfor gemmer; Escape fortryder.
 */
export function FieldForm(props: FieldFormProps) {
  const { title, fields, lists, focus, initialText, minWidth, notice, onCommit, onCancel } = props;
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
  const [form, formStyle] = useLiftIntoView(minWidth);
  const done = useRef(false);
  /** Feltet der skal have fokus efter næste render (efter tilføj/fjern linje). */
  const pendingFocus = useRef<{ selector: string; caret: 'all' | 'end' } | null>(null);

  const current = () => collectValues(values, rows);

  const note = notice ? notice(current()) : null;

  const finish = (commit: boolean) => {
    if (done.current) return;
    done.current = true;
    if (!commit) {
      onCancel();
      return;
    }
    onCommit(current());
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
    const selector = initialSelector(focus, rows, fields);
    const el = selector ? inputFor(selector) : null;
    focusInput(el, initialText !== undefined || focus?.caret === 'end' ? 'end' : 'all');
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
      style={formStyle}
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
          {list.hint && <div className="uml-ff-hint">{list.hint}</div>}
        </div>
      ))}
      {note && <div className="uml-ff-notice">{note}</div>}
      <div className="uml-ff-help" aria-hidden="true">
        <kbd>Enter</kbd> {t('form.helpNewLine')} · <kbd>↑↓</kbd> {t('form.helpSwitchField')} ·{' '}
        <kbd>Esc</kbd> {t('form.helpCancel')}
      </div>
    </div>
  );
}
