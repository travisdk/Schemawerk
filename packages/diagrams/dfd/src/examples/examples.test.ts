// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { errorsOf, exampleDocument } from '@schemawerk/core';
import { createDfdType } from '../type';
import { dfdExamples } from './index';

const type = createDfdType({});

describe('eksempler', () => {
  it.each(
    dfdExamples.flatMap(
      (e) =>
        [
          [e.id, 'da', e],
          [e.id, 'en', e],
        ] as const,
    ),
  )('%s (%s) er gyldigt og uden advarsler', (_id, language, example) => {
    const doc = exampleDocument(example, language);
    expect(type.validate(doc)).toEqual([]);
    expect(errorsOf(type.validate(doc))).toEqual([]);
  });
});
