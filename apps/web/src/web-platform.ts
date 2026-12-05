// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { pickSourceFiles } from './source-files';
import { readImportFilesInWeb } from './import-files';
import type {
  BinaryFile,
  ExportRequest,
  FileFilter,
  OpenedFile,
  PlatformServices,
  SavedFile,
  SaveRequest,
} from '@schemawerk/editor';

interface PickerType {
  description: string;
  accept: Record<string, string[]>;
}

interface FileSystemAccessWindow {
  showOpenFilePicker?: (options?: {
    types?: PickerType[];
    multiple?: boolean;
  }) => Promise<FileSystemFileHandle[]>;
  showSaveFilePicker?: (options?: {
    types?: PickerType[];
    suggestedName?: string;
    startIn?: FileSystemHandle;
  }) => Promise<FileSystemFileHandle>;
}

const MIME_BY_EXTENSION: Record<string, string> = {
  swerk: 'application/json',
  // Filer fra før omdøbningen.
  diagrammix: 'application/json',
  json: 'application/json',
  md: 'text/markdown',
  markdown: 'text/markdown',
  txt: 'text/plain',
  svg: 'image/svg+xml',
  png: 'image/png',
};

function pickerTypes(filters: readonly FileFilter[]): PickerType[] {
  return filters.map((f) => {
    const accept: Record<string, string[]> = {};
    for (const ext of f.extensions) {
      const mime = MIME_BY_EXTENSION[ext] ?? 'application/octet-stream';
      (accept[mime] ??= []).push(`.${ext}`);
    }
    return { description: f.name, accept };
  });
}

function isAbort(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError';
}

function toBlob(data: string | Uint8Array, mimeType: string): Blob {
  return new Blob([typeof data === 'string' ? data : new Uint8Array(data)], { type: mimeType });
}

/** Fallback: hent fil via et skjult <input type="file">. */
function pickWithInput(filters: readonly FileFilter[]): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = filters.flatMap((f) => f.extensions.map((e) => `.${e}`)).join(',');
    input.style.display = 'none';
    let settled = false;
    const finish = (file: File | null) => {
      if (settled) return;
      settled = true;
      input.remove();
      resolve(file);
    };
    input.addEventListener('change', () => finish(input.files?.[0] ?? null));
    input.addEventListener('cancel', () => finish(null));
    document.body.appendChild(input);
    input.click();
  });
}

/** Fallback: gem via download. */
export function download(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

async function writeHandle(handle: FileSystemFileHandle, blob: Blob): Promise<void> {
  const writable = await handle.createWritable();
  await writable.write(blob);
  await writable.close();
}

// Over 60 linjer bevidst: én metode pr. platformsfunktion (samme objekt); en opdeling ville sprede
// det fælles fil-vælger-grundlag over flere filer.
/**
 * PlatformServices for browseren. Bruger File System Access API hvor det findes
 * (Chromium), så "Gem" kan skrive tilbage til samme fil; ellers download og filvælger.
 */
export function createWebPlatform(win: Window & FileSystemAccessWindow = window): PlatformServices {
  const fsa =
    typeof win.showOpenFilePicker === 'function' && typeof win.showSaveFilePicker === 'function';

  return {
    kind: 'web',

    openSourceFiles: pickSourceFiles,

    readImportFiles: (request) =>
      readImportFilesInWeb(request, async (message) => win.confirm(message)),

    async openTextFile(filters): Promise<OpenedFile | null> {
      if (fsa && win.showOpenFilePicker) {
        try {
          const [handle] = await win.showOpenFilePicker({
            types: pickerTypes(filters),
            multiple: false,
          });
          if (!handle) return null;
          const file = await handle.getFile();
          return { name: file.name, text: await file.text(), ref: handle };
        } catch (error) {
          if (isAbort(error)) return null;
          throw error;
        }
      }
      const file = await pickWithInput(filters);
      return file ? { name: file.name, text: await file.text(), ref: null } : null;
    },

    async openBinaryFile(filters): Promise<BinaryFile | null> {
      if (fsa && win.showOpenFilePicker) {
        try {
          const [handle] = await win.showOpenFilePicker({
            types: pickerTypes(filters),
            multiple: false,
          });
          if (!handle) return null;
          const file = await handle.getFile();
          return { name: file.name, bytes: new Uint8Array(await file.arrayBuffer()), ref: handle };
        } catch (error) {
          if (isAbort(error)) return null;
          throw error;
        }
      }
      const file = await pickWithInput(filters);
      return file ? { name: file.name, bytes: new Uint8Array(await file.arrayBuffer()) } : null;
    },

    async saveTextFile(request: SaveRequest): Promise<SavedFile | null> {
      const blob = toBlob(request.text, 'application/json');
      if (fsa && win.showSaveFilePicker) {
        try {
          const handle =
            request.ref instanceof Object && 'createWritable' in request.ref
              ? (request.ref as FileSystemFileHandle)
              : await win.showSaveFilePicker({
                  suggestedName: request.suggestedName,
                  types: pickerTypes(request.filters),
                  // Ved en fil fra før omdøbningen: start i dens mappe.
                  ...(request.near instanceof Object && 'kind' in request.near
                    ? { startIn: request.near as FileSystemHandle }
                    : {}),
                });
          await writeHandle(handle, blob);
          return { name: handle.name, ref: handle };
        } catch (error) {
          if (isAbort(error)) return null;
          throw error;
        }
      }
      download(blob, request.suggestedName);
      return { name: request.suggestedName, ref: null };
    },

    async exportFile(request: ExportRequest): Promise<boolean> {
      const blob = toBlob(request.data, request.mimeType);
      if (fsa && win.showSaveFilePicker) {
        try {
          const handle = await win.showSaveFilePicker({
            suggestedName: request.suggestedName,
            types: pickerTypes(request.filters),
          });
          await writeHandle(handle, blob);
          return true;
        } catch (error) {
          if (isAbort(error)) return false;
          throw error;
        }
      }
      download(blob, request.suggestedName);
      return true;
    },

    async confirm(message) {
      return win.confirm(message);
    },
  };
}
