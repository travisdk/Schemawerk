// Copyright (c) 2026 Henrik Juhl. All rights reserved.
/** SHA256SUMS i samme format som sha256sum: skrives og kontrolleres for en mappe med pakker. */
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const SUMS = 'SHA256SUMS';

const packages = (dir) =>
  readdirSync(dir)
    .filter((file) => file !== SUMS)
    .sort();

const line = (dir, file) =>
  `${createHash('sha256')
    .update(readFileSync(join(dir, file)))
    .digest('hex')}  ${file}\n`;

export function writeSums(dir) {
  writeFileSync(
    join(dir, SUMS),
    packages(dir)
      .map((file) => line(dir, file))
      .join(''),
  );
}

/** Fejler, hvis en fil ikke passer, mangler eller ikke står i SHA256SUMS. */
export function checkSums(dir) {
  const expected = readFileSync(join(dir, SUMS), 'utf8');
  const actual = packages(dir)
    .map((file) => line(dir, file))
    .join('');
  if (!actual || actual !== expected)
    throw new Error(
      `SHA256SUMS passer ikke til filerne.\nForventet:\n${expected}Fandt:\n${actual}`,
    );
}
