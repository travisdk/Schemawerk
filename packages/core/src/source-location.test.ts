// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { createDocument } from './model';
import { parseDocument, serializeDocument } from './serialization';
import {
  isRelativeSource,
  relativeSources,
  resolveSources,
  sourceCandidates,
} from './source-location';
import { setCodeSourceCommand } from './source-location-command';

const probe = (...repositories: string[]) => ({
  home: '/home/ida',
  isRepository: (dir: string) => Promise.resolve(repositories.includes(dir)),
});

describe('relative kildestier', () => {
  it('bruges når kilden og filen ligger i samme træ', async () => {
    const cases: [string, string, string, string[]?][] = [
      ['/home/ida/shop/model.swerk', '/home/ida/shop/src', 'src'],
      ['/home/ida/shop/docs/model.swerk', '/home/ida/shop', '..'],
      ['/home/ida/shop/model.swerk', '/home/ida/shop', '.'],
      ['/home/ida/shop/docs/model.swerk', '/home/ida/shop/src', '../src', ['/home/ida/shop']],
      ['C:\\work\\shop\\model.swerk', 'C:\\work\\shop\\src', 'src'],
    ];
    for (const [file, source, expected, repos = []] of cases)
      expect(await relativeSources(file, [source], probe(...repos))).toEqual([expected]);
  });

  it('gemmes ikke uden for træet, heller ikke via hjemmemappen', async () => {
    const outside: [string, string, string[]?][] = [
      ['/home/ida/shop/model.swerk', '/home/ida/kunde/hemmelig'],
      // Et repository i hjemmemappen (dotfiles) gør ikke alt til ét træ.
      ['/home/ida/shop/model.swerk', '/home/ida/kunde', ['/home/ida']],
      ['/home/ida/model.swerk', '/home/ida/kunde'],
      ['/srv/model.swerk', '/home/ida/kunde'],
    ];
    for (const [file, source, repos = []] of outside)
      expect(await relativeSources(file, [source], probe(...repos))).toBeUndefined();
  });

  it('læses efter samme regel og afviser stier ud af træet', async () => {
    const file = '/home/ida/shop/docs/model.swerk';
    expect(await resolveSources(file, ['../src'], probe('/home/ida/shop'))).toEqual([
      '/home/ida/shop/src',
    ]);
    expect(await resolveSources(file, ['../../kunde'], probe('/home/ida/shop'))).toBeUndefined();
    expect(await resolveSources(file, ['../../..'], probe())).toBeUndefined();
  });

  it('to drev på Windows har intet fælles træ (og søgningen stopper)', async () => {
    const windows = { home: 'C:/Users/ida', isRepository: () => Promise.resolve(true) };
    expect(await relativeSources('C:\\tmp\\a.swerk', ['D:\\kode'], windows)).toBeUndefined();
  });

  it('afviser absolutte stier', () => {
    for (const path of ['/home/ida/src', 'C:\\src', '~/src', 'file:///src', '\\\\server\\x', ''])
      expect(isRelativeSource(path)).toBe(false);
  });
});

describe('rækkefølgen af placeringer', () => {
  const local = { paths: ['/a/src'], file: '/a/model.swerk' };

  it('den huskede gælder for sin egen fil', () => {
    expect(sourceCandidates(local, '/a/model.swerk', ['/a/src2'])).toEqual([
      ['/a/src'],
      ['/a/src2'],
    ]);
  });

  it('en flyttet eller kopieret fil prøver sin egen relative sti først', () => {
    expect(sourceCandidates(local, '/b/model.swerk', ['/b/src'])).toEqual([['/b/src'], ['/a/src']]);
  });

  it('intet husket og intet i filen giver ingen', () => {
    expect(sourceCandidates(undefined, null, undefined)).toEqual([]);
  });
});

describe('kildestien i .swerk-filen', () => {
  const doc = createDocument({ id: 'd', diagramType: 'uml-class', title: 'T' });
  const withSource = (codeSource: string[]) => ({
    ...doc,
    metadata: { ...doc.metadata, codeSource },
  });

  it('gemmer en relativ sti og læser den igen', () => {
    const parsed = parseDocument(serializeDocument(withSource(['../src'])));
    expect(parsed.ok && parsed.document.metadata.codeSource).toEqual(['../src']);
  });

  it('skriver og læser aldrig en absolut sti', () => {
    const text = serializeDocument(withSource(['/home/ida/hemmelig/src']));
    expect(text).not.toContain('hemmelig');
    const edited = serializeDocument(withSource(['x'])).replace('"x"', '"/etc"');
    const parsed = parseDocument(edited);
    expect(parsed.ok && parsed.document.metadata.codeSource).toBeUndefined();
  });

  it('kan sættes, glemmes og fortrydes', () => {
    const set = setCodeSourceCommand(['src'], 'sæt').apply(doc);
    expect(set.doc.metadata.codeSource).toEqual(['src']);
    expect(set.inverse.apply(set.doc).doc.metadata).toEqual(doc.metadata);
  });
});
