// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useState } from 'react';
import type { PanelField } from '@schemawerk/core';
import { t } from '../messages';
import { useThemeName } from '../useThemeName';
import { useDraft, useWrite } from './useFieldWriter';

type ColorFieldOf = Extract<PanelField, { kind: 'color' }>;

function Swatches({ field }: { readonly field: ColorFieldOf }) {
  const write = useWrite();
  const theme = useThemeName();
  const { label, value } = field;
  const swatch = (id: string, background: string, title?: string) => (
    <button
      key={id}
      type="button"
      className="dmx-swatch-dot"
      aria-label={`${label}: ${id}`}
      aria-pressed={value === id}
      style={{ background }}
      {...(title ? { title } : {})}
      onClick={() => write((doc) => field.write(doc, id))}
    />
  );
  return (
    <div className="dmx-swatches">
      <button
        type="button"
        className="dmx-swatch-dot dmx-swatch-none"
        aria-label={`${label}: ${t('panel.automatic')}`}
        aria-pressed={value === null}
        title={t('panel.automatic')}
        onClick={() => write((doc) => field.write(doc, null))}
      />
      {field.choices.map((c) => swatch(c.id, c[theme]))}
      {field.custom?.recent.map((color) => swatch(color, color, t('panel.recent')))}
    </div>
  );
}

/** Farvevælger og hex-felt til en fri farve. */
function CustomInputs({ field }: { readonly field: ColorFieldOf }) {
  const { label, value, custom } = field;
  const [hex, setHex] = useState('');
  const picker = useDraft(value?.startsWith('#') && value.length === 7 ? value : '#808080');
  const write = useWrite();
  const commit = (text: string) => {
    const paint = custom?.clean(text.startsWith('#') ? text : `#${text}`);
    if (!paint) return;
    write((doc) => field.write(doc, paint));
    setHex('');
  };
  return (
    <div className="dmx-hex">
      <input
        type="color"
        aria-label={`${label}: ${t('panel.picker')}`}
        value={picker.value}
        onChange={(e) => {
          const color = e.target.value;
          picker.change(color, (doc) => field.write(doc, color));
        }}
        onBlur={picker.end}
      />
      <input
        type="text"
        aria-label={`${label}: ${t('panel.hex')}`}
        placeholder="#rrggbb"
        value={hex}
        maxLength={7}
        onChange={(e) => setHex(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== 'Escape' && e.key !== 'Tab') e.stopPropagation();
          if (e.key === 'Enter') commit(hex);
        }}
        onBlur={() => hex && commit(hex)}
      />
    </div>
  );
}

/** Et farvevalg: det fælles farvesæt og, hvis typen tillader det, en fri farve og de senest brugte. */
export function PanelColorField({ field }: { readonly field: ColorFieldOf }) {
  return (
    <fieldset className="dmx-panel-field" aria-label={field.label}>
      <legend>{field.label}</legend>
      <Swatches field={field} />
      {field.custom && <CustomInputs field={field} />}
    </fieldset>
  );
}
