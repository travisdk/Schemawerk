// Copyright (c) 2026 Henrik Juhl. All rights reserved.
/**
 * Indsamler filer og funktioner over størrelsesgrænserne (se CLAUDE.md). Bruges af
 * `pnpm size:report` (rapport), `pnpm size:baseline` (stram baseline) og
 * `pnpm size:check` (spærreklink i `pnpm verify`), så de altid er enige.
 *
 * TypeScript/JavaScript måles med de samme ESLint-regler som `pnpm lint` bruger
 * (max-lines, max-lines-per-function og complexity i eslint.config.js). CSS tælles
 * med samme grænse for filer og samme regel om tomme linjer og kommentarer.
 */
import { existsSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { ESLint } from 'eslint';

export const FILE_LIMIT = 250;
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
export function packageOf(path) {
  const match = /^(?:packages\/(?:(?:diagrams|shared|export)\/)?|apps\/)([^/]+)\//.exec(path);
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

/**
 * CSS-filer over grænsen i arbejdstræet: committede, staged og endnu ikke tilføjede filer (ikke
 * ignorerede), så en for stor fil fanges før commit. Slettede filer springes over.
 */
export function cssFindings(cwd = root) {
  const list = ['ls-files', '--cached', '--others', '--exclude-standard', '-z', '*.css'];
  const files = execFileSync('git', list, { cwd, encoding: 'utf8' })
    .split('\0')
    .filter((f) => f && !EXEMPT.some((re) => re.test(f)) && existsSync(`${cwd}/${f}`));
  return [...new Set(files)]
    .map((path) => ({
      rule: 'max-lines',
      size: cssCodeLines(readFileSync(`${cwd}/${path}`, 'utf8')),
      package: packageOf(path),
      path,
      line: 1,
      name: null,
    }))
    .filter((f) => f.size > FILE_LIMIT);
}

/** Alle overskridelser, sorteret efter sti og linje. */
export async function sizeFindings() {
  const findings = [...(await lintFindings()), ...cssFindings()];
  return findings.sort((a, b) => a.path.localeCompare(b.path) || a.line - b.line);
}

/**
 * Stabil nøgle for en overskridelse (uden linjenummer, så den flytter sig ikke ved redigering):
 * regel, sti og navn, og et løbenummer for navne der går igen i samme fil.
 */
export function keyed(findings) {
  const seen = new Map();
  return findings.map((f) => {
    const base = `${f.rule} ${f.path} ${f.name ?? ''}`;
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    return { ...f, key: `${base} #${n}` };
  });
}
