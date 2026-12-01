// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { CodeAttribute, Visibility } from './model';
import type { SyntaxNode } from './wasm';

/** Små hjælpere til at gå i syntakstræer fra begge grammatikker. */

export const named = (node: SyntaxNode, ...types: string[]): SyntaxNode[] =>
  node.namedChildren.filter((c): c is SyntaxNode => c !== null && types.includes(c.type));

export const firstNamed = (node: SyntaxNode, ...types: string[]): SyntaxNode | undefined =>
  named(node, ...types)[0];

/** Alle børn (også tegn som `static` og `?`), uden nulværdier. */
export const children = (node: SyntaxNode): SyntaxNode[] =>
  node.children.filter((c): c is SyntaxNode => c !== null);

export const field = (node: SyntaxNode, name: string): SyntaxNode | undefined =>
  node.childForFieldName(name) ?? undefined;

/** Fjerner anførselstegn omkring en strengliteral. */
export function unquote(text: string): string {
  const match = /^@?"(.*)"$|^'(.*)'$|^`(.*)`$/s.exec(text);
  return match ? (match[1] ?? match[2] ?? match[3] ?? '') : text;
}

/** Kommentarlinjerne lige før en node (uden mellemrum imellem), som rå tekst. */
export function leadingComments(node: SyntaxNode): string[] {
  const lines: string[] = [];
  let previous = node.previousSibling;
  while (previous && previous.type.includes('comment')) {
    lines.unshift(previous.text);
    previous = previous.previousSibling;
  }
  return lines;
}

/** `@uml composition` i kommentarerne før et medlem: mærkerne ("composition"). */
export function umlTags(comments: readonly string[]): string[] {
  const tags: string[] = [];
  for (const comment of comments) {
    for (const match of comment.matchAll(/@uml\s+([a-z-]+)/g)) if (match[1]) tags.push(match[1]);
  }
  return tags;
}

export function visibilityOf(words: readonly string[], fallback: Visibility): Visibility {
  const has = (w: string) => words.includes(w);
  if (has('private') && has('protected')) return 'private protected';
  if (has('protected') && has('internal')) return 'protected internal';
  for (const v of ['public', 'protected', 'private', 'internal'] as const) if (has(v)) return v;
  return fallback;
}

export const toAttribute = (name: string, args: readonly string[]): CodeAttribute => ({
  name,
  args,
});
