// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { randomBytes } from 'node:crypto';
import { readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import {
  parseDocument,
  serializeDocument,
  setMetadata,
  type DiagramDocument,
} from '@schemawerk/core';
import { registry, UserError } from '../types';

/** Læser en .swerk-fil. Fejl får en forklarende besked med filnavnet. */
export function readDocumentFile(path: string): DiagramDocument {
  let text: string;
  try {
    text = readFileSync(path, 'utf8');
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'ENOENT') throw new UserError(`File not found: ${path}`);
    throw new UserError(`Cannot read ${path}: ${(error as Error).message}`);
  }
  const parsed = parseDocument(text, { registry });
  if (!parsed.ok) {
    const details = parsed.errors.map((e) => (e.path ? `${e.path}: ${e.message}` : e.message));
    throw new UserError(`${path} is not a valid Schemawerk file:\n  ${details.join('\n  ')}`);
  }
  return parsed.document;
}

/**
 * Skriver filen atomisk: først en midlertidig fil i samme mappe, derefter
 * omdøbning, så en læser (fx desktop-appen) aldrig ser en halv fil.
 */
export function writeFileAtomic(path: string, data: string | Uint8Array): void {
  const temp = join(dirname(path), `.${randomBytes(6).toString('hex')}.schemawerk.tmp`);
  try {
    writeFileSync(temp, data);
    renameSync(temp, path);
  } catch (error) {
    try {
      unlinkSync(temp);
    } catch {
      // Den midlertidige fil blev aldrig oprettet.
    }
    throw new UserError(`Cannot write ${path}: ${(error as Error).message}`);
  }
}

/** Gemmer dokumentet med nyt ændringstidspunkt (atomisk). */
export function writeDocumentFile(path: string, doc: DiagramDocument): void {
  const stamped = setMetadata({ modifiedAt: new Date().toISOString() }).apply(doc).doc;
  writeFileAtomic(path, serializeDocument(stamped));
}
