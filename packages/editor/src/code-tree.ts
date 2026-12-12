// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { CodeFilter, CodeOutlineType } from '@schemawerk/core';

/** Træet over projekter og navnerum (eller mapper) og til- og fravalg i det. */

export interface TreeNode {
  /** `Projekt/Navnerum/…`, som i `CodeFilter.include` og `exclude`. */
  readonly id: string;
  readonly label: string;
  readonly total: number;
  readonly selected: number;
  readonly children: readonly TreeNode[];
}

interface Draft {
  total: number;
  selected: number;
  readonly children: Map<string, Draft>;
}

const draft = (): Draft => ({ total: 0, selected: 0, children: new Map() });

function nodesOf(children: Map<string, Draft>, prefix: string): TreeNode[] {
  return [...children]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([label, node]) => {
      const id = prefix ? `${prefix}/${label}` : label;
      return {
        id,
        label,
        total: node.total,
        selected: node.selected,
        children: nodesOf(node.children, id),
      };
    });
}

export function buildTree(types: readonly CodeOutlineType[]): TreeNode[] {
  const root = draft();
  for (const type of types) {
    let node = root;
    for (const segment of type.path) {
      const next = node.children.get(segment) ?? draft();
      node.children.set(segment, next);
      node = next;
      node.total++;
      if (type.selected) node.selected++;
    }
  }
  return nodesOf(root.children, '');
}

/** Til- eller fravælger en gren; tidligere valg længere nede i den falder væk. */
export function toggleBranch(filter: CodeFilter, id: string, on: boolean): CodeFilter {
  const outside = (list: readonly string[] | undefined) =>
    (list ?? []).filter((entry) => entry !== id && !entry.startsWith(`${id}/`));
  const include = outside(filter.include);
  const exclude = outside(filter.exclude);
  return on
    ? { ...filter, include: [...include, id], exclude }
    : { ...filter, include, exclude: [...exclude, id] };
}
