// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { ask, open, save } from '@tauri-apps/plugin-dialog';
import { readFile, readTextFile, writeFile, writeTextFile } from '@tauri-apps/plugin-fs';
import type { FileFilter, PlatformServices, SaveRequest } from '@schemawerk/editor';
import { createFileWatcher } from './file-watch';
import { desktopSources } from './source-memory';
import { saveFilesToDirectory } from './export-files';
import { readImportFilesFromDisk, saveBundleToDisk } from './bundle-files';
import { t } from './messages';

function fileName(path: string): string {
  return path.split(/[\\/]/).pop() ?? path;
}

/** GTK's gem-dialog tilføjer ikke selv filendelsen. */
function withExtension(path: string, filters: readonly FileFilter[]): string {
  const extensions = filters.flatMap((f) => f.extensions);
  const lower = path.toLowerCase();
  if (extensions.length === 0 || extensions.some((e) => lower.endsWith(`.${e.toLowerCase()}`)))
    return path;
  return `${path}.${extensions[0]}`;
}

const dialogFilters = (filters: readonly FileFilter[]) =>
  filters.map((f) => ({ name: f.name, extensions: [...f.extensions] }));

/** Skriver dokumentet (med kildestien set fra filen) og fortæller filovervågningen om det. */
async function writeText(
  watcher: ReturnType<typeof createFileWatcher>,
  path: string,
  request: SaveRequest,
): Promise<void> {
  const text = request.textFor ? await request.textFor(path) : request.text;
  await writeTextFile(path, text);
  watcher.remember(path, text);
}

// Over 60 linjer bevidst: én metode pr. platformsfunktion (samme objekt), som web-platformen.
/** PlatformServices for desktop via Tauri's dialog- og fs-plugins. Referencen er filstien. */
export function createTauriPlatform(): PlatformServices {
  const watcher = createFileWatcher(readTextFile);
  return {
    kind: 'desktop',

    ...desktopSources,
    saveFilesToDirectory,
    readImportFiles: readImportFilesFromDisk,
    async exportBundle(request) {
      const chosen = await save({
        defaultPath: request.suggestedName,
        filters: dialogFilters(request.filters),
      });
      if (!chosen) return false;
      return saveBundleToDisk(withExtension(chosen, request.filters), request);
    },

    async openTextFile(filters) {
      const path = await open({
        multiple: false,
        directory: false,
        filters: dialogFilters(filters),
      });
      if (typeof path !== 'string') return null;
      const text = await readTextFile(path);
      watcher.remember(path, text);
      return { name: fileName(path), text, ref: path };
    },

    async openBinaryFile(filters) {
      const path = await open({
        multiple: false,
        directory: false,
        filters: dialogFilters(filters),
      });
      if (typeof path !== 'string') return null;
      return { name: fileName(path), bytes: await readFile(path), ref: path };
    },

    async saveTextFile(request) {
      const chosen =
        typeof request.ref === 'string'
          ? request.ref
          : await save({
              // Ved en fil fra før omdøbningen: start i dens mappe.
              defaultPath:
                typeof request.near === 'string'
                  ? request.near.replace(/[^\\/]*$/, request.suggestedName)
                  : request.suggestedName,
              filters: dialogFilters(request.filters),
            });
      if (!chosen) return null;
      const path = withExtension(chosen, request.filters);
      await writeText(watcher, path, request);
      return { name: fileName(path), ref: path };
    },

    async exportFile(request) {
      const chosen = await save({
        defaultPath: request.suggestedName,
        filters: dialogFilters(request.filters),
      });
      if (!chosen) return false;
      const path = withExtension(chosen, request.filters);
      if (typeof request.data === 'string') await writeTextFile(path, request.data);
      else await writeFile(path, request.data);
      return true;
    },

    watchFile: (ref, onChange) =>
      typeof ref === 'string' ? watcher.watch(ref, onChange) : () => undefined,

    confirm(message) {
      return ask(message, {
        title: 'Schemawerk',
        kind: 'warning',
        okLabel: t('confirm.discardOk'),
        cancelLabel: t('confirm.cancel'),
      });
    },
  };
}
