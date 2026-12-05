// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { tempDirFactory } from '../testing/helpers';
import { readPdf } from '../testing/pdf';
import { allTools, callTool, callToolAsync } from './server';

const tempDir = tempDirFactory();
let dir: string;
let path: string;
let out: string;

const tool = (name: string) => {
  const found = allTools.find((t) => t.name === name);
  if (!found) throw new Error(`no tool ${name}`);
  return found;
};
const exportPdf = (args: Record<string, unknown> = {}) =>
  callToolAsync(tool('export_pdf'), { path, out, ...args });

beforeEach(() => {
  dir = tempDir();
  path = join(dir, 'd.swerk');
  out = join(dir, 'd.pdf');
  callTool(tool('create_document'), { path, type: 'mindmap', title: 'Plan' });
});

describe('export_pdf', () => {
  it('skriver en PDF og fortæller om siderne', async () => {
    const result = await exportPdf({ paper: 'a3', orientation: 'portrait', footer: ['page'] });
    expect(result.isError).toBe(false);
    expect(JSON.parse(result.text)).toMatchObject({ path: out, pages: 1, pageSizeMm: [297, 420] });
    const [page] = await readPdf(out);
    expect(page?.size).toEqual([297, 420]);
    expect(page?.text).toContain('Page 1 of 1');
  });

  it('overskriver kun med overwrite og kun filer der ender på .pdf', async () => {
    writeFileSync(out, 'gammel');
    const refused = await exportPdf();
    expect(refused).toMatchObject({ isError: true });
    expect(refused.text).toContain('already exists');
    expect((await exportPdf({ overwrite: true })).isError).toBe(false);
    const wrong = await callToolAsync(tool('export_pdf'), { path, out: path, overwrite: true });
    expect(wrong.text).toContain('.pdf');
  });

  it('forklarer en ugyldig opsætning uden at skrive noget', async () => {
    const result = await exportPdf({ paper: 'custom' });
    expect(result.isError).toBe(true);
    expect(result.text).toContain('width and height');
    expect(existsSync(out)).toBe(false);
  });
});
