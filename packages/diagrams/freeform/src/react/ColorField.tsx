// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useState } from 'react';
import { COLOR_IDS, colorSwatch } from '@schemawerk/diagram-common';
import { t } from '../messages';
import { paintOf } from '../model';

interface FieldProps {
  readonly label: string;
  readonly value: string | undefined;
  readonly recent: readonly string[];
  readonly dark: boolean;
  onPick(color: string | undefined): void;
}

function Swatches({ label, value, recent, dark, onPick }: FieldProps) {
  const theme = dark ? 'dark' : 'light';
  const swatch = (id: string, background: string, title?: string) => (
    <button
      key={id}
      type="button"
      className="ff-swatch"
      aria-label={`${label}: ${id}`}
      aria-pressed={value === id}
      style={{ background }}
      {...(title ? { title } : {})}
      onClick={() => onPick(id)}
    />
  );
  return (
    <div className="ff-swatches">
      <button
        type="button"
        className="ff-swatch ff-swatch-none"
        aria-label={`${label}: ${t('panel.automatic')}`}
        aria-pressed={value === undefined}
        title={t('panel.automatic')}
        onClick={() => onPick(undefined)}
      />
      {COLOR_IDS.map((id) => swatch(id, colorSwatch(id, theme)))}
      {recent.map((color) => swatch(color, color, t('panel.recent')))}
    </div>
  );
}

/** Et farvevalg: det fælles farvesæt, en fri farve (farvevælger og hex-felt) og de senest brugte frie farver. */
export function ColorField(props: FieldProps) {
  const { label, value, onPick } = props;
  const [hex, setHex] = useState('');
  const commit = (text: string) => {
    const paint = paintOf(text.startsWith('#') ? text : `#${text}`);
    if (!paint) return;
    onPick(paint);
    setHex('');
  };
  return (
    <fieldset className="ff-field" aria-label={label}>
      <legend>{label}</legend>
      <Swatches {...props} />
      <div className="ff-hex">
        <input
          type="color"
          aria-label={`${label}: ${t('panel.picker')}`}
          value={value && value.startsWith('#') && value.length === 7 ? value : '#808080'}
          onChange={(e) => onPick(e.target.value)}
        />
        <input
          type="text"
          aria-label={`${label}: ${t('panel.hex')}`}
          placeholder="#rrggbb"
          value={hex}
          maxLength={7}
          onChange={(e) => setHex(e.target.value)}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === 'Enter') commit(hex);
          }}
          onBlur={() => hex && commit(hex)}
        />
      </div>
    </fieldset>
  );
}
