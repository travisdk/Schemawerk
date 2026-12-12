// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { SourceFileSet, SourceFilesRequest } from '@schemawerk/editor';

/** Mapper der aldrig læses (afhængigheder og byggeresultater). */
const SKIPPED = /(^|\/)(node_modules|bin|obj|\.git|dist|build)\//;

type PickedFile = File & { readonly webkitRelativePath: string };

function pick(mode: SourceFilesRequest['mode']): Promise<PickedFile[] | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.multiple = true;
    if (mode === 'directory') input.setAttribute('webkitdirectory', '');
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

/** Vælg en mappe (med undermapper) eller flere filer og læs dem med de ønskede endelser. */
export async function pickSourceFiles(request: SourceFilesRequest): Promise<SourceFileSet | null> {
  const picked = await pick(request.mode);
  if (!picked) return null;
  const wanted = new Set(request.extensions.map((e) => e.toLowerCase()));
  const files = [];
  for (const file of picked) {
    const path = file.webkitRelativePath || file.name;
    const extension = path.split('.').pop()?.toLowerCase() ?? '';
    const named = request.names?.includes(path.split('/').pop() ?? '') ?? false;
    if ((!wanted.has(extension) && !named) || SKIPPED.test(path)) continue;
    files.push({ path, text: await file.text() });
  }
  return { files };
}
