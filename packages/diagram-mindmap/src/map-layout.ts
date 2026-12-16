// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { setNodeData, type Command, type DiagramDocument } from '@schemawerk/core';
import { ROOT_NODE } from './constants';
import { t } from './messages';

/** Hvordan hele mind map'et arrangeres: balanceret om roden, kun til højre eller som organisationsdiagram. */
export type MapLayout = 'balanced' | 'right' | 'org';

export const MAP_LAYOUTS: readonly MapLayout[] = ['balanced', 'right', 'org'];

/** Valget gemmes i rodens data (`layout`); manglende eller ukendt giver balanceret. */
export function layoutOf(doc: DiagramDocument): MapLayout {
  const value = doc.nodes.find((n) => n.type === ROOT_NODE)?.data.layout;
  return value === 'right' || value === 'org' ? value : 'balanced';
}

export function setMapLayout(doc: DiagramDocument, layout: MapLayout): Command | null {
  const root = doc.nodes.find((n) => n.type === ROOT_NODE);
  if (!root || layoutOf(doc) === layout) return null;
  return setNodeData(
    root.id,
    'layout',
    layout === 'balanced' ? undefined : layout,
    t('command.layout'),
  );
}
