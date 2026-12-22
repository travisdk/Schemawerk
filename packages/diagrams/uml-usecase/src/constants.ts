// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { ConnectionKind } from '@schemawerk/core';
import type { EdgeAppearance } from '@schemawerk/diagram-common';
import { t } from './messages';

export const UML_USECASE_TYPE_ID = 'uml-usecase';
export const ACTOR_NODE = 'uml.actor';
export const USECASE_NODE = 'uml.usecase';
export const SYSTEM_NODE = 'uml.system';

export const ASSOCIATION = 'uml.uc-association';
export const INCLUDE = 'uml.include';
export const EXTEND = 'uml.extend';
export const GENERALIZATION = 'uml.uc-generalization';

export interface UseCaseRelation extends EdgeAppearance {
  readonly label: string;
  readonly hint?: string;
}

export const USECASE_RELATIONS: Readonly<Record<string, UseCaseRelation>> = {
  [ASSOCIATION]: {
    label: t('relation.association'),
    hint: t('relation.associationHint'),
    style: { line: 'solid', sourceEnd: 'none', targetEnd: 'none', labels: 'name' },
  },
  [INCLUDE]: {
    label: t('relation.include'),
    hint: t('relation.includeHint'),
    style: { line: 'dashed', sourceEnd: 'none', targetEnd: 'arrow', labels: 'none' },
    fixedLabel: '«include»',
  },
  [EXTEND]: {
    label: t('relation.extend'),
    hint: t('relation.extendHint'),
    style: { line: 'dashed', sourceEnd: 'none', targetEnd: 'arrow', labels: 'none' },
    fixedLabel: '«extend»',
  },
  [GENERALIZATION]: {
    label: t('relation.generalization'),
    hint: t('relation.generalizationHint'),
    style: { line: 'solid', sourceEnd: 'none', targetEnd: 'triangle', labels: 'none' },
  },
};

export const USECASE_CONNECTION_KINDS: readonly ConnectionKind[] = Object.entries(
  USECASE_RELATIONS,
).map(([id, r]) => ({ id, label: r.label, ...(r.hint ? { hint: r.hint } : {}) }));
