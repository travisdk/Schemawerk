// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { parseIcon } from '@schemawerk/core';
import { LucideIcon, PlaceholderIcon } from './LucideIcon';
import { TablerIcon } from './TablerIcon';

/** Et ikon ud fra ikon-strengen (`lucide:navn` eller `tabler:navn`); det neutrale tegn for alt andet. */
export function IconGlyph({ icon, size }: { readonly icon: string; readonly size: number }) {
  const ref = parseIcon(icon);
  if (ref?.kind === 'lucide') return <LucideIcon name={ref.name} size={size} />;
  if (ref?.kind === 'tabler') return <TablerIcon name={ref.name} size={size} />;
  return <PlaceholderIcon size={size} />;
}
