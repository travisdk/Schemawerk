// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  createDocument,
  createId,
  insertNode,
  removeNode,
  setNodeText,
  type DiagramDocument,
  type EdgeLayout,
  type NodeLayout,
} from '@schemawerk/core';
import type { EditorDiagramType } from './types';

/**
 * En minimal diagramtype ("liste") til tests af editoren. Den viser at editoren
 * kun kender DiagramType-interfacet og ikke er bundet til mind maps.
 */
export const listType: EditorDiagramType = {
  id: 'list',
  displayName: 'Liste',
  createEmptyDocument: (options = {}) =>
    createDocument({
      id: options.id ?? createId('doc'),
      diagramType: 'list',
      title: options.title ?? 'Liste',
      nodes: [{ id: 'first', type: 'item', text: 'Første', data: {} }],
    }),
  layout(doc) {
    const nodes = new Map<string, NodeLayout>();
    doc.nodes.forEach((n, i) => {
      nodes.set(n.id, { id: n.id, x: 0, y: i * 40, width: 100, height: 30, data: {} });
    });
    return {
      nodes,
      edges: new Map<string, EdgeLayout>(),
      bounds: { x: 0, y: 0, width: 100, height: Math.max(30, doc.nodes.length * 40) },
    };
  },
  validate: (doc) =>
    doc.nodes.every((n) => n.type === 'item') ? [] : [{ path: 'nodes', message: 'Kun items' }],
  nodeComponents: {},
  keyboard: [
    {
      key: 'Enter',
      description: 'Nyt punkt',
      run(ctx) {
        const id = createId('n');
        const index = ctx.doc.nodes.findIndex((n) => n.id === ctx.selection) + 1;
        return {
          command: insertNode({ id, type: 'item', text: '', data: {} }, index, 'Nyt punkt'),
          select: id,
          edit: { nodeId: id, fresh: true },
        };
      },
    },
    {
      key: 'Delete',
      description: 'Slet',
      run: (ctx) =>
        ctx.selection && ctx.doc.nodes.length > 1
          ? { command: removeNode(ctx.selection), select: ctx.doc.nodes[0]?.id ?? null }
          : null,
    },
  ],
  editText(ctx, nodeId, text) {
    const node = ctx.doc.nodes.find((n) => n.id === nodeId);
    return node && node.text !== text.trim() ? setNodeText(nodeId, text.trim()) : null;
  },
  defaultSelection: (doc: DiagramDocument) => doc.nodes[0]?.id ?? null,
  textExports: [
    {
      id: 'plain',
      label: 'Tekst',
      extension: 'txt',
      mimeType: 'text/plain',
      export: (doc) => doc.nodes.map((n) => n.text).join('\n'),
    },
  ],
  textImports: [
    {
      id: 'plain',
      label: 'Tekst',
      extensions: ['txt'],
      import: (text) =>
        createDocument({
          id: 'imported',
          diagramType: 'list',
          title: 'Importeret',
          nodes: text
            .split('\n')
            .filter(Boolean)
            .map((t, i) => ({ id: `i${i}`, type: 'item', text: t, data: {} })),
        }),
    },
  ],
};
