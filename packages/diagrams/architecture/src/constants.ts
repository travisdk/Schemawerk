// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { ConnectionKind } from '@schemawerk/core';
import type { EdgeAppearance, EndStyle } from '@schemawerk/diagram-common';
import { t } from './messages';

export const ARCHITECTURE_TYPE_ID = 'architecture';
export const COMPONENT_NODE = 'arch.component';
export const PERSON_NODE = 'arch.person';
export const ZONE_NODE = 'arch.zone';
export const JUNCTION_NODE = 'arch.junction';

export const ARROW = 'arch.arrow';
export const BOTH = 'arch.both';
export const LINE = 'arch.line';

export const PERSON_ICON = 'lucide:user';

const appearance = (sourceEnd: EndStyle, targetEnd: EndStyle): EdgeAppearance => ({
  style: {
    line: 'solid',
    sourceEnd,
    targetEnd,
    labels: 'name',
    labelCaption: t('kind.textCaption'),
  },
});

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

/** Elementer der kan forbindes og ligge i en zone (alt undtagen zonen selv). */
export const isElement = (type: string) =>
  type === COMPONENT_NODE || type === PERSON_NODE || type === JUNCTION_NODE;
