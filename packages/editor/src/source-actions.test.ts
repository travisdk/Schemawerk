// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it, vi } from 'vitest';
import { createDocument, parseDocument } from '@schemawerk/core';
import type { PlatformServices } from './platform';
import { documentToSave, rememberSource } from './source-actions';
import type { SourceMemory } from './source-memory';

const doc = createDocument({ id: 'd1', diagramType: 'uml-class', title: 'T' });

function platform(sources: Partial<SourceMemory>): PlatformServices {
  return { sources } as unknown as PlatformServices;
}

const savedText = async (relative: readonly string[] | null | undefined) => {
  const out = documentToSave(platform({ savedAs: () => Promise.resolve(relative) }), {
    ...doc,
    metadata: { ...doc.metadata, codeSource: ['gammel'] },
  });
  const parsed = parseDocument((await out.textFor?.('/x/a.swerk')) ?? '');
  return parsed.ok ? parsed.document.metadata.codeSource : 'fejl';
};

describe('kildestien ved gem', () => {
  it('skrives, fjernes eller bevares efter platformens svar', async () => {
    expect(await savedText(['../src'])).toEqual(['../src']);
    expect(await savedText(null)).toBeUndefined();
    expect(await savedText(undefined)).toEqual(['gammel']);
  });

  it('en absolut sti fra platformen havner ikke i filen', async () => {
    expect(await savedText(['/home/ida/src'])).toBeUndefined();
  });

  it('platforme uden stier gemmer teksten som den er', () => {
    expect(documentToSave(platform({}), doc).textFor).toBeUndefined();
  });
});

describe('husk placeringen', () => {
  it('husker kun, når der er en placering, og fejler ikke, når lageret gør', async () => {
    const remember = vi.fn(() => Promise.reject(new Error('fuldt')));
    await rememberSource(platform({ remember }), 'd1', undefined, null);
    expect(remember).not.toHaveBeenCalled();
    await rememberSource(platform({ remember }), 'd1', ['/src'], null);
    expect(remember).toHaveBeenCalledWith('d1', ['/src'], null);
  });
});
