// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { Icon } from './icons';

export function ToolButton(props: {
  label: string;
  title: string;
  icon?: string;
  /** Kun ikonet vises; navnet bliver det tilgængelige navn og står i værktøjstippet. */
  iconOnly?: boolean;
  disabled?: boolean;
  /** Til/fra-knap: om den er slået til. */
  pressed?: boolean;
  onClick(): void;
}) {
  const iconOnly = Boolean(props.iconOnly && props.icon);
  return (
    <button
      type="button"
      className={iconOnly ? 'dmx-button dmx-icon-button' : 'dmx-button'}
      title={props.title}
      aria-label={iconOnly ? props.label : undefined}
      disabled={props.disabled}
      aria-pressed={props.pressed}
      onClick={props.onClick}
    >
      <Icon name={props.icon} />
      {!iconOnly && props.label}
    </button>
  );
}
