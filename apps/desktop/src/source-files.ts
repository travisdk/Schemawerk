// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { open } from '@tauri-apps/plugin-dialog';
import { readDir, readTextFile } from '@tauri-apps/plugin-fs';
import type { SourceFileSet, SourceFilesRequest } from '@schemawerk/editor';

/** Mapper der aldrig læses (afhængigheder og byggeresultater). */
const SKIPPED = new Set(['node_modules', 'bin', 'obj', '.git', 'dist', 'build']);

const separator = (path: string) => (path.includes('\\') && !path.includes('/') ? '\\' : '/');
const baseName = (path: string) => path.split(/[\\/]/).filter(Boolean).pop() ?? path;

/** Alle filer med de ønskede endelser under en mappe, med stier relative til mappens overmappe. */
async function walk(
  dir: string,
  prefix: string,
  wanted: ReadonlySet<string>,
  out: { path: string; text: string }[],
): Promise<void> {
  const sep = separator(dir);
  for (const entry of await readDir(dir)) {
    const full = `${dir}${sep}${entry.name}`;
    const relative = `${prefix}/${entry.name}`;
    if (entry.isDirectory) {
      if (!SKIPPED.has(entry.name)) await walk(full, relative, wanted, out);
    } else if (wanted.has(entry.name.split('.').pop()?.toLowerCase() ?? '')) {
      out.push({ path: relative, text: await readTextFile(full) });
    }
  }
}

/** Vælg en mappe (rekursivt) eller flere filer i den native dialog. */
export async function pickSourceFiles(request: SourceFilesRequest): Promise<SourceFileSet | null> {
  const wanted = new Set(request.extensions.map((e) => e.toLowerCase()));
  const files: { path: string; text: string }[] = [];
  if (request.mode === 'directory') {
    const dir = await open({ directory: true, multiple: false });
    if (typeof dir !== 'string') return null;
    await walk(dir, baseName(dir), wanted, files);
  } else {
    const picked = await open({
      multiple: true,
      directory: false,
      filters: [{ name: 'Code', extensions: [...request.extensions] }],
    });
    if (!Array.isArray(picked) || picked.length === 0) return null;
    for (const path of picked) files.push({ path: baseName(path), text: await readTextFile(path) });
  }
  return { files };
}
