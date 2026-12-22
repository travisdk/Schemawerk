// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { applyEffect, errorsOf, handleKey } from '@schemawerk/core';
import { createDfdType } from './type';
import { build, contextOf, nested, found } from './test-utils';

const type = createDfdType({});
const key = (name: string, mod = false) => ({ key: name, mod, shift: false, alt: false });
const choices = (id: string, scope: string | null = null) =>
  found(type.dropChoices)(contextOf(nested(), null, scope), id).map((a) => a.id);

describe('dataflowdiagramtypen', () => {
  it('starter med kontekstdiagrammets ene proces', () => {
    const doc = type.createEmptyDocument();
    expect(doc.nodes).toHaveLength(1);
    expect(errorsOf(type.validate(doc))).toEqual([]);
  });

  it('går ned og op i niveauerne med tastaturet', () => {
    const doc = nested();
    expect(handleKey(type, contextOf(doc, 'sys'), key('ArrowDown', true))).toEqual({
      scope: 'sys',
      select: null,
    });
    expect(handleKey(type, contextOf(doc, null, 'sys'), key('ArrowUp', true))).toEqual({
      scope: null,
      select: 'sys',
    });
  });

  it('går kun mellem det åbne niveaus elementer med Tab', () => {
    const effect = handleKey(type, contextOf(nested(), 'lager', 'sys'), key('Tab'));
    expect(effect).toEqual({ select: 'a' });
  });

  it('opretter en ny proces i det åbne underdiagram', () => {
    const effect = handleKey(type, contextOf(nested(), null, 'sys'), key('Insert'));
    const { doc, selection } = applyEffect(contextOf(nested(), null, 'sys'), effect);
    expect(doc.nodes.find((n) => n.id === selection)?.data).toMatchObject({
      parent: 'sys',
      number: 3,
    });
  });

  it('tilbyder kun det reglerne tillader, når en strøm slippes på tom plads', () => {
    expect(choices('a', 'sys')).toEqual(['add-process', 'add-store', 'add-external']);
    expect(choices('lager', 'sys')).toEqual(['add-process']);
    expect(choices('kunde')).toEqual(['add-process']);
    expect(choices('port:ud', 'sys')).toEqual(['add-process']);
  });

  it('indsætter et kopieret underdiagram med nyt nummer', () => {
    const doc = nested();
    const fragment = found(found(type.copy)(doc, ['sys']));
    // Kopien tager underprocesserne med, forælderens strømme og den ydre ende (kunde) af strømmen til kanten.
    expect(fragment.nodes).toHaveLength(5);
    expect(fragment.edges.map((e) => e.id)).toEqual(['ind', 'ud', 'gem', 'læs', 'ind-a']);
    const effect = found(type.paste)(contextOf(doc), fragment, { x: 24, y: 24 });
    const after = applyEffect(contextOf(doc), effect).doc;
    const copy = after.nodes.find((n) => n.id === effect?.select);
    expect(copy?.data.number).toBe(2);
    expect(effect?.selectAlso).toHaveLength(1);
    expect(after.nodes.filter((n) => n.data.parent === copy?.id)).toHaveLength(3);
    // Strømmen til kanten peger på kopiens forælderstrøm, ikke på originalen.
    const copied = after.edges.find((e) => e.data.level === copy?.id);
    const parent = after.edges.find((e) => e.id === copied?.data.boundary);
    expect(parent?.target).toBe(copy?.id);
    expect(copied?.data.boundary).not.toBe('ind');
  });

  it('lister niveauerne i læserækkefølge: det øverste, så hver nedbrudt proces', () => {
    const doc = nested();
    expect(type.levels?.scopes(doc)).toEqual([null, 'sys']);
    const deeper = build(
      [
        ['sys', 'p'],
        ['a', 'p', 'sys'],
        ['x', 'p', 'a'],
        ['b', 'p', 'sys'],
      ],
      [],
    );
    expect(type.levels?.scopes(deeper)).toEqual([null, 'sys', 'a']);
  });
});
