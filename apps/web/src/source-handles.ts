// Copyright (c) 2026 Henrik Juhl. All rights reserved.

/** De dele af File System Access API, som TypeScripts DOM-typer ikke har med. */

type Permission = 'granted' | 'denied' | 'prompt';
interface WithPermission {
  queryPermission?(options: { mode: 'read' }): Promise<Permission>;
  requestPermission?(options: { mode: 'read' }): Promise<Permission>;
}

export type DirectoryHandle = FileSystemDirectoryHandle &
  WithPermission & {
    values(): AsyncIterable<FileSystemDirectoryHandle | FileSystemFileHandle>;
  };
export type FileHandle = FileSystemFileHandle & WithPermission;
export type SourceHandle = DirectoryHandle | FileHandle;

/** Det der huskes om en placering: navnet, og håndtagene hvor browseren har dem. */
export interface WebLocation {
  readonly name: string;
  readonly handles?: readonly SourceHandle[];
}

export interface PickerWindow {
  showDirectoryPicker?: (options?: { mode: 'read' }) => Promise<DirectoryHandle>;
  showOpenFilePicker?: (options?: { multiple: boolean }) => Promise<FileHandle[]>;
}

export async function hasPermission(handles: readonly SourceHandle[]): Promise<boolean> {
  for (const handle of handles)
    if (handle.queryPermission && (await handle.queryPermission({ mode: 'read' })) !== 'granted')
      return false;
  return true;
}

/** Beder om læseadgang igen; skal kaldes fra et klik, når den ikke allerede er givet. */
export async function requestAccess(handles: readonly SourceHandle[]): Promise<boolean> {
  for (const handle of handles) {
    if (await hasPermission([handle])) continue;
    if ((await handle.requestPermission?.({ mode: 'read' })) !== 'granted') return false;
  }
  return true;
}
