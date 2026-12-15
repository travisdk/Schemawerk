// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { createCodeExportService } from './gen-service';
import { sampleClasses } from './test-sample';

const csharp = createCodeExportService()
  .generatorsFor('uml-class')
  .find((g) => g.id === 'csharp-classes');

/** Egenskaber med lille begyndelsesbogstav, fx `public string name { get; set; }`. */
const lowerProperty = /public [^\n]*? [a-z]\w* \{ get; set; \}/;

describe('PascalCase for medlemmer i C#-eksporten', () => {
  it('er slået til som standard: egenskaber og metoder får stort begyndelsesbogstav', () => {
    const text =
      csharp
        ?.generate(sampleClasses(), { namespace: '' })
        .files.map((f) => f.text)
        .join('\n') ?? '';
    expect(text).toMatch(/public [^\n]*? [A-Z]\w* \{ get; set; \}/);
    expect(text).not.toMatch(lowerProperty);
  });

  it('kan slås fra, så navnene bevares', () => {
    const text =
      csharp
        ?.generate(sampleClasses(), { namespace: '', pascalMembers: false })
        .files.map((f) => f.text)
        .join('\n') ?? '';
    expect(text).toMatch(lowerProperty);
  });
});
