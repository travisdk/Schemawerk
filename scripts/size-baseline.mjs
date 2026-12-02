// Copyright (c) 2026 Henrik Juhl. All rights reserved.
/**
 * Spærreklink for størrelse (CLAUDE.md, "Størrelse"). `scripts/size-baseline.json` lister hver
 * fil og funktion der stadig overskrider grænserne, med den størrelse den har nu.
 *
 *   pnpm size:check      fejler hvis en overskridelse er ny, er blevet større, eller
 *                        er blevet mindre/forsvundet (baseline skal strammes)
 *   pnpm size:baseline   skriver baseline om til de aktuelle størrelser (strammer den)
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { keyed, sizeFindings } from './size-findings.mjs';

const file = join(dirname(fileURLToPath(import.meta.url)), 'size-baseline.json');
const current = keyed(await sizeFindings());

if (process.argv.includes('--update')) {
  const entries = current.map((f) => ({ key: f.key, rule: f.rule, path: f.path, size: f.size }));
  writeFileSync(file, `${JSON.stringify(entries, null, 2)}\n`);
  console.log(`Baseline skrevet: ${entries.length} overskridelser (scripts/size-baseline.json).`);
  process.exit(0);
}

const baseline = new Map(JSON.parse(readFileSync(file, 'utf8')).map((e) => [e.key, e]));
const problems = [];
const seen = new Set();
for (const f of current) {
  seen.add(f.key);
  const b = baseline.get(f.key);
  if (!b) problems.push(`ny over grænsen: ${f.key} (${f.size})`);
  else if (f.size > b.size) problems.push(`vokset: ${f.key} fra ${b.size} til ${f.size}`);
  else if (f.size < b.size) problems.push(`mindre: ${f.key} fra ${b.size} til ${f.size}`);
}
for (const [key, b] of baseline) {
  if (!seen.has(key)) problems.push(`under grænsen nu (fjernes fra baseline): ${key} (${b.size})`);
}

if (problems.length > 0) {
  console.error('Størrelse: spærreklinken fejler:');
  for (const p of problems) console.error(`  - ${p}`);
  console.error(
    'Del filen/funktionen op, eller kør `pnpm size:baseline` når en overskridelse er blevet mindre.',
  );
  process.exit(1);
}
console.log(`Størrelse OK: ${current.length} overskridelser, alle på baseline.`);
