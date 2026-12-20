// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { ask } from '@tauri-apps/plugin-dialog';
import { exists, mkdir, readFile, writeFile, writeTextFile } from '@tauri-apps/plugin-fs';
import type { BundleExportRequest, ImportFilesRequest } from '@schemawerk/editor';
import type { ImportResources } from '@schemawerk/core';
import { t } from './messages';

/** Mappen en fil ligger i, med platformens skilletegn. */
function dirOf(path: string): string {
  const sep = path.includes('\\') && !path.includes('/') ? '\\' : '/';
  const index = path.lastIndexOf(sep);
  return index >= 0 ? path.slice(0, index) : '.';
}

/** Stien relativt til mappen; ".." og absolutte stier hentes ikke. */
function joinSafe(dir: string, relative: string): string | null {
  const parts = relative
    .replace(/\\/g, '/')
    .split('/')
    .filter((p) => p !== '' && p !== '.');
  if (parts.some((p) => p === '..') || relative.startsWith('/')) return null;
  const sep = dir.includes('\\') && !dir.includes('/') ? '\\' : '/';
  return [dir, ...parts].join(sep);
}

/** Læser de filer en import refererer til, fra mappen til den valgte fil (fx .mm-filen). */
export async function readImportFilesFromDisk(
  request: ImportFilesRequest,
): Promise<ImportResources | null> {
  if (typeof request.base !== 'string') return null;
  const dir = dirOf(request.base);
  const files = new Map<string, Uint8Array>();
  for (const path of request.paths) {
    const full = joinSafe(dir, path);
    if (full === null) continue;
    try {
      files.set(path.replace(/\\/g, '/').replace(/^\.\//, ''), await readFile(full));
    } catch {
      // Manglende filer nævnes i importens advarsler.
    }
  }
  return { resolve: (path) => files.get(path) ?? null };
}

/** Gemmer teksten og filerne ved siden af den (fx Images-mappen ved siden af .mm). */
export async function saveBundleToDisk(
  path: string,
  request: BundleExportRequest,
): Promise<boolean> {
  const targets = request.files.map((f) => ({ f, full: joinSafe(dirOf(path), f.path) }));
  if (targets.some((x) => x.full === null)) return false;
  const existing: string[] = [];
  for (const { f, full } of targets) if (full && (await exists(full))) existing.push(f.path);
  if (existing.length > 0) {
    const replace = await ask(t('code.overwriteFiles', { files: existing.join(', ') }), {
      title: t('code.overwriteTitle'),
      kind: 'warning',
      okLabel: t('code.replace'),
      cancelLabel: t('confirm.cancel'),
    });
    if (!replace) return false;
  }
  // Filerne skrives først: en færdig tekstfil (fx .mm) har så altid sine billeder ved siden af sig.
  for (const { f, full } of targets) {
    if (!full) continue;
    await mkdir(dirOf(full), { recursive: true });
    await writeFile(full, f.bytes);
  }
  await writeTextFile(path, request.text);
  return true;
}
