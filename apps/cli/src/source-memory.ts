// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import {
  relativeSources,
  resolveSources,
  sourceCandidates,
  withCodeSource,
  type DiagramDocument,
  type RememberedSource,
  type SourceTreeProbe,
} from '@schemawerk/core';

/**
 * Kommandolinjens lokale indstillinger: den fulde sti til koden pr. dokument-id. Ligger hos
 * brugeren og aldrig i .swerk-filen, der højst får en relativ sti (se source-location i core).
 */

const LIMIT = 200;

function configDir(): string {
  const env = process.env;
  if (env.SCHEMAWERK_CONFIG_DIR) return env.SCHEMAWERK_CONFIG_DIR;
  const base = env.XDG_CONFIG_HOME || env.APPDATA || join(homedir(), '.config');
  return join(base, 'schemawerk');
}

const storeFile = () => join(configDir(), 'sources.json');

function readAll(): Record<string, RememberedSource> {
  try {
    const value: unknown = JSON.parse(readFileSync(storeFile(), 'utf8'));
    return value && typeof value === 'object' ? (value as Record<string, RememberedSource>) : {};
  } catch {
    return {};
  }
}

/** Gemmer eller glemmer (null) en placering. Kan lageret ikke skrives, gælder valget kun nu. */
function write(docId: string, value: RememberedSource | null): void {
  const others = Object.entries(readAll()).filter(([id]) => id !== docId);
  const next = value ? [[docId, value] as const, ...others] : others;
  try {
    mkdirSync(configDir(), { recursive: true });
    writeFileSync(storeFile(), JSON.stringify(Object.fromEntries(next.slice(0, LIMIT)), null, 2));
  } catch {
    // Kommandoen må ikke fejle, fordi indstillingerne ikke kan skrives.
  }
}

const probe: SourceTreeProbe = {
  home: homedir(),
  isRepository: (dir) => Promise.resolve(existsSync(join(dir, '.git'))),
};

export const forgetSource = (docId: string) => write(docId, null);

/** Placeringerne for dokumentet i den rækkefølge, de skal prøves. */
export async function sourcesFor(
  doc: DiagramDocument,
  file: string,
): Promise<readonly (readonly string[])[]> {
  const path = resolve(file);
  const fromFile = await resolveSources(path, doc.metadata.codeSource, probe);
  return sourceCandidates(readAll()[doc.id], path, fromFile);
}

/** Husker placeringen og giver dokumentet den relative sti, der må stå i filen. */
export async function withRememberedSource(
  doc: DiagramDocument,
  file: string,
  paths: readonly string[],
): Promise<DiagramDocument> {
  const path = resolve(file);
  write(doc.id, { paths, file: path });
  return withCodeSource(doc, await relativeSources(path, paths, probe));
}
