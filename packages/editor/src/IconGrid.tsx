// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { KeyboardEvent } from 'react';
import { parseIcon } from '@schemawerk/core';
import { setName } from '@schemawerk/icons';
import { IconGlyph } from './IconGlyph';

/** Antal kolonner i ikongitteret (også for piletasterne). */
export const GRID_COLUMNS = 8;

/** Hvor mange felter en piletast flytter fokus, eller undefined for andre taster. */
export function gridStep(key: string): number | undefined {
  const steps: Record<string, number> = {
    ArrowRight: 1,
    ArrowLeft: -1,
    ArrowDown: GRID_COLUMNS,
    ArrowUp: -GRID_COLUMNS,
  };
  return steps[key];
}

/** Piletaster flytter fokus mellem knapperne i gitteret (med en række på GRID_COLUMNS). */
function moveFocus(e: KeyboardEvent<HTMLDivElement>): void {
  const step = gridStep(e.key);
  if (step === undefined) return;
  const buttons = [...e.currentTarget.querySelectorAll<HTMLButtonElement>('button')];
  const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
  if (index < 0) return;
  const next = buttons[Math.min(buttons.length - 1, Math.max(0, index + step))];
  if (next) {
    e.preventDefault();
    next.focus();
  }
}

/** Et gitter af ikonknapper med piletastnavigation. */
export function IconGrid({
  references,
  disabled,
  onPick,
}: {
  readonly references: readonly string[];
  readonly disabled: boolean;
  onPick(ref: string): void;
}) {
  return (
    <div className="dmx-icon-grid" onKeyDown={moveFocus}>
      {references.map((ref) => (
        <IconButton key={ref} reference={ref} disabled={disabled} onPick={onPick} />
      ))}
    </div>
  );
}

/** Én ikonknap: et Lucide- eller Tabler-ikon med navnet som tekst (og sættet i hovertippet), eller en emoji. */
export function IconButton({
  reference,
  disabled,
  onPick,
}: {
  readonly reference: string;
  readonly disabled: boolean;
  onPick(ref: string): void;
}) {
  const icon = parseIcon(reference);
  const label = icon?.kind === 'emoji' ? reference : (icon?.name ?? reference);
  const title = icon && icon.kind !== 'emoji' ? `${label} · ${setName(icon.kind)}` : label;
  return (
    <button
      type="button"
      className="dmx-icon-button"
      aria-label={label}
      title={title}
      disabled={disabled}
      onClick={() => onPick(reference)}
    >
      {icon?.kind === 'emoji' ? (
        <span aria-hidden="true">{icon.text}</span>
      ) : (
        <IconGlyph icon={reference} size={20} />
      )}
    </button>
  );
}
