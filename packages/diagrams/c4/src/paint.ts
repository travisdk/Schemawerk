// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { ThemeName } from '@schemawerk/core';
import { colorOf, colorPaint, UML_THEME } from '@schemawerk/diagram-common';
import type { BoxData, BoxKind } from './measure';

/** Kant, fyld og tekst for et element i ét tema. */
export interface Paint {
  readonly line: string;
  readonly fill: string;
  readonly ink: string;
}

/** C4's standardfarver (Simon Brown): mørkeblå personer, blå systemer og containere, lys blå komponenter. */
const DEFAULT: Readonly<Record<ThemeName, Readonly<Record<BoxKind, Paint>>>> = {
  light: {
    person: { line: '#08427b', fill: '#08427b', ink: '#ffffff' },
    system: { line: '#1168bd', fill: '#1168bd', ink: '#ffffff' },
    container: { line: '#438dd5', fill: '#438dd5', ink: '#ffffff' },
    component: { line: '#85bbf0', fill: '#85bbf0', ink: '#0b2a4a' },
  },
  dark: {
    person: { line: '#1f5aa6', fill: '#1f5aa6', ink: '#ffffff' },
    system: { line: '#2b7fd9', fill: '#2b7fd9', ink: '#ffffff' },
    container: { line: '#3f7fc4', fill: '#3f7fc4', ink: '#ffffff' },
    component: { line: '#5e8fbd', fill: '#5e8fbd', ink: '#eaf3fc' },
  },
};

/** Eksterne elementer er grå; et valgt farvesæt vinder over begge. */
const EXTERNAL: Readonly<Record<ThemeName, Paint>> = {
  light: { line: '#999999', fill: '#999999', ink: '#ffffff' },
  dark: { line: '#6b6b6b', fill: '#6b6b6b', ink: '#ffffff' },
};

export function paintFor(data: BoxData, theme: ThemeName): Paint {
  const chosen = colorOf(data.color);
  if (chosen) {
    const p = colorPaint(chosen, theme);
    return { line: p.line, fill: p.fill, ink: p.line };
  }
  if (data.external) return EXTERNAL[theme];
  return DEFAULT[theme][data.kind];
}

/** Grænsens kant og tekst i temaet (de stiplede rammer). */
export function boundaryPaint(theme: ThemeName) {
  const c = UML_THEME[theme];
  return { line: c.border, ink: c.ink };
}
