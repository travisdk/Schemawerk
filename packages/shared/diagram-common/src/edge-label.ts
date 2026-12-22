// Copyright (c) 2026 Henrik Juhl. All rights reserved.

/**
 * Teksten fra relationens redigeringsformular (RelationEdge sender JSON med
 * label, sourceLabel og targetLabel); almindelig tekst læses som navnet.
 */
export function parseEdgeLabel(text: string): {
  readonly label: string;
  readonly sourceLabel: string;
  readonly targetLabel: string;
} {
  const field = (value: unknown) => (typeof value === 'string' ? value : '');
  try {
    const parsed: unknown = JSON.parse(text);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      const o = parsed as Record<string, unknown>;
      return {
        label: field(o.label),
        sourceLabel: field(o.sourceLabel),
        targetLabel: field(o.targetLabel),
      };
    }
  } catch {
    // Ikke JSON: hele teksten er navnet.
  }
  return { label: text, sourceLabel: '', targetLabel: '' };
}
