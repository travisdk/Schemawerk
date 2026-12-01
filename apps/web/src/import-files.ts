// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { ImportFilesRequest } from '@schemawerk/editor';
import type { ImportResources } from '@schemawerk/core';
import { t } from './messages';

type PickedFile = File & { readonly webkitRelativePath: string };

/** Vælg filer (flere) eller en mappe; stien relativt til mappens rod bruges til at matche. */
function pick(folder: boolean): Promise<PickedFile[] | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.multiple = true;
    input.accept = 'image/*,.svg';
    if (folder) input.setAttribute('webkitdirectory', '');
    input.style.display = 'none';
    let settled = false;
    const finish = (files: PickedFile[] | null) => {
      if (settled) return;
      settled = true;
      input.remove();
      resolve(files);
    };
    input.addEventListener('change', () => {
      const files = [...(input.files ?? [])] as PickedFile[];
      finish(files.length > 0 ? files : null);
    });
    input.addEventListener('cancel', () => finish(null));
    document.body.appendChild(input);
    input.click();
  });
}

/** Stien uden mappens navn (den første del af webkitRelativePath), så Images/x.png matcher en valgt mappe. */
function pathInFolder(file: PickedFile): string {
  const parts = file.webkitRelativePath.split('/');
  return parts.length > 1 ? parts.slice(1).join('/') : file.name;
}

const baseName = (path: string) => path.split('/').pop() ?? path;

/**
 * Billedfiler til en import på web: brugeren vælger en mappe eller enkeltfiler. Filer matches på sti, og
 * en enkeltfil matches på navn. Annulleres valget, hentes intet.
 */
export async function readImportFilesInWeb(
  _request: ImportFilesRequest,
  confirm: (message: string) => Promise<boolean>,
): Promise<ImportResources | null> {
  const folder = await confirm(t('import.chooseSource'));
  const picked = await pick(folder);
  if (!picked) return null;
  const byPath = new Map<string, Uint8Array>();
  const byName = new Map<string, Uint8Array>();
  for (const file of picked) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    byPath.set(pathInFolder(file), bytes);
    byName.set(file.name, bytes);
  }
  return { resolve: (path) => byPath.get(path) ?? byName.get(baseName(path)) ?? null };
}
