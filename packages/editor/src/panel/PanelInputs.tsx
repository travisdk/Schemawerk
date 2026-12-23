// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { KeyboardEvent } from 'react';
import type { PanelField } from '@schemawerk/core';
import { t } from '../messages';
import { useDraft, useWrite } from './useFieldWriter';

type FieldOf<K extends PanelField['kind']> = Extract<PanelField, { kind: K }>;

/** Feltets taster hører til feltet; Escape og Tab når panelet. */
const ownKeys = (e: KeyboardEvent) => {
  if (e.key !== 'Escape' && e.key !== 'Tab') e.stopPropagation();
};

export function TextField({ field }: { readonly field: FieldOf<'text' | 'multiline'> }) {
  const draft = useDraft(field.value ?? '');
  const props = {
    'aria-label': field.label,
    value: draft.value,
    spellCheck: false,
    ...(field.value === undefined ? { placeholder: t('panel.mixed') } : {}),
    onChange: (e: { target: { value: string } }) => {
      const text = e.target.value;
      draft.change(text, (doc) => field.write(doc, text));
    },
    onBlur: draft.end,
    onKeyDown: ownKeys,
  };
  return (
    <label className="dmx-panel-text">
      <span>{field.label}</span>
      {field.kind === 'multiline' ? <textarea rows={3} {...props} /> : <input {...props} />}
    </label>
  );
}

export function NumberField({ field }: { readonly field: FieldOf<'number' | 'range'> }) {
  const draft = useDraft(field.value === undefined ? '' : String(field.value));
  return (
    <label className="dmx-panel-row">
      <span>{field.label}</span>
      <input
        type={field.kind}
        min={field.min}
        max={field.max}
        step={field.step}
        aria-label={field.label}
        value={draft.value}
        onChange={(e) => {
          const text = e.target.value;
          draft.change(text, (doc) => (text === '' ? null : field.write(doc, Number(text))));
        }}
        onBlur={draft.end}
        onKeyDown={ownKeys}
      />
    </label>
  );
}

export function SelectField({ field }: { readonly field: FieldOf<'select'> }) {
  const write = useWrite();
  return (
    <label className="dmx-panel-row">
      <span>{field.label}</span>
      <select
        aria-label={field.label}
        value={field.value ?? ''}
        onChange={(e) => write((doc) => field.write(doc, e.target.value))}
      >
        {field.value === undefined && <option value="">{t('panel.mixed')}</option>}
        {field.options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

export function CheckboxField({ field }: { readonly field: FieldOf<'checkbox'> }) {
  const write = useWrite();
  return (
    <label className="dmx-panel-row">
      <span>{field.label}</span>
      <input
        type="checkbox"
        aria-label={field.label}
        checked={field.value === true}
        ref={(el) => {
          if (el) el.indeterminate = field.value === undefined;
        }}
        onChange={(e) => write((doc) => field.write(doc, e.target.checked))}
      />
    </label>
  );
}
