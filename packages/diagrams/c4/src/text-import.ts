// Copyright (c) 2026 Henrik Juhl. All rights reserved.
// Import fra C4-PlantUML og Mermaid C4: makroerne læses og bygges op som dokument, med advarsler.
import type { ImportResult } from '@schemawerk/core';
import { documentOf } from './text-build';
import { readMacros, type MacroRead } from './macro-read';
import { t } from './messages';

const NOTICE: Readonly<Record<MacroRead['warnings'][number]['kind'], (lines: string[]) => string>> =
  {
    skipped: (lines) => t('import.skipped', { lines: lines.join(' | ') }),
    shape: (lines) => t('import.shapes', { items: lines.join(', ') }),
    unclosed: (lines) => t('import.unclosed', { count: lines[0] ?? '' }),
  };

/** Læser teksten; kaster hvis den slet ikke indeholder C4-makroer. */
export function importMacros(text: string): ImportResult {
  const read = readMacros(text.split(/\r?\n/));
  const { items, relations } = read.diagram;
  if (items.length === 0 && relations.length === 0) throw new Error(t('import.notC4'));
  const built = documentOf(read.diagram, t('type.untitled'));
  return {
    document: built.doc,
    warnings: [...read.warnings.map((w) => NOTICE[w.kind](w.lines)), ...built.warnings],
  };
}

/** Et C4-makro i starten af en linje. Uden det er en PlantUML-tekst et andet diagram (fx et klassediagram). */
const C4_MACRO =
  /^\s*(Person|System|Container|Component|Boundary|Enterprise_Boundary|System_Boundary|Container_Boundary|Rel|BiRel)(_\w+)?\s*\(/m;

export const isPlantUml = (text: string) =>
  /^\s*!include\s+<C4\//m.test(text) || (/^\s*@startuml/m.test(text) && C4_MACRO.test(text));
export const isMermaidC4 = (text: string) => /^\s*C4(Context|Container|Component)\s*$/m.test(text);
