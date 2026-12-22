// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { ColorChoice } from '@schemawerk/core';
import { COLOR_IDS, colorSwatch } from '@schemawerk/diagram-common';
import { t } from './messages';

export { colorOf, colorPaint, COLOR_IDS, type ColorId } from '@schemawerk/diagram-common';

/** Det faste farvesæt fra Arkitekturoversigten; C4-farverne er standard, og de kan vælges til. */
export const COLOR_CHOICES: readonly ColorChoice[] = COLOR_IDS.map((id) => ({
  id,
  label: t(`color.${id}`),
  light: colorSwatch(id, 'light'),
  dark: colorSwatch(id, 'dark'),
}));
