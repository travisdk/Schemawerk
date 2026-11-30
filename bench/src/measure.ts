// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

export interface Measurement {
  readonly group: string;
  readonly name: string;
  /** Median i millisekunder. */
  readonly median: number;
  readonly runs: number;
}

/**
 * Kører `fn` et par gange for opvarmning og derefter `runs` gange, og
 * returnerer medianen. `setup` køres før hver kørsel og tæller ikke med.
 */
export function measure<T>(
  run: (input: T) => void,
  setup: () => T,
  options: { runs?: number; warmup?: number; budgetMs?: number } = {},
): { median: number; runs: number } {
  const runs = options.runs ?? 7;
  const budget = options.budgetMs ?? 20_000;
  for (let i = 0; i < (options.warmup ?? 1); i++) run(setup());
  const times: number[] = [];
  const started = performance.now();
  for (let i = 0; i < runs; i++) {
    const input = setup();
    const t0 = performance.now();
    run(input);
    times.push(performance.now() - t0);
    // Langsomme målinger (fx før optimering) stopper, når budgettet er brugt.
    if (performance.now() - started > budget && times.length >= 1) break;
  }
  return { median: median(times), runs: times.length };
}

export function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length === 0) return NaN;
  return sorted.length % 2
    ? (sorted[mid] ?? NaN)
    : ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2;
}

export function formatMs(ms: number): string {
  if (!Number.isFinite(ms)) return '–';
  if (ms >= 1000) return `${(ms / 1000).toFixed(2)} s`;
  if (ms >= 100) return `${ms.toFixed(0)} ms`;
  return `${ms.toFixed(1)} ms`;
}

export function toTable(results: readonly Measurement[]): string {
  const lines = ['| Gruppe | Måling | Median | Kørsler |', '| --- | --- | ---: | ---: |'];
  for (const r of results)
    lines.push(`| ${r.group} | ${r.name} | ${formatMs(r.median)} | ${r.runs} |`);
  return lines.join('\n');
}

/** Skriver resultaterne som JSON, så bench-scriptet kan samle Node- og browserdelen. */
export function writeResults(file: string, results: readonly Measurement[]): void {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(results, null, 2));
}
