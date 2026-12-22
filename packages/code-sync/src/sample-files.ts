// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { SourceFile } from '@schemawerk/core';

const here = dirname(fileURLToPath(import.meta.url));
const SKIP = /(^|\/)(bin|obj|node_modules|\.git)(\/|$)/;

/** Lokal, ikke-committet opsætning: `{ "gigbooking": "/sti/til/GigBooking" }`. */
const LOCAL_CONFIG = join(here, '..', '..', '..', '.samples', 'config.json');

function configuredPath(variable: string, key: string): string {
  const fromEnvironment = process.env[variable];
  if (fromEnvironment) return fromEnvironment;
  if (!existsSync(LOCAL_CONFIG)) return '';
  const config = JSON.parse(readFileSync(LOCAL_CONFIG, 'utf8')) as Record<string, unknown>;
  const value = config[key];
  return typeof value === 'string' ? value : '';
}

/** Tom, når hverken `SCHEMAWERK_GIGBOOKING` eller opsætningsfilen angiver den; så springes testene over. */
export const GIG_ROOT = configuredPath('SCHEMAWERK_GIGBOOKING', 'gigbooking');
export const ESHOP_ROOT = join(here, '..', '..', '..', '.samples', 'eShop', 'src');

const WANTED = /\.(cs|csproj|props|targets)$/;
const ROOT_FILES = ['Directory.Build.props', 'Directory.Build.targets', 'Directory.Packages.props'];

/**
 * Læser alle `.cs`-filer og projektfiler (`.csproj`, `.props`, `.targets`) under de angivne mapper (kun
 * læsning), med stier relative til `root`. Directory.Build.props m.fl. i `root` og mappen over den følger med,
 * som når en bruger vælger mapperne i en løsning.
 */
export function readCSharp(root: string, dirs: readonly string[]): SourceFile[] {
  const out: SourceFile[] = [];
  for (const base of ['.', '..'])
    for (const name of ROOT_FILES) {
      const path = join(root, base, name);
      if (existsSync(path))
        out.push({
          path: relative(root, path).split('\\').join('/'),
          text: readFileSync(path, 'utf8'),
        });
    }
  const walk = (dir: string) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, e.name);
      const rel = relative(root, path).split('\\').join('/');
      if (SKIP.test(rel)) continue;
      if (e.isDirectory()) walk(path);
      else if (WANTED.test(e.name)) out.push({ path: rel, text: readFileSync(path, 'utf8') });
    }
  };
  for (const d of dirs) if (existsSync(join(root, d))) walk(join(root, d));
  return out;
}

export const hasSample = (root: string) => root !== '' && existsSync(root);

/** Hele mappen, som når den vælges i programmet: stier der begynder med mappens navn. */
export function readProjects(root: string): SourceFile[] {
  const name = basename(root);
  const out: SourceFile[] = [];
  const walk = (dir: string) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, e.name);
      const rel = `${name}/${relative(root, path).split('\\').join('/')}`;
      if (SKIP.test(rel)) continue;
      if (e.isDirectory()) walk(path);
      else if (/\.(cs|csproj|props|targets|slnx?)$/.test(e.name))
        out.push({ path: rel, text: readFileSync(path, 'utf8') });
    }
  };
  walk(root);
  return out;
}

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
