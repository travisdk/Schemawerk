// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { ShapeId } from '@schemawerk/shapes';

/** PlantUMLs afslutningstegn på `:handling;` og den figur, hver af dem giver. */
export const ENDINGS: Readonly<Record<string, ShapeId>> = {
  ';': 'process',
  '|': 'predefined-process',
  '<': 'io',
  '>': 'io',
  '/': 'data-store',
  ']': 'process',
  '}': 'preparation',
};

/** Figurer der kan skrives med deres eget tegn; resten skrives som almindelige handlinger. */
export const ENDING_OF: Partial<Record<ShapeId, string>> = {
  process: ';',
  terminator: ';',
  'predefined-process': '|',
  io: '>',
  'data-store': '/',
  preparation: '}',
};
