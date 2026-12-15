// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const css = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), 'styles', 'menu.css'),
  'utf8',
);

/** Regler for en klasse: indholdet af `.navn { … }` (samlet, uden kommentarer). */
function rule(selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|\\s|,)${escaped}\\s*\\{([^}]*)\\}`, 'm').exec(css)?.[2] ?? '';
}

describe('lange tekster i menuer', () => {
  it('etiketter brydes i stedet for at gå ud over menuen', () => {
    const label = rule('.dmx-menu-label');
    expect(label).not.toMatch(/white-space:\s*nowrap/);
    expect(label).toMatch(/overflow-wrap:\s*anywhere/);
  });

  it('menupanelet har en største bredde og rækker ikke ud over skærmen', () => {
    const list = rule('.dmx-menu-list');
    expect(list).toMatch(/max-width:\s*min\(/);
  });

  it('gruppenavne (store bogstaver) brydes også', () => {
    expect(rule('.dmx-menu-section')).toMatch(/overflow-wrap:\s*anywhere/);
  });
});
