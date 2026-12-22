// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  createDocument,
  EXAMPLE_TIMESTAMP,
  localized,
  withStableIds,
  type Command,
  type DiagramDocument,
} from '@schemawerk/core';
import { arrangeC4 } from '../arrange';
import { settleFrames } from '../frames';
import { moveNodes } from '@schemawerk/diagram-common';
import { addElement, connect, setLinkText } from '../commands';
import {
  ARROW,
  BOUNDARY,
  BOTH,
  C4_TYPE_ID,
  COMPONENT,
  CONTAINER,
  PERSON,
  SYSTEM,
} from '../constants';
import { setLegend } from '../legend';
import { c4Levels } from '../levels';
import type { C4Example, ExampleNode } from './sources';

const TYPE_OF = {
  person: PERSON,
  system: SYSTEM,
  container: CONTAINER,
  component: COMPONENT,
  boundary: BOUNDARY,
} as const;

/** Bygger et eksempel med typens egne kommandoer (faste id'er og placeringer), så det er ens hver gang. */
export function buildC4Example(example: C4Example, locale: string): DiagramDocument {
  const text = (value: Readonly<Record<string, string>>) => localized(value, locale);
  let doc = createDocument({
    id: example.id,
    diagramType: C4_TYPE_ID,
    title: text(example.title),
    now: EXAMPLE_TIMESTAMP,
  });
  const apply = (command: Command) => (doc = command.apply(doc).doc);
  for (const node of example.nodes) apply(nodeCommand(doc, node, text));
  for (const link of example.links) {
    const result = connect(doc, link.from, link.to, link.both ? BOTH : ARROW);
    if (!result) throw new Error(`Bad link in example ${example.id}`);
    apply(result.command);
    const label = link.label ?? link.technology;
    if (label) {
      const json = JSON.stringify({
        label: link.label ? text(link.label) : '',
        technology: link.technology ? text(link.technology) : '',
      });
      const edit = setLinkText(doc, result.edgeId, json);
      if (edit) apply(edit);
    }
  }
  const legend = setLegend(doc, true);
  if (legend) apply(legend);
  for (const scope of c4Levels.scopes(doc)) {
    const moved = moveNodes(doc, arrangeC4(doc, scope));
    if (moved) apply(moved);
  }
  const settled = settleFrames(doc);
  if (settled) apply(settled);
  const metadata = {
    title: text(example.title),
    createdAt: EXAMPLE_TIMESTAMP,
    modifiedAt: EXAMPLE_TIMESTAMP,
  };
  return withStableIds({ ...doc, metadata }, `example-${example.id}`);
}

function nodeCommand(
  doc: DiagramDocument,
  node: ExampleNode,
  text: (v: Readonly<Record<string, string>>) => string,
): Command {
  return addElement(doc, TYPE_OF[node.kind], {
    id: node.id,
    at: node.at,
    exact: true,
    scope: node.owner ?? null,
    text: text(node.name),
    ...(node.technology ? { technology: text(node.technology) } : {}),
    ...(node.description ? { description: text(node.description) } : {}),
    ...(node.shape ? { shape: node.shape } : {}),
    ...(node.external ? { external: true } : {}),
    ...(node.icon ? { icon: `lucide:${node.icon}` } : {}),
    ...(node.zone ? { zone: node.zone } : {}),
    ...(node.boundaryKind ? { boundaryKind: node.boundaryKind } : {}),
  }).command;
}
