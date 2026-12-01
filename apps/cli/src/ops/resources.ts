// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { readFileSync } from 'node:fs';
import { isAbsolute, join, relative, resolve } from 'node:path';
import type { ImportResources } from '@schemawerk/core';

/**
 * Filer til en import, læst fra disk relativt til mappen (fx .mm-filens mappe).
 * Stier der peger uden for mappen, og http-adresser, hentes ikke.
 */
export function diskResources(baseDir: string): ImportResources {
  const base = resolve(baseDir);
  return {
    resolve(path) {
      if (isAbsolute(path)) return null;
      const full = resolve(join(base, path));
      if (relative(base, full).startsWith('..')) return null;
      try {
        return new Uint8Array(readFileSync(full));
      } catch {
        return null;
      }
    },
  };
}
