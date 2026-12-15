// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { createDocument } from '@schemawerk/core';
import { describe, expect, it } from 'vitest';
import { CLASS_NODE, NOTE_NODE } from './constants';
import { classTypeNames, unknownClassTypes } from './class-types';

const none = new Set<string>();

describe('ukendte typer i klasseformularen', () => {
  it('kender primitive typer, samlinger og typer fra diagrammet', () => {
    expect(unknownClassTypes(['- name: string', 'id: Guid'], none)).toEqual([]);
    expect(unknownClassTypes(['items: List<Order>'], new Set(['Order']))).toEqual([]);
    expect(unknownClassTypes(['x: Order'], new Set(['Order']))).toEqual([]);
  });

  it('advarer om ukendte typer, også når de har ? eller []', () => {
    expect(unknownClassTypes(['x: Order'], none)).toEqual(['Order']);
    expect(unknownClassTypes(['a: Foo[]?'], none)).toEqual(['Foo']);
    expect(unknownClassTypes(['n: Strin'], none)).toEqual(['Strin']);
  });

  it('advarer om et kolon til sidst (string:) med hele udtrykket', () => {
    expect(unknownClassTypes(['flag: string:'], none)).toEqual(['string:']);
  });
});

describe('typer i diagrammet', () => {
  it('klasser, interfaces og enums tæller som kendte typer, uden typeparametre', () => {
    const doc = createDocument({
      id: 'd',
      diagramType: 'uml-class',
      title: 'Shop',
      now: '2026-01-01T00:00:00Z',
      nodes: [
        { id: 'a', type: CLASS_NODE, text: 'Order', data: {} },
        { id: 'b', type: CLASS_NODE, text: 'Repo<T>', data: {} },
        { id: 'c', type: NOTE_NODE, text: 'Ikke en type', data: {} },
      ],
    });
    expect(classTypeNames(doc)).toEqual(['Order', 'Repo']);
  });
});
