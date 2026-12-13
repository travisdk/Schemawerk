// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramDocument, DiagramEdge, DiagramNode, HiddenElements } from './model';
import { parseAssets } from './images-parse';
import { t } from './messages';
import { isPlainObject, type ValidationIssue } from './validation';

/** Læsning af en node og en forbindelse, som filformatet bruger; de bor i serialization.ts. */
export interface ElementParsers {
  readonly node: (raw: unknown, i: number, issues: ValidationIssue[]) => DiagramNode | null;
  readonly edge: (raw: unknown, i: number, issues: ValidationIssue[]) => DiagramEdge | null;
}

/** Sektionen `hidden` (version 5): skjulte noder og forbindelser, læst som de synlige. */
function parseHidden(
  raw: unknown,
  issues: ValidationIssue[],
  parsers: ElementParsers,
): HiddenElements | undefined {
  if (raw === undefined) return undefined;
  if (!isPlainObject(raw)) {
    issues.push({ path: 'hidden', message: t('validation.mustBeObject') });
    return undefined;
  }
  if (!Array.isArray(raw.nodes))
    issues.push({ path: 'hidden.nodes', message: t('validation.mustBeList') });
  if (!Array.isArray(raw.edges))
    issues.push({ path: 'hidden.edges', message: t('validation.mustBeList') });
  const nodes = (Array.isArray(raw.nodes) ? raw.nodes : [])
    .map((n, i) => parsers.node(n, i, issues))
    .filter((n): n is DiagramNode => n !== null);
  const edges = (Array.isArray(raw.edges) ? raw.edges : [])
    .map((e, i) => parsers.edge(e, i, issues))
    .filter((e): e is DiagramEdge => e !== null);
  return { nodes, edges };
}

/** Billeder og skjulte elementer fra filens øverste niveau; en tom sektion skrives ikke. */
export function parseSections(
  raw: Record<string, unknown>,
  issues: ValidationIssue[],
  parsers: ElementParsers,
): Pick<DiagramDocument, 'assets' | 'hidden'> {
  const assets = parseAssets(raw.assets, issues);
  const hidden = parseHidden(raw.hidden, issues, parsers);
  return {
    ...(Object.keys(assets).length > 0 ? { assets } : {}),
    ...(hidden && (hidden.nodes.length > 0 || hidden.edges.length > 0) ? { hidden } : {}),
  };
}

/** Den skjulte sektion til filen, eller ingenting når intet er skjult. */
export function hiddenOf(
  doc: DiagramDocument,
): Pick<DiagramDocument, 'hidden'> | Record<string, never> {
  const count = (doc.hidden?.nodes.length ?? 0) + (doc.hidden?.edges.length ?? 0);
  return count > 0 && doc.hidden ? { hidden: doc.hidden } : {};
}
