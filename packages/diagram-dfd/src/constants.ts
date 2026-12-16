// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { ConnectionKind } from '@schemawerk/core';
import { t } from './messages';

export const DFD_TYPE_ID = 'dfd';
export const PROCESS_NODE = 'dfd.process';
export const STORE_NODE = 'dfd.store';
export const EXTERNAL_NODE = 'dfd.external';
export const FLOW_EDGE = 'dfd.flow';
/** Findes kun i layoutet: rammen om et underdiagram og forælderens strømme på dens kant. */
export const FRAME_NODE = 'dfd.frame';
export const PORT_NODE = 'dfd.port';

export const FRAME_ID = 'frame';
const PORT_PREFIX = 'port:';

export const portId = (edgeId: string) => `${PORT_PREFIX}${edgeId}`;
/** Forælderstrømmens id, hvis id'et er en port; ellers null. */
export const portEdge = (id: string) =>
  id.startsWith(PORT_PREFIX) ? id.slice(PORT_PREFIX.length) : null;

export const DFD_CONNECTION_KINDS: readonly ConnectionKind[] = [
  { id: FLOW_EDGE, label: t('relation.flow'), hint: t('relation.flowHint') },
];
