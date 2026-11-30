// Copyright (c) 2026 Henrik Juhl. All rights reserved.
/**
 * Lister filer og funktioner over størrelsesgrænserne (se CLAUDE.md), sorteret
 * efter størrelse, med pakke og sti.
 *
 * TypeScript/JavaScript måles med de samme ESLint-regler som `pnpm lint` bruger
 * (max-lines, max-lines-per-function og complexity i eslint.config.js), så
 * rapporten og lint-advarslerne altid er enige. CSS tælles her, med samme
 * grænse for filer og samme regel om tomme linjer og kommentarer.
 *
 *   pnpm size:report          rapport
 *   pnpm size:report --json   maskinlæsbar
 */
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { ESLint } from 'eslint';

const FILE_LIMIT = 250;
const SIZE_RULES = new Set(['max-lines', 'max-lines-per-function', 'complexity']);
/** Undtaget som i eslint.config.js: tests, e2e, genererede filer og rene datatabeller. */
const EXEMPT = [
  /\.test\.[jt]sx?$/,
  /\.spec\.[jt]sx?$/,
  /(^|\/)e2e\//,
  /(^|\/)gen\//,
  /\/locales\//,
];

const root = execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim();

/** "packages/editor/src/x.ts" → "editor"; "apps/web/…" → "web"; ellers "(rod)". */
function packageOf(path) {
  const match = /^(?:packages|apps)\/([^/]+)\//.exec(path);
  return match ? match[1] : '(rod)';
}

function cssCodeLines(text) {
  return text
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .filter((line) => line.trim() !== '').length;
}

async function lintFindings() {
  const eslint = new ESLint({ cwd: root, ruleFilter: ({ ruleId }) => SIZE_RULES.has(ruleId) });
  const results = await eslint.lintFiles(['.']);
  const findings = [];
  for (const result of results) {
    const path = result.filePath.slice(root.length + 1);
    for (const message of result.messages) {
      if (!SIZE_RULES.has(message.ruleId)) continue;
      const size = Number(
        /\((\d+)\)|complexity of (\d+)/.exec(message.message)?.slice(1).find(Boolean),
      );
      const name = /^(?:Async )?(?:Function|Method|Arrow function)(?: '([^']+)')?/.exec(
        message.message,
      );
      findings.push({
        rule: message.ruleId,
        size,
        package: packageOf(path),
        path,
        line: message.line,
        name: name ? (name[1] ?? '(anonym)') : null,
      });
    }
  }
  return findings;
}

function cssFindings() {
  const files = execFileSync('git', ['ls-files', '*.css'], { cwd: root, encoding: 'utf8' })
    .split('\n')
    .filter((f) => f && !EXEMPT.some((re) => re.test(f)));
  return files
    .map((path) => ({
      rule: 'max-lines',
      size: cssCodeLines(readFileSync(`${root}/${path}`, 'utf8')),
      package: packageOf(path),
      path,
      line: 1,
      name: null,
    }))
    .filter((f) => f.size > FILE_LIMIT);
}

const SECTIONS = [
  ['max-lines', `Filer over ${FILE_LIMIT} linjer kode`, 'linjer'],
  ['max-lines-per-function', 'Funktioner og komponenter over 60 linjer', 'linjer'],
  ['complexity', 'Funktioner med kompleksitet over 15', 'kompleksitet'],
];

const findings = [...(await lintFindings()), ...cssFindings()];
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
