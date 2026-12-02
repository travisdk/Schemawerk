// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { lucideMarkup } from '@schemawerk/core';
// Den React-frie udgave: CLI'en må ikke have React eller DOM (samme geometri som lucide-react).
import * as lucide from 'lucide';

type IconNode = readonly (readonly [string, Readonly<Record<string, string | number>>])[];

const NAME = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** Lucide eksporterer hvert ikon under PascalCase-navnet: "arrow-left-right" → "ArrowLeftRight". */
const pascal = (name: string): string =>
  name
    .split('-')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join('');

/** SVG-indhold pr. Lucide-navn, til eksport af vektorer. Ukendte navne udelades. */
export function lucideMarkupFor(names: readonly string[]): Map<string, string> {
  const markup = new Map<string, string>();
  const library = lucide as unknown as Record<string, unknown>;
  for (const name of names) {
    if (!NAME.test(name)) continue;
    const node = library[pascal(name)];
    if (Array.isArray(node)) markup.set(name, lucideMarkup(node as IconNode));
  }
  return markup;
}
