// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type {
  CodeClassChoices,
  CodeFilter,
  CodeLanguage,
  DiagramDocument,
  DiagramEdge,
  DiagramNode,
  JsonValue,
} from '@schemawerk/core';
import { CLASS_NODE, hasHiddenBases } from '@schemawerk/diagram-uml-class';
import { parseMember } from '../member-lines';
import { labelOf } from './mark';

/**
 * Mærkerne i et klassediagram: hver klasse fra koden husker sin nøgle (navnerum og navn), de
 * medlemmer koden leverede, og valgene (dem den bruger nu, og dem den først blev importeret med),
 * så en opdatering bruger de samme.
 */

export const classKey = (node: DiagramNode) =>
  `${typeof node.data.namespace === 'string' ? node.data.namespace : ''}.${node.text}`;

const lines = (node: DiagramNode, field: 'attributes' | 'operations'): string[] => {
  const value = node.data[field];
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
};
export const attributeLines = (node: DiagramNode) => lines(node, 'attributes');
export const operationLines = (node: DiagramNode) => lines(node, 'operations');

/** Navnet på et medlem (`+ Total: Money`, `+ Pay(a: int): void`, `Paid = 1`), med parametre for metoder. */
export function memberKey(line: string): string {
  const parsed = parseMember(line);
  const name = parsed?.name ?? line.split('=')[0]?.trim() ?? line;
  return parsed?.isOperation ? `${name}(${parsed.params.map((p) => p.type).join(',')})` : name;
}

export const markClassNode = (
  node: DiagramNode,
  settings: CodeClassChoices,
  imported: CodeClassChoices = settings,
): DiagramNode => ({
  ...node,
  data: {
    ...node.data,
    code: {
      key: classKey(node),
      members: [...attributeLines(node), ...operationLines(node)].map(memberKey),
      settings: settings as unknown as JsonValue,
      imported: imported as unknown as JsonValue,
    },
  },
});

export const markClassEdge = (edge: DiagramEdge): DiagramEdge => ({
  ...edge,
  data: { ...edge.data, code: { label: labelOf(edge), type: edge.type } },
});

export function markClassDocument(
  doc: DiagramDocument,
  settings: CodeClassChoices,
  imported: CodeClassChoices = settings,
): DiagramDocument {
  return {
    ...doc,
    nodes: doc.nodes.map((n) => (n.type === CLASS_NODE ? markClassNode(n, settings, imported) : n)),
    edges: doc.edges.map(markClassEdge),
  };
}

const object = (v: unknown) =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
const strings = (v: unknown) =>
  Array.isArray(v) ? v.filter((s): s is string => typeof s === 'string') : [];

/** Valg læst fra et mærke; ukendte eller manglende felter får standardværdien. */
function choicesFrom(value: unknown): CodeClassChoices | null {
  const found = object(value);
  if (!found) return null;
  const languages = strings(found.languages).filter(
    (l): l is CodeLanguage => l === 'csharp' || l === 'typescript',
  );
  return {
    languages: languages.length > 0 ? languages : ['csharp'],
    includePrivate: found.includePrivate === true,
    foldInherited: found.foldInherited === true,
    hideBases: found.hideBases === true,
    idReferences: found.idReferences === 'by-id' ? 'by-id' : 'association',
    hideForeignKeys: found.hideForeignKeys !== false,
    // Diagrammer uden et husket fokus er lavet, da domænemodellen var standard.
    filter: { focus: 'domain', ...(object(found.filter) as CodeFilter | null) },
  };
}

/** Diagrammets valg nu og ved første import, eller null for et diagram uden mærker. */
export function classChoicesOf(
  doc: DiagramDocument,
): { current: CodeClassChoices; imported: CodeClassChoices } | null {
  for (const node of doc.nodes) {
    const mark = object(node.data.code);
    const current = choicesFrom(mark?.settings);
    // Skjul-tilstanden er diagrammets egen, også hvis den er ændret i værktøjslinjen siden importen.
    if (current) {
      const imported = choicesFrom(mark?.imported) ?? current;
      return { current: { ...current, hideBases: hasHiddenBases(doc) }, imported };
    }
  }
  return null;
}
