// Copyright (c) 2026 Henrik Juhl. All rights reserved.
// Læser stykker af en Mermaid-linje: elementer (med form) og pile.
import { mermaidUnescape } from '@schemawerk/diagram-common';
import type { ShapeId } from '@schemawerk/shapes';
import { ROLE_NAMES, SHAPE_NAMES } from './mermaid-shapes';

export interface NodeToken {
  readonly ref: string;
  readonly end: number;
  /** Udeladt, når elementet kun nævnes med sit id. */
  readonly shape?: ShapeId;
  readonly role?: 'start' | 'end';
  readonly text?: string;
  /** Formen findes ikke hos os; `name` er Mermaids navn. */
  readonly unknown?: string;
}

export interface LinkToken {
  readonly end: number;
  readonly label: string;
  /** Pile med stiplet, tyk eller ingen spids skrives som almindelige pile. */
  readonly restyled: boolean;
}

export const readText = (raw: string): string =>
  mermaidUnescape(
    raw
      .trim()
      .replace(/^"([\s\S]*)"$/, '$1')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/(#quot;|&quot;)/g, '"'),
  );

/** Åbninger (længste først) med lukning og figur. */
const BRACKETS: readonly (readonly [string, readonly string[], ShapeId | 'double'])[] = [
  ['(((', [')))'], 'double'],
  ['((', ['))'], 'connector'],
  ['([', ['])'], 'terminator'],
  ['[[', [']]'], 'predefined-process'],
  ['[(', [')]'], 'database'],
  ['[/', ['/]', '\\]'], 'io'],
  ['[\\', ['\\]', '/]'], 'io'],
  ['{{', ['}}'], 'preparation'],
  ['[', [']'], 'process'],
  ['(', [')'], 'rounded-rectangle'],
  ['{', ['}'], 'decision'],
  ['>', [']'], 'off-page-connector'],
];

/** Lukningens plads; anførselstegn må indeholde parenteser. */
function findClose(line: string, from: number, closers: readonly string[]) {
  const quoted = /^\s*"(?:[^"]|#quot;)*"\s*/.exec(line.slice(from));
  const start = from + (quoted ? quoted[0].length : 0);
  let best: { at: number; close: string } | null = null;
  for (const close of closers) {
    const at = line.indexOf(close, start);
    if (at >= 0 && (!best || at < best.at)) best = { at, close };
  }
  return best;
}

function bracketed(line: string, ref: string, from: number): NodeToken | null {
  for (const [open, closers, shape] of BRACKETS) {
    if (!line.startsWith(open, from)) continue;
    const found = findClose(line, from + open.length, closers);
    if (!found) continue;
    const text = readText(line.slice(from + open.length, found.at));
    const end = found.at + found.close.length;
    if (shape === 'double') return { ref, end, shape: 'connector', text, unknown: 'dbl-circ' };
    // [/…\] og [\…/] er trapezer.
    const trapezoid =
      (open === '[/' && found.close === '\\]') || (open === '[\\' && found.close === '/]');
    return { ref, end, shape: trapezoid ? 'manual-operation' : shape, text };
  }
  return null;
}

/** `id@{ shape: navn, label: "tekst" }`. */
function extended(line: string, ref: string, from: number): NodeToken | null {
  const m = /^@\{((?:"[^"]*"|[^}"])*)\}/.exec(line.slice(from));
  if (!m) return null;
  const props = Object.fromEntries(
    [...(m[1] ?? '').matchAll(/(\w+)\s*:\s*("[^"]*"|[^,]+)/g)].map((p) => [p[1], p[2] ?? '']),
  );
  const name = readText(props.shape ?? '');
  const end = from + m[0].length;
  const text = props.label !== undefined ? readText(props.label) : undefined;
  const role = ROLE_NAMES[name];
  const shape = role ? 'terminator' : (SHAPE_NAMES[name] ?? 'process');
  return {
    ref,
    end,
    shape,
    ...(role ? { role } : {}),
    ...(text !== undefined ? { text } : {}),
    ...(!role && name && !SHAPE_NAMES[name] ? { unknown: name } : {}),
  };
}

const ID = /^[\p{L}\p{N}_]+(?:-[\p{L}\p{N}_]+)*/u;

export function readNode(line: string, from: number): NodeToken | null {
  const space = /^\s*/.exec(line.slice(from))?.[0].length ?? 0;
  const at = from + space;
  const ref = ID.exec(line.slice(at))?.[0];
  if (!ref) return null;
  const after = at + ref.length;
  const token = extended(line, ref, after) ?? bracketed(line, ref, after) ?? { ref, end: after };
  const klass = /^:::[\w-]+/.exec(line.slice(token.end));
  return klass ? { ...token, end: token.end + klass[0].length } : token;
}

const WITH_TEXT = /^\s*<?(?:--|==|-\.)\s+(.+?)\s+(?:-{2,}[>xo]?|={2,}[>xo]?|\.+-[>xo]?)/;
const PLAIN = /^\s*(<)?(-{2,}|={2,}|-\.+-|~~~)([>xo])?(?:\|([^|]*)\|)?/;

export function readLink(line: string, from: number): LinkToken | null {
  const rest = line.slice(from);
  const labelled = WITH_TEXT.exec(rest);
  if (labelled) {
    const solid = /-->$/.test(labelled[0]) && !/^\s*</.test(labelled[0]);
    return { end: from + labelled[0].length, label: readText(labelled[1] ?? ''), restyled: !solid };
  }
  const plain = PLAIN.exec(rest);
  if (!plain) return null;
  const [all, back, line_, head, label] = plain;
  const restyled = Boolean(back) || head !== '>' || !/^-{2,}$/.test(line_ ?? '');
  return { end: from + all.length, label: readText(label ?? ''), restyled };
}
