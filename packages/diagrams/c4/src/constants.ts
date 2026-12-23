// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { ConnectionKind } from '@schemawerk/core';
import type { EdgeAppearance, EndStyle } from '@schemawerk/diagram-common';
import { t } from './messages';

export const C4_TYPE_ID = 'c4';

export const PERSON = 'c4.person';
export const SYSTEM = 'c4.system';
export const CONTAINER = 'c4.container';
export const COMPONENT = 'c4.component';
export const BOUNDARY = 'c4.boundary';

/** Elementerne (ikke grænserne). */
export const ELEMENT_TYPES = [PERSON, SYSTEM, CONTAINER, COMPONENT] as const;

export const ARROW = 'c4.arrow';
export const BOTH = 'c4.both';
export const LINE = 'c4.line';

/** Containerens form: almindelig, database, kø, webbrowser eller mobilapp. */
export const SHAPES = ['box', 'database', 'queue', 'browser', 'mobile'] as const;
export type Shape = (typeof SHAPES)[number];

/** Grænsens slags: virksomhed (øverst), system (containere) eller container (komponenter). */
export const BOUNDARY_KINDS = ['enterprise', 'system', 'container'] as const;
export type BoundaryKind = (typeof BOUNDARY_KINDS)[number];

export const PERSON_ICON = 'lucide:user';

const appearance = (sourceEnd: EndStyle, targetEnd: EndStyle): EdgeAppearance => ({
  style: {
    line: 'solid',
    sourceEnd,
    targetEnd,
    labels: 'name',
    labelCaption: t('rel.caption'),
  },
});

/** Markerer en afledt relation: i kantens data og som navn på dens komponent. */
export const DERIVED = 'derived';
export const DERIVED_EDGE = 'c4.derived';

export const RELATIONS: Readonly<Record<string, EdgeAppearance>> = {
  [ARROW]: appearance('none', 'arrow'),
  [BOTH]: appearance('arrow', 'arrow'),
  [LINE]: appearance('none', 'none'),
};

export const CONNECTION_KINDS: readonly ConnectionKind[] = [
  { id: ARROW, label: t('kind.arrow'), hint: t('kind.arrowHint') },
  { id: BOTH, label: t('kind.both'), hint: t('kind.bothHint') },
  { id: LINE, label: t('kind.line'), hint: t('kind.lineHint') },
];

export const isElementType = (type: string) => (ELEMENT_TYPES as readonly string[]).includes(type);

/** Størrelsen på en ny, tom grænse. */
export const BOUNDARY_SIZE = { width: 240, height: 160 };
