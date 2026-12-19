// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { isPlainObject } from './validation';
import type { RawDocument } from './migrations';

/** Teksten der markerer en association, som kun kendes på et id-felt (kan også sættes i hånden). */
export const BY_ID = '«by id»';

/**
 * Relationstypen «Reference by id» findes ikke mere: en klasse, der peger på en anden, er en almindelig
 * association. Gamle filer konverteres ved åbning til en association med «by id», så intet går tabt.
 */
function upgradeEdge(edge: unknown): unknown {
  if (!isPlainObject(edge) || edge.type !== 'uml.id-reference') return edge;
  const data = isPlainObject(edge.data) ? edge.data : {};
  const label = typeof data.label === 'string' ? data.label.replace(/^«id»/, BY_ID) : BY_ID;
  return { ...edge, type: 'uml.directed-association', data: { ...data, label } };
}

export function upgradeLegacyEdges(raw: RawDocument): RawDocument {
  const upgrade = (list: unknown) => (Array.isArray(list) ? list.map(upgradeEdge) : list);
  const hidden = upgradeHidden(raw.hidden, upgrade);
  return { ...raw, edges: upgrade(raw.edges), ...(hidden === undefined ? {} : { hidden }) };
}

function upgradeHidden(hidden: unknown, upgrade: (list: unknown) => unknown): unknown {
  if (!isPlainObject(hidden)) return hidden;
  return { ...hidden, edges: upgrade(hidden.edges) };
}
