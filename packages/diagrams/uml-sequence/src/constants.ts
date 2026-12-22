// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { ConnectionKind } from '@schemawerk/core';
import type { RelationStyle } from '@schemawerk/diagram-common';
import { t } from './messages';

export const UML_SEQUENCE_TYPE_ID = 'uml-sequence';
export const PARTICIPANT_NODE = 'uml.participant';
export const SEQ_ACTOR_NODE = 'uml.seq-actor';
export const SYNC_MESSAGE = 'uml.sync-message';
export const ASYNC_MESSAGE = 'uml.async-message';
export const REPLY_MESSAGE = 'uml.reply-message';

export interface MessageKind {
  readonly label: string;
  readonly hint: string;
  readonly style: RelationStyle;
  /** PlantUML-pil fra afsender til modtager. */
  readonly plantuml: string;
}

const caption = t('message.caption');

export const MESSAGES: Readonly<Record<string, MessageKind>> = {
  [SYNC_MESSAGE]: {
    label: t('message.sync'),
    hint: t('message.syncHint'),
    style: {
      line: 'solid',
      sourceEnd: 'none',
      targetEnd: 'filled-arrow',
      labels: 'name',
      labelCaption: caption,
    },
    plantuml: '->',
  },
  [ASYNC_MESSAGE]: {
    label: t('message.async'),
    hint: t('message.asyncHint'),
    style: {
      line: 'solid',
      sourceEnd: 'none',
      targetEnd: 'arrow',
      labels: 'name',
      labelCaption: caption,
    },
    plantuml: '->>',
  },
  [REPLY_MESSAGE]: {
    label: t('message.reply'),
    hint: t('message.replyHint'),
    style: {
      line: 'dashed',
      sourceEnd: 'none',
      targetEnd: 'arrow',
      labels: 'name',
      labelCaption: caption,
    },
    plantuml: '-->',
  },
};

/**
 * Reference til et andet forløb (UML "interaction use"): en ramme med
 * mærket «ref» hen over et udsnit af deltagerne. Den er en kant fra den
 * første til den sidste dækkede deltager, så den har sin plads i tiden som
 * en besked (kan flyttes, rammes ind og slettes på samme måde).
 */
export const REF_EDGE = 'uml.ref';

/** Dokumentindstilling (stilnøglen '@document'): aktiveringsbjælker slået fra. */
export const ACTIVATIONS_KEY = 'activations';

export const SEQUENCE_CONNECTION_KINDS: readonly ConnectionKind[] = Object.entries(MESSAGES).map(
  ([id, m]) => ({ id, label: m.label, hint: m.hint }),
);

/** Kombineret fragment (ramme om beskeder); noden er også rammens første gren. */
export const FRAGMENT_NODE = 'uml.fragment';
/** Ekstra gren i et alt-/par-fragment, adskilt af en stiplet linje. */
export const ELSE_NODE = 'uml.else';

export interface FragmentOperator {
  readonly label: string;
  /** Om fragmentet kan have flere grene (else). */
  readonly branches: boolean;
  /** Om man straks skal skrive en betingelse, når rammen oprettes. */
  readonly guard: boolean;
  /** Teksten er et navn (vises uden [ ]), ikke en betingelse. */
  readonly named?: boolean;
}

export const FRAGMENT_OPERATORS: Readonly<Record<string, FragmentOperator>> = {
  alt: { label: t('fragment.alt'), branches: true, guard: true },
  opt: { label: t('fragment.opt'), branches: false, guard: true },
  loop: { label: t('fragment.loop'), branches: false, guard: true },
  par: { label: t('fragment.par'), branches: true, guard: false },
  break: { label: t('fragment.break'), branches: false, guard: true },
  critical: { label: t('fragment.critical'), branches: false, guard: false },
  group: { label: t('fragment.group'), branches: false, guard: true, named: true },
};
