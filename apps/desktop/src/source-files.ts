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
  wanted: (name: string) => boolean,
  out: { path: string; text: string }[],
): Promise<void> {
  const sep = separator(dir);
  for (const entry of await readDir(dir)) {
    const full = `${dir}${sep}${entry.name}`;
    const relative = `${prefix}/${entry.name}`;
    if (entry.isDirectory) {
      if (SKIPPED.has(entry.name)) continue;
      // Skjulte mapper ligger uden for appens faste adgang; de springes over, hvis de ikke må læses.
      await walk(full, relative, wanted, out).catch((error: unknown) => {
        if (!entry.name.startsWith('.')) throw error;
      });
    } else if (wanted(entry.name)) {
      out.push({ path: relative, text: await readTextFile(full) });
    }
  }
}

const ANCESTOR_FILES = [
  'Directory.Build.props',
  'Directory.Build.targets',
  'Directory.Packages.props',
];
const MAX_LEVELS = 8;

const parentOf = (path: string) => path.replace(/[\\/][^\\/]*[\\/]?$/, '');

/**
 * Projektfilerne i mapperne ovenfor den valgte (`Directory.Build.props` m.fl. og den nærmeste `.csproj`, hvis
 * den valgte mappe ingen har), med stier som `../Directory.Build.props`. Mapper programmet ikke må læse
 * (udenfor den valgte mappes adgang) springes over.
 */
async function ancestorProjectFiles(
  dir: string,
  hasProject: boolean,
  out: { path: string; text: string }[],
): Promise<void> {
  let needProject = !hasProject;
  let current = parentOf(dir);
  for (let level = 0; level < MAX_LEVELS && current !== '' && current !== dir; level++) {
    try {
      const sep = separator(current);
      const prefix = level === 0 ? '' : `${'../'.repeat(level - 1)}..`;
      const names = (await readDir(current)).filter((e) => !e.isDirectory).map((e) => e.name);
      const wanted = names.filter(
        (n) => ANCESTOR_FILES.includes(n) || (needProject && n.toLowerCase().endsWith('.csproj')),
      );
      if (wanted.some((n) => n.toLowerCase().endsWith('.csproj'))) needProject = false;
      for (const name of wanted)
        out.push({
          path: prefix ? `${prefix}/${name}` : name,
          text: await readTextFile(`${current}${sep}${name}`),
        });
    } catch {
      return;
    }
    current = parentOf(current);
  }
}

type Request = Omit<SourceFilesRequest, 'mode'>;

function matcher(request: Request): (name: string) => boolean {
  const extensions = new Set(request.extensions.map((e) => e.toLowerCase()));
  return (name) =>
    extensions.has(name.split('.').pop()?.toLowerCase() ?? '') ||
    Boolean(request.names?.includes(name));
}

/** En mappes kildefiler (rekursivt) med projektfilerne, som ved valget i dialogen. */
async function readDirectory(dir: string, request: Request): Promise<SourceFileSet> {
  const files: { path: string; text: string }[] = [];
  await walk(dir, baseName(dir), matcher(request), files);
  if (files.some((f) => f.path.endsWith('.cs')))
    await ancestorProjectFiles(
      dir,
      files.some((f) => f.path.toLowerCase().endsWith('.csproj')),
      files,
    );
  return { files, root: dir, location: [dir] };
}

async function readChosen(paths: readonly string[]): Promise<SourceFileSet> {
  const files = [];
  for (const path of paths) files.push({ path: baseName(path), text: await readTextFile(path) });
  return { files, location: [...paths] };
}

/** Læser en husket placering igen: en mappe eller enkelte filer. Fejler når den ikke kan læses. */
export async function readSourcePaths(
  paths: readonly string[],
  request: Request,
): Promise<SourceFileSet> {
  const [only = ''] = paths;
  if (paths.length > 1) return readChosen(paths);
  try {
    return await readDirectory(only, request);
  } catch (error) {
    // Ikke en mappe: så er det én valgt fil.
    return readChosen(paths).catch(() => Promise.reject(error as Error));
  }
}

/** Vælg en mappe (rekursivt) eller flere filer i den native dialog. */
export async function pickSourceFiles(request: SourceFilesRequest): Promise<SourceFileSet | null> {
  if (request.mode === 'directory') {
    const dir = await open({ directory: true, multiple: false, recursive: true });
    return typeof dir === 'string' ? readDirectory(dir, request) : null;
  }
  const picked = await open({
    multiple: true,
    directory: false,
    filters: [{ name: 'Code', extensions: [...request.extensions] }],
  });
  return Array.isArray(picked) && picked.length > 0 ? readChosen(picked) : null;
}
