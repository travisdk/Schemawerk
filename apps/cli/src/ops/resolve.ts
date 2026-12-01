// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramDocument } from '@schemawerk/core';
import { UserError } from '../types';

/**
 * Finder et element ud fra et id eller en entydig tekst (fx klassens navn), så en AI kan skrive
 * "Order" i stedet for det genererede id. Flertydige eller ukendte henvisninger giver en fejl med forslag.
 */
export function resolveNode(doc: DiagramDocument, ref: string): string {
  if (doc.nodes.some((n) => n.id === ref)) return ref;
  const wanted = ref.trim().toLowerCase();
  const matches = doc.nodes.filter((n) => n.text.trim().toLowerCase() === wanted);
  const [only] = matches;
  if (only && matches.length === 1) return only.id;
  if (matches.length > 1)
    throw new UserError(
      `"${ref}" matches several elements (${matches.map((m) => m.id).join(', ')}). Use an id.`,
    );
  const names = doc.nodes
    .filter((n) => n.text)
    .slice(0, 12)
    .map((n) => `${n.id} ("${n.text.split('\n')[0]}")`);
  throw new UserError(
    `No element with id or name "${ref}". Existing elements: ${names.join(', ') || 'none'}.`,
  );
}

/** Kanter findes kun på id. */
export function resolveEdge(doc: DiagramDocument, id: string): string {
  if (doc.edges.some((e) => e.id === id)) return id;
  const ids = doc.edges.slice(0, 12).map((e) => e.id);
  throw new UserError(
    `No relation with id "${id}". Existing relations: ${ids.join(', ') || 'none'}.`,
  );
}
