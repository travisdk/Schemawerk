import type { ConnectionKind } from '@diagrammix/core';
import type { RelationStyle } from '@diagrammix/uml-common';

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

const caption = 'Besked, fx bestil(vare)';

export const MESSAGES: Readonly<Record<string, MessageKind>> = {
  [SYNC_MESSAGE]: {
    label: 'Synkron besked',
    hint: 'kald, venter på svar',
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
    label: 'Asynkron besked',
    hint: 'sendes uden at vente',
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
    label: 'Svar',
    hint: 'returværdi',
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

export const SEQUENCE_CONNECTION_KINDS: readonly ConnectionKind[] = Object.entries(MESSAGES).map(
  ([id, m]) => ({ id, label: m.label, hint: m.hint }),
);
