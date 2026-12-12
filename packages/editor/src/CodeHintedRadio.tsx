// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { useId, type ReactNode } from 'react';

/** Et valg med navn og en forklaring under; forklaringen er ikke en del af navnet. */
export function CodeHintedRadio({
  name,
  label,
  hint,
  checked,
  disabled = false,
  onChange,
}: {
  readonly name: string;
  readonly label: ReactNode;
  readonly hint: string;
  readonly checked: boolean;
  readonly disabled?: boolean;
  onChange(): void;
}) {
  const hintId = useId();
  return (
    <div className="dmx-code-choice">
      <label>
        <input
          type="radio"
          name={name}
          checked={checked}
          disabled={disabled}
          aria-describedby={hintId}
          onChange={onChange}
        />
        {label}
      </label>
      <span id={hintId} className="dmx-code-hint">
        {hint}
      </span>
    </div>
  );
}
