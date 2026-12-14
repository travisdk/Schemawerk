// Copyright (c) 2026 Henrik Juhl. All rights reserved.
/**
 * Kører pnpm fra et script. På Windows er pnpm en .cmd-fil, som Node ikke kan starte direkte;
 * dér køres den pnpm, scriptet selv er startet af (npm_execpath), med Node.
 */
import { execFileSync } from 'node:child_process';

export function pnpm(args, options) {
  const entry = process.env.npm_execpath;
  if (process.platform !== 'win32' || !entry) return execFileSync('pnpm', args, options);
  return /\.[cm]?js$/.test(entry)
    ? execFileSync(process.execPath, [entry, ...args], options)
    : execFileSync(entry, args, options);
}
