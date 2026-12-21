// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramDocument, DiagramLevels, LevelStep } from '@schemawerk/core';
import { CONTAINER } from './constants';
import { levelDocument } from './derived';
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

/** Navnet som en nøgle: små bogstaver, danske bogstaver omskrevet, og alt andet samlet i én bindestreg. */
export function slugOf(name: string): string {
  const plain = name
    .toLowerCase()
    .replace(/æ/g, 'ae')
    .replace(/ø/g, 'oe')
    .replace(/å/g, 'aa')
    .normalize('NFKD')
    .replace(/\p{M}/gu, '');
  return plain.replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'niveau';
}

/** Navnene fra systemet ned til niveauet, adskilt med «/» (fx `online-shop/api`). */
function pathKey(doc: DiagramDocument, scope: string): string {
  const byId = byIdOf(doc);
  const names: string[] = [];
  for (
    let node = byId.get(scope);
    node && names.length < 10;
    node = byId.get(ownerOf(node) ?? '')
  ) {
    names.unshift(slugOf(node.text));
  }
  return names.join('/');
}

/**
 * Nøglerne: `top` for systemkonteksten og stien af navne for de andre. To niveauer med samme nøgle får et
 * løbenummer fra den anden (`online-shop-2`), og `top` er reserveret, så et system der hedder «Top» ikke kolliderer.
 */
function keys(doc: DiagramDocument): Map<string | null, string> {
  const used = new Set<string>(['top']);
  const result = new Map<string | null, string>([[null, 'top']]);
  for (const scope of scopes(doc)) {
    if (scope === null) continue;
    const base = pathKey(doc, scope);
    let key = base;
    for (let n = 2; used.has(key); n++) key = `${base}-${n}`;
    used.add(key);
    result.set(scope, key);
  }
  return result;
}

export const c4Levels: DiagramLevels = {
  scopes,
  keys,
  scopeOf,
  path,
  opensOnDoubleClick,
  levelDocument,
};
