// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { spawnSync } from 'node:child_process';

/** Siger én gang ved kørslens start, hvis tests bliver sprunget over, og hvad der mangler. */
export default function globalSetup(): void {
  if (spawnSync('pdftoppm', ['-v']).error)
    console.warn(
      'ADVARSEL: pdftoppm mangler: de visuelle PDF-tests springes over. ' +
        'Installér: sudo apt install poppler-utils (macOS: brew install poppler)',
    );
}
