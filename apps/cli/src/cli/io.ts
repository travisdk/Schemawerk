// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { readFileSync } from 'node:fs';
import { UserError } from '../types';

/** Alt kommandoerne har brug for udefra, så de kan testes uden proces og terminal. */
export interface Io {
  out(text: string): void;
  err(text: string): void;
  readStdin(): string;
  readonly cwd: string;
}

/** Lukker modtageren pipen (fx `| head`), er der ikke mere at skrive til; det er ikke en fejl. */
export function ignoreBrokenPipe(stream: Pick<NodeJS.WriteStream, 'on'>): void {
  stream.on('error', (error: NodeJS.ErrnoException) => {
    if (error.code !== 'EPIPE') throw error;
  });
}

export const processIo: Io = {
  out: (text) => process.stdout.write(text),
  err: (text) => process.stderr.write(text),
  readStdin: () => readFileSync(0, 'utf8'),
  cwd: process.cwd(),
};

/** Læser en inddatafil, eller standard input for "-". */
export function readInput(io: Io, path: string): string {
  if (path === '-') return io.readStdin();
  try {
    return readFileSync(path, 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT')
      throw new UserError(`File not found: ${path}`);
    throw new UserError(`Cannot read ${path}: ${(error as Error).message}`);
  }
}

export const line = (text: string) => `${text}\n`;
