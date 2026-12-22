// Copyright (c) 2026 Henrik Juhl. All rights reserved.
/**
 * Skriver src/gen/tabler-index.ts ud fra @tabler/icons (outline): ikonnavn og kategori pr. ikon, så ikonvælgeren
 * kan søge og filtrere uden at hente den store ikonfil. Kør igen efter en opdatering af @tabler/icons:
 *   node packages/shared/icons/scripts/tabler-index.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(join(here, '..', 'package.json'));
const icons = JSON.parse(readFileSync(require.resolve('@tabler/icons/icons.json'), 'utf8'));

/** Tablers kategorier → de tolv kategorier i ikonvælgeren. */
const CATEGORY = {
  Arrows: 'arrows',
  Gestures: 'people',
  Gender: 'people',
  Mood: 'people',
  Communication: 'communication',
  Document: 'files',
  Text: 'files',
  Media: 'media',
  Photography: 'media',
  Devices: 'devices',
  Computers: 'devices',
  Electrical: 'devices',
  Weather: 'nature',
  Nature: 'nature',
  Animals: 'nature',
  Map: 'travel',
  Vehicles: 'travel',
  Buildings: 'travel',
  Food: 'food',
  System: 'tools',
  Development: 'tools',
  Database: 'tools',
  'Version control': 'tools',
  Extensions: 'tools',
  Logic: 'tools',
  Design: 'tools',
  Charts: 'tools',
  Shapes: 'symbols',
  Math: 'symbols',
  Numbers: 'symbols',
  Letters: 'symbols',
  Symbols: 'symbols',
  Badges: 'symbols',
  Zodiac: 'symbols',
  Currencies: 'symbols',
};

/** Tags der bruges, når kategorien ikke kan omsættes (fx "E-commerce", "Sport", "Health"). */
const TAG = {
  camera: 'media',
  music: 'media',
  photo: 'media',
  video: 'media',
  car: 'travel',
  bike: 'travel',
  plane: 'travel',
  train: 'travel',
  ship: 'travel',
  home: 'travel',
  building: 'travel',
  coffee: 'food',
  drink: 'food',
  restaurant: 'food',
  user: 'people',
  person: 'people',
  people: 'people',
  phone: 'devices',
  laptop: 'devices',
  tool: 'tools',
  settings: 'tools',
  code: 'tools',
  file: 'files',
  folder: 'files',
  mail: 'communication',
  message: 'communication',
  chat: 'communication',
  leaf: 'nature',
  tree: 'nature',
  sun: 'nature',
  arrow: 'arrows',
  money: 'symbols',
  currency: 'symbols',
};

/** Kategorien for ét Tabler-ikon; ukendte ender i "other". */
function categoryOf(icon) {
  const mapped = CATEGORY[icon.category];
  if (mapped) return mapped;
  for (const tag of icon.tags ?? []) if (TAG[tag]) return TAG[tag];
  return 'other';
}

const rows = Object.values(icons)
  .map((icon) => [icon.name, categoryOf(icon)])
  .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));

const body = rows
  .map(([name, category]) => `  [${JSON.stringify(name)}, '${category}'],`)
  .join('\n');

const source = `// Copyright (c) 2026 Henrik Juhl. All rights reserved.
// Genereret af scripts/tabler-index.mjs fra @tabler/icons ${require('@tabler/icons/package.json').version} (MIT). Ret ikke i hånden.
import type { IconCategory } from '../categories';

/** Tabler-ikonernes navne (outline) og kategori. Indlæses først når Tabler-ikoner skal bruges. */
export const TABLER_ICONS: readonly (readonly [name: string, category: IconCategory])[] = [
${body}
];
`;

writeFileSync(join(here, '..', 'src', 'gen', 'tabler-index.ts'), source);
console.log(`tabler-index.ts: ${rows.length} ikoner`);
