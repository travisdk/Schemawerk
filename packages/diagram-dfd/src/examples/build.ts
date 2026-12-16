// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  createDocument,
  EXAMPLE_TIMESTAMP,
  serializeDocument,
  withStableIds,
  type DiagramDocument,
} from '@schemawerk/core';
import { addElement, connectFlow } from '../commands';
import { arrangeDfd } from '../arrange';
import { DFD_TYPE_ID, EXTERNAL_NODE, PROCESS_NODE, STORE_NODE, portId } from '../constants';
import { setNotation, type Notation } from '../notation';

/** `p` proces, `s` datalager, `e` ekstern enhed; `in` er nøglen på den proces elementet ligger i. */
export interface ElementSpec {
  readonly key: string;
  readonly kind: 'p' | 's' | 'e';
  readonly name: string;
  readonly in?: string;
}

/** Fra, til og dataenes navn. */
export type FlowSpec = readonly [string, string, string];

export interface ExampleSpec {
  readonly id: string;
  readonly title: string;
  readonly notation: Notation;
  readonly elements: readonly ElementSpec[];
  readonly flows: readonly FlowSpec[];
  /** Strømme fra kanten ind i et underdiagram: forælderstrømmens navn, og elementet indeni. */
  readonly attach: readonly (readonly [string, string])[];
}

const TYPES = { p: PROCESS_NODE, s: STORE_NODE, e: EXTERNAL_NODE } as const;

function elements(spec: ExampleSpec, doc: DiagramDocument, ids: Map<string, string>) {
  return spec.elements.reduce((current, element) => {
    const parent = element.in ? (ids.get(element.in) ?? null) : null;
    const made = addElement(current, {
      type: TYPES[element.kind],
      parent,
      text: element.name,
      at: { x: 0, y: 0 },
    });
    ids.set(element.key, made.nodeId);
    return made.command.apply(current).doc;
  }, doc);
}

function flows(spec: ExampleSpec, doc: DiagramDocument, ids: ReadonlyMap<string, string>) {
  let current = doc;
  const edges = new Map<string, string>();
  const add = (source: string, target: string, scope: string | null, label?: string) => {
    const made = connectFlow(current, source, target, scope, label ? { label } : {});
    if (!made) throw new Error(`Example ${spec.id}: cannot connect ${source} and ${target}`);
    current = made.command.apply(current).doc;
    return made.edgeId;
  };
  for (const [from, to, label] of spec.flows)
    edges.set(label, add(ids.get(from) ?? '', ids.get(to) ?? '', null, label));
  for (const [name, inner] of spec.attach) {
    const element = spec.elements.find((e) => e.key === inner);
    const scope = ids.get(element?.in ?? '') ?? null;
    add(portId(edges.get(name) ?? ''), ids.get(inner) ?? '', scope);
  }
  return current;
}

/** Hvert niveau arrangeret for sig. */
function arranged(doc: DiagramDocument): DiagramDocument {
  const scopes = new Set([null, ...doc.nodes.map((n) => (n.data.parent as string) ?? null)]);
  const places = new Map([...scopes].flatMap((scope) => [...arrangeDfd(doc, scope)]));
  return {
    ...doc,
    nodes: doc.nodes.map((n) => ({ ...n, data: { ...n.data, ...places.get(n.id) } })),
  };
}

/** Eksemplet som .swerk-indhold. */
export function buildExample(spec: ExampleSpec): unknown {
  const ids = new Map<string, string>();
  const empty = createDocument({ id: 'example', diagramType: DFD_TYPE_ID, title: spec.title });
  const notation = setNotation(empty, spec.notation);
  const start = notation ? notation.apply(empty).doc : empty;
  const doc = arranged(flows(spec, elements(spec, start, ids), ids));
  const times = { createdAt: EXAMPLE_TIMESTAMP, modifiedAt: EXAMPLE_TIMESTAMP };
  const stable = withStableIds(
    { ...doc, metadata: { ...doc.metadata, ...times } },
    `example-${spec.id}`,
  );
  return JSON.parse(serializeDocument(stable));
}
