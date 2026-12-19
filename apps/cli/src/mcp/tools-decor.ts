// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { z } from 'zod';
import {
  categoryArg,
  iconArg,
  markerArg,
  readDocumentFile,
  setDecor,
  validateDocument,
  writeDocumentFile,
  type DecorChange,
} from '../ops';
import { defineTool, pathArg } from './tool';

const nodesArg = z
  .array(z.string().min(1))
  .min(1)
  .describe('Node ids or exact texts (several allowed)');

/** Fælles kørsel: læs, ændr, skriv (kun når noget ændrer sig) og returnér hvad der skete. */
function runDecor(path: string, nodes: readonly string[], change: DecorChange, label: string) {
  const result = setDecor(readDocumentFile(path), nodes, change);
  if (result.changed) writeDocumentFile(path, result.doc);
  const issues = validateDocument(result.doc);
  return {
    action: label,
    nodes,
    changed: result.changed,
    ...(issues.length > 0 ? { issues } : {}),
  };
}

export const setMarkerTool = defineTool({
  name: 'set_marker',
  title: 'Set marker',
  description:
    'Set a marker on mind map nodes. A marker is category:value, for example priority:1 to priority:9, progress:0/25/50/75/100, flag:red, star:yellow, face:happy, status:yes. A node has at most one marker per category, so setting one replaces the old.',
  schema: { path: pathArg, nodes: nodesArg, marker: z.string().min(1) },
  readOnly: false,
  run: ({ path, nodes, marker }) =>
    runDecor(path, nodes, { kind: 'marker', markerId: markerArg(marker) }, 'set marker'),
});

export const clearMarkerTool = defineTool({
  name: 'clear_marker',
  title: 'Clear marker category',
  description:
    'Remove the marker of one category from mind map nodes. Categories: priority, progress, flag, star, face, status.',
  schema: { path: pathArg, nodes: nodesArg, category: z.string().min(1) },
  readOnly: false,
  run: ({ path, nodes, category }) =>
    runDecor(
      path,
      nodes,
      { kind: 'clearCategory', category: categoryArg(category) },
      'clear marker',
    ),
});

export const setIconsTool = defineTool({
  name: 'set_icons',
  title: 'Add icons',
  description:
    'Add icons to mind map nodes, after the icons they already have. An icon is a Lucide icon name in kebab-case (for example "rocket" or "shield-check") or an emoji. In architecture overviews an element has one Lucide icon, which is replaced.',
  schema: { path: pathArg, nodes: nodesArg, icons: z.array(z.string().min(1)).min(1) },
  readOnly: false,
  run: ({ path, nodes, icons }) =>
    runDecor(path, nodes, { kind: 'icons', refs: icons.map(iconArg) }, 'add icons'),
});

export const clearIconsTool = defineTool({
  name: 'clear_icons',
  title: 'Clear icons',
  description: 'Remove all icons from mind map nodes or architecture elements. Markers stay.',
  schema: { path: pathArg, nodes: nodesArg },
  readOnly: false,
  run: ({ path, nodes }) => runDecor(path, nodes, { kind: 'clearIcons' }, 'clear icons'),
});

export const decorTools = [setMarkerTool, clearMarkerTool, setIconsTool, clearIconsTool];
