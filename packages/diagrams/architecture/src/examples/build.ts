// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  createDocument,
  EXAMPLE_TIMESTAMP,
  localized,
  withStableIds,
  type Command,
  type DiagramDocument,
} from '@schemawerk/core';
import { moveNodes } from '@schemawerk/diagram-common';
import { arrangeArchitecture } from '../arrange';
import { addElement, connect, setLinkText } from '../commands';
import {
  ARCHITECTURE_TYPE_ID,
  ARROW,
  BOTH,
  COMPONENT_NODE,
  PERSON_NODE,
  ZONE_NODE,
} from '../constants';
import type { ArchitectureExample, ExampleElement, ExampleZone } from './sources';

type Text = (value: Readonly<Record<string, string>>) => string;

const AT = { at: { x: 0, y: 0 }, exact: true } as const;

function zoneCommand(doc: DiagramDocument, zone: ExampleZone, text: Text): Command {
  return addElement(doc, ZONE_NODE, {
    ...AT,
    id: zone.id,
    text: text(zone.name),
    ...(zone.in ? { zone: zone.in } : {}),
    ...(zone.color ? { color: zone.color } : {}),
  }).command;
}

function elementCommand(doc: DiagramDocument, item: ExampleElement, text: Text): Command {
  return addElement(doc, item.person ? PERSON_NODE : COMPONENT_NODE, {
    ...AT,
    id: item.id,
    text: text(item.name),
    ...(item.note ? { description: text(item.note) } : {}),
    ...(item.icon ? { icon: `lucide:${item.icon}` } : {}),
    ...(item.in ? { zone: item.in } : {}),
    ...(item.color ? { color: item.color } : {}),
  }).command;
}

/** Bygger et eksempel med typens egne kommandoer og arrangering (faste id'er). */
export function buildArchitectureExample(
  example: ArchitectureExample,
  locale: string,
): DiagramDocument {
  const text = (value: Readonly<Record<string, string>>) => localized(value, locale);
  let doc = createDocument({
    id: example.id,
    diagramType: ARCHITECTURE_TYPE_ID,
    title: text(example.title),
    now: EXAMPLE_TIMESTAMP,
  });
  const apply = (command: Command) => (doc = command.apply(doc).doc);
  for (const zone of example.zones) apply(zoneCommand(doc, zone, text));
  for (const item of example.elements) apply(elementCommand(doc, item, text));
  for (const link of example.links) {
    const result = connect(doc, link.from, link.to, link.both ? BOTH : ARROW);
    if (!result) throw new Error(`Bad link in example ${example.id}`);
    apply(result.command);
    const label = link.label && setLinkText(doc, result.edgeId, text(link.label));
    if (label) apply(label);
  }
  const arranged = moveNodes(doc, arrangeArchitecture(doc));
  if (arranged) apply(arranged);
  const metadata = {
    title: text(example.title),
    createdAt: EXAMPLE_TIMESTAMP,
    modifiedAt: EXAMPLE_TIMESTAMP,
  };
  return withStableIds({ ...doc, metadata }, `example-${example.id}`);
}
