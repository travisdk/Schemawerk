// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll } from 'vitest';
import type { Io } from '../cli/io';

/** En midlertidig mappe der ryddes efter testfilen. */
export function tempDirFactory(): () => string {
  const dirs: string[] = [];
  afterAll(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true })));
  return () => {
    const dir = mkdtempSync(join(tmpdir(), 'swerk-test-'));
    dirs.push(dir);
    return dir;
  };
}

export interface CapturedIo extends Io {
  readonly stdout: () => string;
  readonly stderr: () => string;
}

export function captureIo(stdin = ''): CapturedIo {
  let out = '';
  let err = '';
  return {
    out: (t) => (out += t),
    err: (t) => (err += t),
    readStdin: () => stdin,
    cwd: process.cwd(),
    stdout: () => out,
    stderr: () => err,
  };
}
