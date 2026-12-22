// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { setLocale } from '@schemawerk/core';
import { afterAll, describe, expect, it } from 'vitest';
import { createCodeExportService } from './gen-service';

const labels = () =>
  ['uml-class', 'er']
    .flatMap((type) => createCodeExportService().generatorsFor(type))
    .flatMap((generator) => [
      generator.label,
      ...generator.options.flatMap((option) => [
        option.label,
        ...(option.kind === 'choice' ? option.choices.map((choice) => choice.label) : []),
      ]),
    ]);

describe('kodeeksportens tekster', () => {
  afterAll(() => setLocale('en'));

  it('følger det valgte sprog, også efter at tjenesten er lavet', () => {
    setLocale('en');
    expect(labels()).toContain('C# with EF Core');
    expect(labels().join(' ')).not.toMatch(/[æøåÆØÅ]/);
    setLocale('da');
    expect(labels()).toContain('C# med EF Core');
    expect(labels()).toContain('Én fil pr. type');
  });
});
