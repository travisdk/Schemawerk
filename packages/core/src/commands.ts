// Copyright (c) 2026 Henrik Juhl. All rights reserved.
// Bevidst over 250 linjer: filen samler kernens primitive kommandoer, som hører sammen
// (samme hjælpere, samme invers-mønster); en opdeling ville sprede ét ansvar.
import type {
  DiagramDocument,
  DiagramEdge,
  DiagramNode,
  DocumentMetadata,
  ElementStyle,
  JsonValue,
} from './model';
import { t } from './messages';

/**
 * Command pattern: en kommando anvendes på et (uforanderligt) dokument og returnerer
 * både det nye dokument og den kommando der fortryder ændringen. Den omvendte
 * kommandos egen inverse er igen "gentag", så undo/redo bliver symmetrisk.
 */
export interface Command {
  readonly label: string;
  apply(doc: DiagramDocument): CommandResult;
}

export interface CommandResult {
  readonly doc: DiagramDocument;
  readonly inverse: Command;
}

export class CommandError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CommandError';
  }
}

function indexOfNode(doc: DiagramDocument, id: string): number {
  const index = doc.nodes.findIndex((n) => n.id === id);
  if (index < 0) throw new CommandError(t('error.nodeNotFound', { id }));
  return index;
}

function indexOfEdge(doc: DiagramDocument, id: string): number {
  const index = doc.edges.findIndex((e) => e.id === id);
  if (index < 0) throw new CommandError(t('error.edgeNotFound', { id }));
  return index;
}

function insertAt<T>(list: readonly T[], item: T, index?: number): T[] {
  const copy = list.slice();
  const at = index === undefined ? copy.length : Math.max(0, Math.min(index, copy.length));
  copy.splice(at, 0, item);
  return copy;
}

function removeAt<T>(list: readonly T[], index: number): T[] {
  const copy = list.slice();
  copy.splice(index, 1);
  return copy;
}

function replaceAt<T>(list: readonly T[], index: number, item: T): T[] {
  const copy = list.slice();
  copy[index] = item;
  return copy;
}

export function insertNode(
  node: DiagramNode,
  index?: number,
  label = t('command.insertNode'),
): Command {
  return {
    label,
    apply(doc) {
      if (doc.nodes.some((n) => n.id === node.id)) {
        throw new CommandError(t('error.nodeIdExists', { id: node.id }));
      }
      return {
        doc: { ...doc, nodes: insertAt(doc.nodes, node, index) },
        inverse: removeNode(node.id, label),
      };
    },
  };
}

export function removeNode(id: string, label = t('command.removeNode')): Command {
  return {
    label,
    apply(doc) {
      const index = indexOfNode(doc, id);
      const node = doc.nodes[index] as DiagramNode;
      return {
        doc: { ...doc, nodes: removeAt(doc.nodes, index) },
        inverse: insertNode(node, index, label),
      };
    },
  };
}

export function insertEdge(
  edge: DiagramEdge,
  index?: number,
  label = t('command.insertEdge'),
): Command {
  return {
    label,
    apply(doc) {
      if (doc.edges.some((e) => e.id === edge.id)) {
        throw new CommandError(t('error.edgeIdExists', { id: edge.id }));
      }
      indexOfNode(doc, edge.source);
      indexOfNode(doc, edge.target);
      return {
        doc: { ...doc, edges: insertAt(doc.edges, edge, index) },
        inverse: removeEdge(edge.id, label),
      };
    },
  };
}

export function removeEdge(id: string, label = t('command.removeEdge')): Command {
  return {
    label,
    apply(doc) {
      const index = indexOfEdge(doc, id);
      const edge = doc.edges[index] as DiagramEdge;
      return {
        doc: { ...doc, edges: removeAt(doc.edges, index) },
        inverse: insertEdge(edge, index, label),
      };
    },
  };
}

/** Skifter en kants type (fx fra association til generalisering). */
export function setEdgeType(id: string, type: string, label = t('command.setEdgeType')): Command {
  return {
    label,
    apply(doc) {
      const index = indexOfEdge(doc, id);
      const edge = doc.edges[index] as DiagramEdge;
      return {
        doc: { ...doc, edges: replaceAt(doc.edges, index, { ...edge, type }) },
        inverse: setEdgeType(id, edge.type, label),
      };
    },
  };
}

/** Sætter (eller fjerner, ved undefined) ét felt i kantens data. */
export function setEdgeData(
  id: string,
  key: string,
  value: JsonValue | undefined,
  label = t('command.updateEdge'),
): Command {
  return {
    label,
    apply(doc) {
      const index = indexOfEdge(doc, id);
      const edge = doc.edges[index] as DiagramEdge;
      const previous = Object.prototype.hasOwnProperty.call(edge.data, key)
        ? edge.data[key]
        : undefined;
      const { [key]: _removed, ...rest } = edge.data;
      const data = value === undefined ? rest : { ...rest, [key]: value };
      return {
        doc: { ...doc, edges: replaceAt(doc.edges, index, { ...edge, data }) },
        inverse: setEdgeData(id, key, previous, label),
      };
    },
  };
}

