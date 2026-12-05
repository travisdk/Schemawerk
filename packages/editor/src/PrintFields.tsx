// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useId, useState, type ReactNode } from 'react';

/** Formularens byggesten: valgliste, talfelt og afkrydsningsfelt med etiket. */

export function SelectField<T extends string>(props: {
  readonly label: string;
  readonly value: T;
  readonly options: readonly (readonly [T, string])[];
  readonly onChange: (value: T) => void;
}) {
  const id = useId();
  return (
    <div className="dmx-field">
      <label htmlFor={id}>{props.label}</label>
      <select id={id} value={props.value} onChange={(e) => props.onChange(e.target.value as T)}>
        {props.options.map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </select>
    </div>
  );
}

/** Talfelt der kun melder gyldige værdier videre, så man frit kan taste (og slette) undervejs. */
export function NumberField(props: {
  readonly label: string;
  readonly value: number;
  readonly min: number;
  readonly max: number;
  readonly onChange: (value: number) => void;
}) {
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null);
  const type = (text: string) => {
    setDraft(text);
    const value = Number(text);
    if (text.trim() !== '' && value >= props.min && value <= props.max) props.onChange(value);
  };
  return (
    <div className="dmx-field">
      <label htmlFor={id}>{props.label}</label>
      <input
        id={id}
        type="number"
        inputMode="decimal"
        step="any"
        min={props.min}
        max={props.max}
        value={draft ?? String(props.value)}
        onChange={(e) => type(e.target.value)}
        onBlur={() => setDraft(null)}
      />
    </div>
  );
}

export function CheckField(props: {
  readonly label: string;
  readonly checked: boolean;
  readonly disabled?: boolean;
  readonly onChange: (checked: boolean) => void;
}) {
  return (
    <label className="dmx-check">
      <input
        type="checkbox"
        checked={props.checked}
        disabled={props.disabled}
        onChange={(e) => props.onChange(e.target.checked)}
      />
      <span>{props.label}</span>
    </label>
  );
}

export function FieldGroup(props: { readonly legend: string; readonly children: ReactNode }) {
  return (
    <fieldset className="dmx-fieldset">
      <legend>{props.legend}</legend>
      <div className="dmx-fields">{props.children}</div>
    </fieldset>
  );
}
