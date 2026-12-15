// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { da } from './locales/da';
import { en } from './locales/en';

/** Overskrifterne over kodeadvarslerne tæller ikke ting i ental eller flertal; de er neutrale. */
describe('overskrifter over kodeadvarsler', () => {
  it.each(['code.exportWarnings', 'code.warningsIntro'] as const)(
    '%s bruger ikke «thing(s)» eller «ting» med tal',
    (key) => {
      for (const text of [da[key], en[key]]) {
        expect(text).not.toMatch(/thing\(s\)/);
        expect(text).not.toMatch(/\{count\} ting/);
      }
    },
  );
});
