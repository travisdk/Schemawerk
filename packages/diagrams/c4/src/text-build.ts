// Copyright (c) 2026 Henrik Juhl. All rights reserved.
// Bygger et dokument af et TextDiagram. Elementerne oprettes efter niveau, så ejer og grænse findes først.
import { createDocument, createId, type Command, type DiagramDocument } from '@schemawerk/core';
import { arrangeC4 } from './arrange';
import { settleFrames } from './frames';
import { moveNodes } from '@schemawerk/diagram-common';
import { addElement, connect, setLinkText } from './commands';
import {
  ARROW,
  BOTH,
  BOUNDARY,
  C4_TYPE_ID,
  COMPONENT,
  CONTAINER,
  PERSON,
  SYSTEM,
} from './constants';
import { setLegend } from './legend';
import { c4Levels } from './levels';
import { t } from './messages';
import {
  rankOfItem,
  type TextBoundary,
  type TextDiagram,
  type TextItem,
  type TextRelation,
} from './text-model';

interface Placed {
  readonly item: TextItem;
  readonly zone: TextBoundary | null;
}

function flatten(items: readonly TextItem[], zone: TextBoundary | null): Placed[] {
  return items.flatMap((item) => {
    const here: Placed = { item, zone };
    return item.tag === 'boundary' ? [here, ...flatten(item.items, item)] : [here];
  });
}

const TYPE_OF = { person: PERSON, system: SYSTEM, container: CONTAINER, component: COMPONENT };
const AT = { x: 0, y: 0 };

interface Build {
  doc: DiagramDocument;
  /** Alias → id i dokumentet. */
  readonly ids: Map<string, string>;
  /** Ejeren af hver grænse: systemet for en systemgrænse, containeren for en containergrænse. */
  readonly owners: Map<string, string | null>;
  readonly warnings: string[];
}

/** Anvender en kommando; tager også resultatet af et element-kald (`{ command, nodeId }`). */
const apply = (build: Build, made: Command | { readonly command: Command }) => {
  const command = 'command' in made ? made.command : made;
  build.doc = command.apply(build.doc).doc;
};

/** Et system eller en container med det navn på det niveau; oprettes, hvis ingen findes endnu. */
function ownerNamed(
  build: Build,
  type: string,
  name: string,
  scope: string | null,
  zone: string | null,
) {
  const found = build.doc.nodes.find(
    (n) => n.type === type && n.text === name && (scope === null || n.data.owner === scope),
  );
  if (found) return found.id;
  const id = createId('n');
  apply(
    build,
    addElement(build.doc, type, { id, at: AT, exact: true, scope, text: name, zone }).command,
  );
  return id;
}

function place(build: Build, { item, zone }: Placed) {
  const zoneId = zone ? (build.ids.get(zone.alias) ?? null) : null;
  const parentOwner = zone ? (build.owners.get(zone.alias) ?? null) : null;
  if (item.tag === 'element') {
    if (build.ids.has(item.alias)) return duplicate(build, item.alias);
    const id = item.alias || createId('n');
    const scope = item.kind === 'person' || item.kind === 'system' ? null : parentOwner;
    apply(
      build,
      addElement(build.doc, TYPE_OF[item.kind], {
        id,
        at: AT,
        exact: true,
        scope,
        text: item.name,
        technology: item.technology,
        description: item.description,
        external: item.external,
        shape: item.shape,
        zone: zoneId,
      }),
    );
    build.ids.set(item.alias, id);
    return;
  }
  if (build.ids.has(item.alias)) return duplicate(build, item.alias);
  let owner: string | null = null;
  if (item.kind === 'system') owner = ownerNamed(build, SYSTEM, item.name, null, zoneId);
  if (item.kind === 'container')
    owner = ownerNamed(build, CONTAINER, item.name, parentOwner, zoneId);
  const id = item.alias || createId('n');
  apply(
    build,
    addElement(build.doc, BOUNDARY, {
      id,
      at: AT,
      text: item.name,
      boundaryKind: item.kind,
      scope: owner,
      zone: zoneId,
    }),
  );
  build.ids.set(item.alias, id);
  build.owners.set(item.alias, owner);
}

function duplicate(build: Build, alias: string) {
  build.warnings.push(t('import.duplicate', { alias }));
}

function relate(build: Build, relation: TextRelation) {
  const from = build.ids.get(relation.from);
  const to = build.ids.get(relation.to);
  const made = from && to ? connect(build.doc, from, to, relation.both ? BOTH : ARROW) : null;
  if (!made) {
    build.warnings.push(t('import.unknownRelation', { from: relation.from, to: relation.to }));
    return;
  }
  apply(build, made.command);
  const label = setLinkText(
    build.doc,
    made.edgeId,
    JSON.stringify({ label: relation.label, technology: relation.technology }),
  );
  if (label) apply(build, label);
}

/** Et dokument ud fra et TextDiagram; placeringen lægges ud med arrangeringen pr. niveau. */
export function documentOf(
  diagram: TextDiagram,
  untitled: string,
): { doc: DiagramDocument; warnings: string[] } {
  const build: Build = {
    doc: createDocument({
      id: createId('doc'),
      diagramType: C4_TYPE_ID,
      title: diagram.title || untitled,
    }),
    ids: new Map(),
    owners: new Map(),
    warnings: [],
  };
  const placed = flatten(diagram.items, null).sort(
    (a, b) => rankOfItem(a.item) - rankOfItem(b.item),
  );
  for (const p of placed) place(build, p);
  for (const relation of diagram.relations) relate(build, relation);
  if (diagram.legend) {
    const legend = setLegend(build.doc, true);
    if (legend) apply(build, legend);
  }
  for (const scope of c4Levels.scopes(build.doc)) {
    const moved = moveNodes(build.doc, arrangeC4(build.doc, scope));
    if (moved) apply(build, moved);
  }
  const settled = settleFrames(build.doc);
  if (settled) apply(build, settled);
  return { doc: build.doc, warnings: build.warnings };
}