export function setNodeText(id: string, text: string, label = t('command.setNodeText')): Command {
  return {
    label,
    apply(doc) {
      const index = indexOfNode(doc, id);
      const node = doc.nodes[index] as DiagramNode;
      return {
        doc: { ...doc, nodes: replaceAt(doc.nodes, index, { ...node, text }) },
        inverse: setNodeText(id, node.text, label),
      };
    },
  };
}

/** Sætter (eller fjerner, ved undefined) ét felt i nodens data. */
export function setNodeData(
  id: string,
  key: string,
  value: JsonValue | undefined,
  label = t('command.updateNode'),
): Command {
  return {
    label,
    apply(doc) {
      const index = indexOfNode(doc, id);
      const node = doc.nodes[index] as DiagramNode;
      const previous = Object.prototype.hasOwnProperty.call(node.data, key)
        ? node.data[key]
        : undefined;
      const { [key]: _removed, ...rest } = node.data;
      const data = value === undefined ? rest : { ...rest, [key]: value };
      return {
        doc: { ...doc, nodes: replaceAt(doc.nodes, index, { ...node, data }) },
        inverse: setNodeData(id, key, previous, label),
      };
    },
  };
}

/** Felter der sættes i én nodes data; undefined fjerner feltet. */
export type DataPatch = Readonly<Record<string, JsonValue | undefined>>;

/**
 * Sætter felter i flere noders data i ét gennemløb af dokumentet (fx
 * positioner, når mange noder flyttes). Felterne lægges sidst i data, som
 * ved setNodeData.
 */
export function patchNodes(
  patches: ReadonlyMap<string, DataPatch>,
  label = t('command.updateNode'),
): Command {
  return {
    label,
    apply(doc) {
      const inverse = new Map<string, DataPatch>();
      const nodes = doc.nodes.map((node) => {
        const patch = patches.get(node.id);
        if (!patch) return node;
        const data: Record<string, JsonValue> = {};
        for (const [key, value] of Object.entries(node.data))
          if (!(key in patch)) data[key] = value;
        const previous: Record<string, JsonValue | undefined> = {};
        for (const [key, value] of Object.entries(patch)) {
          previous[key] = Object.prototype.hasOwnProperty.call(node.data, key)
            ? node.data[key]
            : undefined;
          if (value !== undefined) data[key] = value;
        }
        inverse.set(node.id, previous);
        return { ...node, data };
      });
      for (const id of patches.keys())
        if (!inverse.has(id)) throw new CommandError(t('error.nodeNotFound', { id }));
      return { doc: { ...doc, nodes }, inverse: patchNodes(inverse, label) };
    },
  };
}

/** Sætter hele stilen for et element; undefined fjerner den. */
export function setStyle(
  elementId: string,
  style: ElementStyle | undefined,
  label = t('command.setStyle'),
): Command {
  return {
    label,
    apply(doc) {
      const previous = doc.styles[elementId];
      const { [elementId]: _removed, ...rest } = doc.styles;
      const empty = style === undefined || Object.keys(style).length === 0;
      const styles = empty ? rest : { ...rest, [elementId]: style };
      return {
        doc: { ...doc, styles },
        inverse: setStyle(elementId, previous, label),
      };
    },
  };
}

export function setMetadata(
  patch: Partial<DocumentMetadata>,
  label = t('command.setMetadata'),
): Command {
  return {
    label,
    apply(doc) {
      const previous: { -readonly [K in keyof DocumentMetadata]?: DocumentMetadata[K] } = {};
      for (const key of Object.keys(patch) as (keyof DocumentMetadata)[]) {
        Object.assign(previous, { [key]: doc.metadata[key] });
      }
      return {
        doc: { ...doc, metadata: { ...doc.metadata, ...patch } },
        inverse: setMetadata(previous, label),
      };
    },
  };
}

/**
 * Samler flere kommandoer til ét trin i historikken. Den inverse anvender
 * delkommandoernes inverse i omvendt rækkefølge, så indekser genskabes præcist.
 */
export function composite(label: string, commands: readonly Command[]): Command {
  return {
    label,
    apply(doc) {
      let current = doc;
      const inverses: Command[] = [];
      for (const command of commands) {
        const result = command.apply(current);
        current = result.doc;
        inverses.push(result.inverse);
      }
      return { doc: current, inverse: composite(label, inverses.reverse()) };
    },
  };
}
