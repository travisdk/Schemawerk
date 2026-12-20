// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { iconMarkup, parseIcon, type IconRef } from '@schemawerk/core';
// Den React-frie udgave: CLI'en må ikke have React eller DOM (samme geometri som lucide-react og Tablers outline).
import * as lucide from 'lucide';
import tablerNodes from '@tabler/icons/tabler-nodes-outline.json' with { type: 'json' };

type IconNode = readonly (readonly [string, Readonly<Record<string, string | number>>])[];

/** Lucide eksporterer hvert ikon under PascalCase-navnet: "arrow-left-right" → "ArrowLeftRight". */
const pascal = (name: string): string =>
  name
    .split('-')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join('');

const lucideNode = (name: string): IconNode | null => {
  const node = (lucide as unknown as Record<string, unknown>)[pascal(name)];
  return Array.isArray(node) ? (node as IconNode) : null;
};

const tablerNode = (name: string): IconNode | null =>
  (tablerNodes as unknown as Record<string, IconNode>)[name] ?? null;

function nodeOf(icon: IconRef | null): IconNode | null {
  if (icon?.kind === 'lucide') return lucideNode(icon.name);
  if (icon?.kind === 'tabler') return tablerNode(icon.name);
  return null;
}

/** SVG-indhold pr. ikon-streng (`lucide:navn`, `tabler:navn`), til eksport af vektorer. Ukendte udelades. */
export function iconMarkupFor(refs: readonly string[]): Map<string, string> {
  const markup = new Map<string, string>();
  for (const ref of refs) {
    const node = nodeOf(parseIcon(ref));
    if (node) markup.set(ref, iconMarkup(node));
  }
  return markup;
}
