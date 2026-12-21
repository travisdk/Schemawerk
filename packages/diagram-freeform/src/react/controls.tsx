// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { t, type MessageKey } from '../messages';

interface ToggleProps {
  readonly pressed: boolean;
  readonly label: string;
  readonly glyph: string;
  readonly onClick: () => void;
}

export const Toggle = ({ pressed, label, glyph, onClick }: ToggleProps) => (
  <button type="button" aria-pressed={pressed} aria-label={label} title={label} onClick={onClick}>
    {glyph}
  </button>
);

interface NumberProps {
  readonly label: string;
  readonly value: number;
  readonly min: number;
  readonly max: number;
  readonly step?: number;
  readonly type?: 'number' | 'range';
  readonly onPick: (value: number) => void;
}

export const NumberRow = ({
  label,
  value,
  min,
  max,
  step,
  type = 'number',
  onPick,
}: NumberProps) => (
  <label className="ff-row">
    <span>{label}</span>
    <input
      type={type}
      min={min}
      max={max}
      step={step}
      aria-label={label}
      value={value}
      onChange={(e) => onPick(Number(e.target.value))}
      onKeyDown={(e) => e.stopPropagation()}
    />
  </label>
);

interface SelectProps {
  readonly label: string;
  readonly value: string;
  readonly options: readonly string[];
  readonly name: string;
  readonly onPick: (value: string) => void;
}

/** En rulleliste; `name` er forstavelsen på valgenes tekster (fx `dash`). */
export const SelectRow = ({ label, value, options, name, onPick }: SelectProps) => (
  <label className="ff-row">
    <span>{label}</span>
    <select aria-label={label} value={value} onChange={(e) => onPick(e.target.value)}>
      {options.map((o) => (
        <option key={o} value={o}>
          {t(`${name}.${o}` as MessageKey)}
        </option>
      ))}
    </select>
  </label>
);
