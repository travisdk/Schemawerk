// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { CLASS_TYPE_EXAMPLES, unknownClassTypes } from '../class-types';
import { t } from '../messages';

/** Hjælpeteksten under attributlisten: eksempler på typer. */
export const classTypeHint = (): string =>
  t('form.typeExamples', { types: CLASS_TYPE_EXAMPLES.join(', ') });

/** Advarslen for ukendte typer, mens man skriver; null når alt kendes. */
export function classTypeNotice(lines: readonly string[], known: readonly string[]): string | null {
  const unknown = unknownClassTypes(lines, new Set(known));
  return unknown.length > 0
    ? unknown.map((type) => t('form.unknownType', { type })).join(' ')
    : null;
}
