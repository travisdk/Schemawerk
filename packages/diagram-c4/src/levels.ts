// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramDocument, DiagramLevels, LevelStep } from '@schemawerk/core';
import { CONTAINER } from './constants';
import { t } from './messages';
import { byIdOf, canOpen, isContainer, ownerOf } from './model';

/** Niveauerne i læserækkefølge: systemkonteksten, derefter hvert åbnbart system og hver container. */
function scopes(doc: DiagramDocument): (string | null)[] {
  const byId = byIdOf(doc);
  const openable = doc.nodes.filter((n) => canOpen(n)).map((n) => n.id);
  const systems = openable.filter((id) => !isContainer(byId.get(id)));
  const containers = doc.nodes.filter((n) => n.type === CONTAINER).map((n) => n.id);
  return [null, ...systems, ...containers];
}

/** Stien fra systemkonteksten ned til niveauet: system, og for en container også dens system. */
function path(doc: DiagramDocument, scope: string | null): LevelStep[] {
  const byId = byIdOf(doc);
  const steps: LevelStep[] = [{ id: null, label: t('levels.top') }];
  const node = scope === null ? undefined : byId.get(scope);
  if (!node) return steps;
  const owner = isContainer(node) ? ownerOf(node) : null;
  const parent = owner ? byId.get(owner) : undefined;
  if (parent) steps.push({ id: parent.id, label: parent.text });
  steps.push({ id: node.id, label: node.text });
  return steps;
}

/** Elementerne hører til deres eget niveau; en kant til det niveau den forbinder. */
function scopeOf(doc: DiagramDocument, id: string): string | null | undefined {
  const node = byIdOf(doc).get(id);
  if (node) return ownerOf(node);
  const edge = doc.edges.find((e) => e.id === id);
  if (!edge) return undefined;
  const byId = byIdOf(doc);
  return ownerOf(byId.get(edge.source)) ?? ownerOf(byId.get(edge.target));
}

/** Et dobbeltklik åbner et system (ikke eksterne) eller en container. */
function opensOnDoubleClick(doc: DiagramDocument, elementId: string): boolean {
  return canOpen(byIdOf(doc).get(elementId));
}

export const c4Levels: DiagramLevels = { scopes, scopeOf, path, opensOnDoubleClick };
