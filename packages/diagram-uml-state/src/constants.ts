// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { ConnectionKind } from '@schemawerk/core';
import type { EdgeAppearance } from '@schemawerk/uml-common';
import { t } from './messages';

export const UML_STATE_TYPE_ID = 'uml-state';
export const STATE_NODE = 'uml.state';
export const INITIAL_NODE = 'uml.initial';
export const FINAL_NODE = 'uml.final';
export const CHOICE_NODE = 'uml.choice';
export const TRANSITION = 'uml.transition';

export const PSEUDO_STATES = new Set([INITIAL_NODE, FINAL_NODE, CHOICE_NODE]);

export const TRANSITION_APPEARANCE: EdgeAppearance = {
  style: {
    line: 'solid',
    sourceEnd: 'none',
    targetEnd: 'arrow',
    labels: 'name',
    labelCaption: t('relation.transitionCaption'),
  },
};

export const STATE_CONNECTION_KINDS: readonly ConnectionKind[] = [
  { id: TRANSITION, label: t('relation.transition') },
];
