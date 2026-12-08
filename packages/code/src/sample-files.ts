// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { SourceFile } from '@schemawerk/core';

const here = dirname(fileURLToPath(import.meta.url));
const SKIP = /(^|\/)(bin|obj|node_modules|\.git)(\/|$)/;

export const GIG_ROOT = join(homedir(), 'Programmering', 'ClaudeCode', 'GigBooking');
export const ESHOP_ROOT = join(here, '..', '..', '..', '.samples', 'eShop', 'src');

/** Læser alle `.cs`-filer under de angivne mapper (kun læsning), med stier relative til `root`. */
export function readCSharp(root: string, dirs: readonly string[]): SourceFile[] {
  const out: SourceFile[] = [];
  const walk = (dir: string) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, e.name);
      const rel = relative(root, path).split('\\').join('/');
      if (SKIP.test(rel)) continue;
      if (e.isDirectory()) walk(path);
      else if (e.name.endsWith('.cs')) out.push({ path: rel, text: readFileSync(path, 'utf8') });
    }
  };
  for (const d of dirs) if (existsSync(join(root, d))) walk(join(root, d));
  return out;
}

export const hasSample = (root: string) => existsSync(root);

/** Hvert projekt der kan importeres: navn, rod og de mapper en bruger ville vælge. */
export const SAMPLES = {
  GigBooking: { root: GIG_ROOT, dirs: ['GigBooking.Domain', 'GigBooking.Infrastructure'] },
  Catalog: { root: ESHOP_ROOT, dirs: ['Catalog.API', 'IntegrationEventLogEF'] },
  Ordering: {
    root: ESHOP_ROOT,
    dirs: ['Ordering.Domain', 'Ordering.Infrastructure', 'IntegrationEventLogEF'],
  },
  Webhooks: { root: ESHOP_ROOT, dirs: ['Webhooks.API'] },
  Identity: { root: ESHOP_ROOT, dirs: ['Identity.API'] },
} as const;
