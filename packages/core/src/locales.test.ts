// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { readdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { Message } from './i18n';

/** Alle pakkers og apps' sprogmapper i repoet. */
const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const localeDirs = [
  'packages',
  'packages/diagrams',
  'packages/shared',
  'packages/export',
  'apps',
].flatMap((group) =>
  readdirSync(join(root, group))
    .map((name) => join(root, group, name, 'src', 'locales'))
    .filter((dir) => existsSync(join(dir, 'en.ts'))),
);

const placeholders = (message: Message) =>
  [
    ...new Set(
      (typeof message === 'string' ? [message] : Object.values(message)).flatMap((text) =>
        [...(text ?? '').matchAll(/\{(\w+)\}/g)].map((m) => m[1]),
      ),
    ),
  ].sort();

describe('sprogkataloger', () => {
  it('findes for alle pakker med tekster', () => {
    expect(localeDirs.length).toBeGreaterThanOrEqual(10);
  });

  for (const dir of localeDirs) {
    const name = dir.slice(root.length + 1, -'/src/locales'.length);
    it(`${name}: alle sprog har de engelske nøgler og samme pladsholdere`, async () => {
      const { en } = (await import(join(dir, 'en.ts'))) as { en: Record<string, Message> };
      for (const file of readdirSync(dir).filter((f) => f !== 'en.ts')) {
        const lang = file.replace(/\.ts$/, '');
        const catalog = (await import(join(dir, file)))[lang] as Record<string, Message>;
        expect(Object.keys(catalog).sort(), `${name}/${file}`).toEqual(Object.keys(en).sort());
        for (const [key, message] of Object.entries(catalog)) {
          expect(placeholders(message), `${name}/${file}: ${key}`).toEqual(
            placeholders(en[key] as Message),
          );
        }
      }
    });
  }
});
