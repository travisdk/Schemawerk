// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it, vi } from 'vitest';
import type { TextImport } from '@schemawerk/core';
import { importMenuItems } from './toolbar-items';

const md: TextImport = {
  id: 'markdown',
  label: 'Markdown',
  extensions: ['md'],
  import: () => {
    throw new Error('not used');
  },
};

function options(codeImport: boolean) {
  return {
    importers: [md],
    codeImport,
    onImport: vi.fn(),
    onFile: vi.fn(),
    onCode: vi.fn(),
  };
}

describe('importMenuItems', () => {
  it('lægger «Importér fil…» først og kalder onFile', () => {
    const opts = options(false);
    const [first] = importMenuItems(opts);
    expect(first?.id).toBe('file');
    first?.onSelect();
    expect(opts.onFile).toHaveBeenCalledTimes(1);
    expect(opts.onImport).not.toHaveBeenCalled();
  });

  it('har én post pr. importør, der kalder onImport med id', () => {
    const opts = options(false);
    const items = importMenuItems(opts);
    const formatItem = items.find((i) => i.id === 'markdown');
    expect(formatItem?.hint).toBe('.md');
    formatItem?.onSelect();
    expect(opts.onImport).toHaveBeenCalledWith('markdown');
  });

  it('viser kodeimport kun når den er tilgængelig', () => {
    expect(importMenuItems(options(false)).some((i) => i.id === 'code')).toBe(false);
    const withCode = importMenuItems(options(true));
    expect(withCode.at(-1)?.id).toBe('code');
  });
});
