// Copyright (c) 2026 Henrik Juhl. All rights reserved.
/**
 * Ikoner på elementer. Et ikon gemmes som et navn, aldrig som billeddata:
 * `lucide:<navn>` for et Lucide-ikon (fx `lucide:rocket`), `tabler:<navn>` for et Tabler-ikon (outline, fx
 * `tabler:cloud`) og `emoji:<tekst>` for en emoji. Et element har en liste af ikoner (`data.icons`) i den
 * rækkefølge de vises.
 */

export const MAX_ICONS_PER_ELEMENT = 8;
const MAX_EMOJI_LENGTH = 16;
/** Lucide-navne er kebab-case med tal, fx "arrow-down-02". */
const LUCIDE_NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Et ikonsæt i en ikon-streng: `lucide` eller `tabler`. */
export type IconSetKind = 'lucide' | 'tabler';

export type IconRef =
  | { readonly kind: IconSetKind; readonly name: string }
  | { readonly kind: 'emoji'; readonly text: string };

/** Læser en ikon-streng; null hvis den ikke er et gyldigt ikon. */
export function parseIcon(ref: unknown): IconRef | null {
  if (typeof ref !== 'string') return null;
  for (const kind of ['lucide', 'tabler'] as const) {
    if (!ref.startsWith(`${kind}:`)) continue;
    const name = ref.slice(kind.length + 1);
    return LUCIDE_NAME.test(name) && name.length <= 64 ? { kind, name } : null;
  }
  if (ref.startsWith('emoji:')) {
    const text = ref.slice('emoji:'.length);
    const length = [...text].length;
    return length > 0 && length <= MAX_EMOJI_LENGTH ? { kind: 'emoji', text } : null;
  }
  return null;
}

/** Den gemte streng for et Lucide-navn. */
export function lucideRef(name: string): string {
  return `lucide:${name}`;
}

/** Den gemte streng for et Tabler-navn (outline). */
export function tablerRef(name: string): string {
  return `tabler:${name}`;
}

export function emojiRef(text: string): string {
  return `emoji:${text}`;
}

/** Gyldige ikon-strenge i den givne rækkefølge, uden dubletter og ud over grænsen. */
export function normalizeIcons(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const result: string[] = [];
  for (const item of value) {
    const ref = parseIcon(item);
    if (!ref || result.includes(item as string)) continue;
    result.push(item as string);
    if (result.length === MAX_ICONS_PER_ELEMENT) break;
  }
  return result;
}

/** Ikon-strengene brugt i elementerne (i rækkefølge, uden dubletter), både Lucide og Tabler. */
export function iconRefsIn(
  nodes: readonly { readonly data: Readonly<Record<string, unknown>> }[],
): string[] {
  const refs = new Set<string>();
  for (const node of nodes)
    for (const ref of [...normalizeIcons(node.data.icons), node.data.icon]) {
      const icon = parseIcon(ref);
      if (icon && icon.kind !== 'emoji') refs.add(ref as string);
    }
  return [...refs];
}

/** Ikonets geometri (tag og attributter pr. element) som SVG-indhold i et 24×24-felt; ens for alle sæt. */
export function iconMarkup(
  elements: readonly (readonly [string, Readonly<Record<string, string | number>>])[],
): string {
  return elements
    .map(([tag, attrs]) => {
      const text = Object.entries(attrs)
        .filter(([key]) => key !== 'key')
        .map(([key, value]) => ` ${key}="${String(value).replace(/["<&]/g, '')}"`)
        .join('');
      return `<${tag}${text}/>`;
    })
    .join('');
}
