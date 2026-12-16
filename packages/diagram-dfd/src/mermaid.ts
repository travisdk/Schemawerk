// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramDocument, DiagramNode, TextExport } from '@schemawerk/core';
import { EXTERNAL_NODE, STORE_NODE } from './constants';
import { t } from './messages';
import { boundaryOf, flowName, isDecomposed, nodesAt, numberOf } from './model';
import { notationOf } from './notation';

const quoted = (text: string) => `"${text.replace(/"/g, '#quot;').replace(/\n/g, ' ')}"`;

function shape(doc: DiagramDocument, node: DiagramNode): string {
  if (node.type === EXTERNAL_NODE) return `[${quoted(node.text)}]`;
  const label = quoted(`${numberOf(doc, node)} ${node.text}`);
  if (node.type === STORE_NODE) return `[(${label})]`;
  return notationOf(doc) === 'yourdon' ? `((${label}))` : `(${label})`;
}

/** Elementerne på et niveau; en nedbrudt proces bliver en `subgraph` med sit underdiagram. */
function levelLines(
  doc: DiagramDocument,
  scope: string | null,
  ids: ReadonlyMap<string, string>,
  indent: string,
): string[] {
  return nodesAt(doc, scope).flatMap((node) => {
    const id = ids.get(node.id) ?? '';
    if (!isDecomposed(doc, node.id)) return [`${indent}${id}${shape(doc, node)}`];
    return [
      `${indent}subgraph ${id} [${quoted(`${numberOf(doc, node)} ${node.text}`)}]`,
      ...levelLines(doc, node.id, ids, `${indent}  `),
      `${indent}end`,
    ];
  });
}

const lost = () => [t('export.lostLayout'), t('export.lostSymbols'), t('export.lostLevels')];

/**
 * Dataflowdiagrammet som Mermaid-flowchart. En strøm, der er ført videre i et underdiagram, skrives
 * kun som de videreførte strømme.
 */
export function toMermaidDfd(doc: DiagramDocument): string {
  const ids = new Map(doc.nodes.map((n, i) => [n.id, `n${i + 1}`]));
  const refined = new Set(doc.edges.map(boundaryOf));
  const flows = doc.edges
    .filter((e) => !refined.has(e.id))
    .map((e) => {
      const name = flowName(e);
      const arrow = name ? `-->|${quoted(name)}|` : '-->';
      return `  ${ids.get(e.source)} ${arrow} ${ids.get(e.target)}`;
    });
  return [
    ...lost().map((line) => `%% ${line}`),
    'flowchart TD',
    ...levelLines(doc, null, ids, '  '),
    ...flows,
    '',
  ].join('\n');
}

export const dfdTextExports: readonly TextExport[] = [
  {
    id: 'mermaid',
    label: 'Mermaid',
    extension: 'mmd',
    mimeType: 'text/plain',
    export: toMermaidDfd,
    exportWarnings: lost,
  },
];
