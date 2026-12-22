// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { CodeChange } from '@schemawerk/core';
import { memberKey } from './mark-class';

export interface MemberMerge {
  readonly list: string[];
  readonly changes: CodeChange[];
}

const nameOf = (key: string) => key.split('(')[0] ?? key;

/** Den nye linje for et medlem: samme nøgle, ellers samme navn når der kun er ét af dem. */
function counterpart(line: string, after: readonly string[]): string | undefined {
  const key = memberKey(line);
  const exact = after.find((a) => memberKey(a) === key);
  if (exact !== undefined) return exact;
  const named = after.filter((a) => nameOf(memberKey(a)) === nameOf(key));
  return named.length === 1 ? named[0] : undefined;
}

/**
 * Medlemmerne: koden bestemmer indholdet, diagrammet rækkefølgen. `known` er det koden leverede
 * sidst; andet er skrevet i diagrammet og bliver stående. `keep` beholder det, koden har mistet.
 */
export function mergeMembers(
  title: string,
  before: readonly string[],
  after: readonly string[],
  known: ReadonlySet<string>,
  keep: boolean,
): MemberMerge {
  const changes: CodeChange[] = [];
  const change = (kind: CodeChange['kind'], line: string, detail?: string) =>
    changes.push({
      kind,
      element: 'member',
      name: `${title}.${nameOf(memberKey(line))}`,
      ...(detail ? { detail } : {}),
    });
  const used = new Set<string>();
  const list: string[] = [];
  for (const line of before) {
    const found = counterpart(line, after);
    if (found !== undefined && !used.has(found)) {
      used.add(found);
      if (found !== line) change('changed', found, `${line} → ${found}`);
      list.push(found);
    } else if (keep || !known.has(memberKey(line))) list.push(line);
    else change('removed', line);
  }
  after.forEach((line, i) => {
    if (used.has(line) || list.includes(line)) return;
    change('added', line);
    const previous = after[i - 1];
    list.splice(previous === undefined ? 0 : list.indexOf(previous) + 1, 0, line);
  });
  return { list, changes };
}
