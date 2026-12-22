// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { parseIcon } from '@schemawerk/core';
/** Mermaids indbyggede ikoner i architecture-beta og de Lucide-ikoner, de svarer til. */
export const MERMAID_ICONS: Readonly<Record<string, string>> = {
  cloud: 'lucide:cloud',
  database: 'lucide:database',
  disk: 'lucide:hard-drive',
  internet: 'lucide:globe',
  server: 'lucide:server',
};

/** Navne (Lucide eller Tabler) der ligger tæt på et indbygget ikon. */
const NEAR: readonly (readonly [RegExp, string])[] = [
  [/^cloud(-|$)/, 'cloud'],
  [/^database(-|$)/, 'database'],
  [/^(hard-drive|save|disc)(-|$)/, 'disk'],
  [/^(globe|earth|wifi|network)(-|$)/, 'internet'],
  [/^(server|cpu)(-|$)/, 'server'],
];

/** Det indbyggede ikon for et ikon-id: eksakt, tæt på eller intet. */
export function mermaidIcon(ref: string | null): { icon: string | null; exact: boolean } {
  if (!ref) return { icon: null, exact: true };
  const exact = Object.entries(MERMAID_ICONS).find(([, id]) => id === ref);
  if (exact) return { icon: exact[0], exact: true };
  const icon = parseIcon(ref);
  const name = icon && icon.kind !== 'emoji' ? icon.name : '';
  const near = NEAR.find(([pattern]) => pattern.test(name));
  return { icon: near?.[1] ?? null, exact: false };
}
