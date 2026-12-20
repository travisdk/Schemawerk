// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll } from 'vitest';

// Testene må aldrig skrive i brugerens egne indstillinger. Hver testfil får sin egen mappe: filerne kører
// parallelt, og kildelageret (`sources.json`) er én fil, som de ellers læser og skriver til samme tid.
const dir = mkdtempSync(join(tmpdir(), 'schemawerk-cli-test-'));
process.env.SCHEMAWERK_CONFIG_DIR = dir;
afterAll(() => rmSync(dir, { recursive: true, force: true }));
