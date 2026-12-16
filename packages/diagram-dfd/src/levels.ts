// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramDocument, DiagramLevels, LevelStep } from '@schemawerk/core';
import { t } from './messages';
import { isDecomposed, levelOf, nodeById, nodesAt, numberOf, parentOf, ownNumber } from './model';

/** Stien fra det øverste niveau ned til `scope`. */
function path(doc: DiagramDocument, scope: string | null): LevelStep[] {
  const steps: LevelStep[] = [];
  const seen = new Set<string>();
  for (let node = nodeById(doc, scope); node && !seen.has(node.id);) {
    seen.add(node.id);
    steps.unshift({ id: node.id, label: `${numberOf(doc, node)} ${node.text}` });
    node = nodeById(doc, parentOf(node));
  }
  return [{ id: null, label: t('levels.top') }, ...steps];
}

/** Niveauerne i rækkefølge: det øverste, og efter hver nedbrudt proces dens underdiagram, depth-first. */
function scopes(doc: DiagramDocument): (string | null)[] {
  const out: (string | null)[] = [null];
  const visit = (parent: string | null) => {
    const decomposed = nodesAt(doc, parent)
      .filter((n) => isDecomposed(doc, n.id))
      .sort((a, b) => ownNumber(a) - ownNumber(b));
    for (const node of decomposed) {
      out.push(node.id);
      visit(node.id);
    }
  };
  visit(null);
  return out;
}

export const dfdLevels: DiagramLevels = {
  scopes,
  scopeOf(doc, id) {
    const node = nodeById(doc, id);
    if (node) return parentOf(node);
    const edge = doc.edges.find((e) => e.id === id);
    return edge ? levelOf(doc, edge) : undefined;
  },
  path,
};
