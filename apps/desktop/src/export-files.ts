// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { ask, open } from '@tauri-apps/plugin-dialog';
import { exists, writeFile, writeTextFile } from '@tauri-apps/plugin-fs';
import type { OutputFile } from '@schemawerk/editor';
import { t } from './messages';

/**
 * Gemmer filerne i en mappe brugeren vælger. Findes en fil allerede, spørges der først, og hvis
 * brugeren siger nej, skrives ingen fil.
 */
export async function saveFilesToDirectory(files: readonly OutputFile[]): Promise<boolean> {
  const dir = await open({ directory: true, multiple: false });
  if (typeof dir !== 'string') return false;
  const sep = dir.includes('\\') && !dir.includes('/') ? '\\' : '/';
  const targets = files.map((f) => ({ name: f.path, path: `${dir}${sep}${f.path}`, file: f }));
  const existing: string[] = [];
  for (const target of targets) if (await exists(target.path)) existing.push(target.name);
  if (existing.length > 0) {
    const replace = await ask(t('code.overwriteFiles', { files: existing.join(', ') }), {
      title: t('code.overwriteTitle'),
      kind: 'warning',
      okLabel: t('code.replace'),
      cancelLabel: t('confirm.cancel'),
    });
    if (!replace) return false;
  }
  for (const { path, file } of targets) {
    if ('bytes' in file) await writeFile(path, file.bytes);
    else await writeTextFile(path, file.text);
  }
  return true;
}
