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
  it('etiketter brydes kun mellem ord, og mærket flyttes ned i stedet for at klemme navnet', () => {
    expect(rule('.dmx-menu-label')).not.toMatch(/white-space:\s*nowrap|overflow-wrap:\s*anywhere/);
    expect(rule('.dmx-menu-item')).toMatch(/flex-wrap:\s*wrap/);
    expect(rule('.dmx-menu-item > .dmx-menu-text')).toMatch(/min-width:\s*min-content/);
  });

  it('menupanelet har en største bredde og rækker ikke ud over skærmen', () => {
    const list = rule('.dmx-menu-list');
    expect(list).toMatch(/max-width:\s*min\(/);
  });

  it('gruppenavne (store bogstaver) brydes også', () => {
    expect(rule('.dmx-menu-section')).toMatch(/overflow-wrap:\s*anywhere/);
  });
});
