// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { SourceFileSet, SourceFilesRequest } from '@schemawerk/editor';
import type { DirectoryHandle, PickerWindow, SourceHandle, WebLocation } from './source-handles';

/** Mapper der aldrig læses (afhængigheder og byggeresultater). */
const SKIPPED = /(^|\/)(node_modules|bin|obj|\.git|dist|build)\//;

type Request = Omit<SourceFilesRequest, 'mode'>;
interface Found {
  readonly path: string;
  file(): Promise<File>;
}

/** Læser de filer, der har en af endelserne eller navnene. */
async function readWanted(found: readonly Found[], request: Request) {
  const wanted = new Set(request.extensions.map((e) => e.toLowerCase()));
  const files = [];
  for (const { path, file } of found) {
    const extension = path.split('.').pop()?.toLowerCase() ?? '';
    const named = request.names?.includes(path.split('/').pop() ?? '') ?? false;
    if ((!wanted.has(extension) && !named) || SKIPPED.test(path)) continue;
    files.push({ path, text: await (await file()).text() });
  }
  return files;
}

async function walk(dir: DirectoryHandle, prefix: string, out: Found[]): Promise<void> {
  for await (const entry of dir.values()) {
    const path = `${prefix}/${entry.name}`;
    if (entry.kind === 'file') out.push({ path, file: () => entry.getFile() });
    else if (!SKIPPED.test(`${path}/`)) await walk(entry as DirectoryHandle, path, out);
  }
}

/** Læser en mappe eller filer fra deres håndtag; fejler når de ikke længere findes. */
export async function readHandles(
  handles: readonly SourceHandle[],
  name: string,
  request: Request,
): Promise<SourceFileSet> {
  const found: Found[] = [];
  for (const handle of handles)
    if (handle.kind === 'directory') await walk(handle, handle.name, found);
    else found.push({ path: handle.name, file: () => handle.getFile() });
  const location: WebLocation = { name, handles };
  return { files: await readWanted(found, request), location };
}

/** Browserens egen vælger, når den giver håndtag, der kan huskes. undefined: brug filfeltet. */
async function pickHandles(
  mode: SourceFilesRequest['mode'],
  win: PickerWindow,
): Promise<readonly SourceHandle[] | null | undefined> {
  if (!win.showDirectoryPicker || !win.showOpenFilePicker) return undefined;
  try {
    if (mode === 'directory') return [await win.showDirectoryPicker({ mode: 'read' })];
    return await win.showOpenFilePicker({ multiple: true });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') return null;
    throw error;
  }
}

type PickedFile = File & { readonly webkitRelativePath: string };

function pickWithInput(mode: SourceFilesRequest['mode']): Promise<PickedFile[] | null> {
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

const nameOf = (paths: readonly string[], mode: SourceFilesRequest['mode']) =>
  mode === 'directory' ? (paths[0]?.split('/')[0] ?? '') : paths.join(', ');

/** Vælg en mappe (med undermapper) eller flere filer og læs dem med de ønskede endelser. */
export async function pickSourceFiles(request: SourceFilesRequest): Promise<SourceFileSet | null> {
  const handles = await pickHandles(request.mode, window as unknown as PickerWindow);
  if (handles === null) return null;
  if (handles) {
    const name = handles.map((h) => h.name).join(', ');
    return readHandles(handles, name, request);
  }
  const picked = await pickWithInput(request.mode);
  if (!picked) return null;
  const found = picked.map((file) => ({
    path: file.webkitRelativePath || file.name,
    file: () => Promise.resolve<File>(file),
  }));
  // Uden håndtag kan kun navnet huskes.
  const paths = found.map((f) => f.path);
  const location: WebLocation = { name: nameOf(paths, request.mode) };
  return { files: await readWanted(found, request), location };
}
