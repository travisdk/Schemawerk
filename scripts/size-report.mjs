// Copyright (c) 2026 Henrik Juhl. All rights reserved.
/**
 * Lister filer og funktioner over størrelsesgrænserne (se CLAUDE.md), sorteret efter størrelse.
 *
 *   pnpm size:report          rapport
 *   pnpm size:report --json   maskinlæsbar
 */
import { FILE_LIMIT, sizeFindings } from './size-findings.mjs';

const SECTIONS = [
  ['max-lines', `Filer over ${FILE_LIMIT} linjer kode`, 'linjer'],
  ['max-lines-per-function', 'Funktioner og komponenter over 60 linjer', 'linjer'],
  ['complexity', 'Funktioner med kompleksitet over 15', 'kompleksitet'],
];

const findings = await sizeFindings();
if (process.argv.includes('--json')) {
  console.log(JSON.stringify(findings, null, 2));
} else {
  for (const [rule, title, unit] of SECTIONS) {
    const rows = findings.filter((f) => f.rule === rule).sort((a, b) => b.size - a.size);
    console.log(`\n${title} (${rows.length})`);
    if (rows.length === 0) continue;
    const width = Math.max(...rows.map((r) => r.package.length));
    for (const r of rows) {
      const where = r.name ? `${r.path}:${r.line}  ${r.name}` : r.path;
      console.log(
        `  ${String(r.size).padStart(5)} ${unit.padEnd(12)} ${r.package.padEnd(width)}  ${where}`,
      );
    }
  }
  console.log('');
}
