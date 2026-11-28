import type { DiagramDocument, JsonValue } from './model';

export interface ValidationIssue {
  /** JSON-sti-agtig placering, fx "nodes[2].text". */
  readonly path: string;
  readonly message: string;
}

export function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isJsonValue(value: unknown, depth = 0): value is JsonValue {
  if (depth > 64) return false;
  if (value === null) return true;
  switch (typeof value) {
    case 'string':
    case 'boolean':
      return true;
    case 'number':
      return Number.isFinite(value);
    case 'object':
      if (Array.isArray(value)) return value.every((v) => isJsonValue(v, depth + 1));
      return Object.values(value as object).every((v) => isJsonValue(v, depth + 1));
    default:
      return false;
  }
}

/**
 * Strukturel validering der gælder alle diagramtyper: unikke id'er,
 * kanter der peger på eksisterende noder og stilarter for kendte elementer.
 */
export function validateStructure(doc: DiagramDocument): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const nodeIds = new Set<string>();
  doc.nodes.forEach((node, i) => {
    if (nodeIds.has(node.id))
      issues.push({ path: `nodes[${i}].id`, message: `Dublet node-id "${node.id}"` });
    nodeIds.add(node.id);
  });
  const edgeIds = new Set<string>();
  doc.edges.forEach((edge, i) => {
    if (edgeIds.has(edge.id) || nodeIds.has(edge.id)) {
      issues.push({ path: `edges[${i}].id`, message: `Dublet id "${edge.id}"` });
    }
    edgeIds.add(edge.id);
    if (!nodeIds.has(edge.source)) {
      issues.push({ path: `edges[${i}].source`, message: `Ukendt kilde-node "${edge.source}"` });
    }
    if (!nodeIds.has(edge.target)) {
      issues.push({ path: `edges[${i}].target`, message: `Ukendt mål-node "${edge.target}"` });
    }
    if (edge.source === edge.target) {
      issues.push({ path: `edges[${i}]`, message: 'En kant kan ikke pege på sin egen kilde' });
    }
  });
  for (const id of Object.keys(doc.styles)) {
    if (!nodeIds.has(id) && !edgeIds.has(id)) {
      issues.push({ path: `styles.${id}`, message: `Stil for ukendt element "${id}"` });
    }
  }
  return issues;
}
