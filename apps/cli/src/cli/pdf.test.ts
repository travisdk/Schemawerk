// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { captureIo, tempDirFactory } from '../testing/helpers';
import { readPdf } from '../testing/pdf';
import { run } from './run';

const tempDir = tempDirFactory();
let dir: string;
let doc: string;
let out: string;

async function cli(args: string[]) {
  const io = captureIo('');
  const code = await run(args, io);
  return { code, out: io.stdout(), err: io.stderr() };
}
const pdf = (...flags: string[]) => cli(['export', doc, '--format', 'pdf', '--out', out, ...flags]);

/** Et mind map med emnerne Rod, Alfa og Beta. */
beforeEach(async () => {
  dir = tempDir();
  doc = join(dir, 'plan.swerk');
  out = join(dir, 'plan.pdf');
  const outline = join(dir, 'plan.md');
  writeFileSync(outline, '# Rod\n- Alfa\n- Beta\n');
  expect((await cli(['import', 'markdown', outline, '--out', doc])).code).toBe(0);
});

describe('export --format pdf', () => {
  it('skriver A4 efter diagrammets form med tekst der kan udtrækkes', async () => {
    const result = await pdf();
    expect(result.code).toBe(0);
    expect(result.out).toContain('1 page(s), 297 x 210 mm');
    const pages = await readPdf(out);
    expect(pages.map((p) => p.size)).toEqual([[297, 210]]);
    for (const word of ['Rod', 'Alfa', 'Beta']) expect(pages[0]?.text).toContain(word);
  });

  it('tager papir, retning, margener, sidehoved og sidefod', async () => {
    const result = await pdf(
      '--paper',
      'a5',
      '--orientation',
      'portrait',
      '--margins',
      '5,6,7,8',
      '--header',
      'name,date',
      '--footer',
      'page',
    );
    expect(result.code).toBe(0);
    const [page] = await readPdf(out);
    expect(page?.size).toEqual([148, 210]);
    expect(page?.text).toContain('plan');
    expect(page?.text).toContain('Page 1 of 1');
  });

  it('deler et stort diagram på nummererede sider ved brugerdefineret størrelse og procent', async () => {
    expect((await pdf('--size', '60x90', '--scale', '400%')).code).toBe(0);
    const pages = await readPdf(out);
    expect(pages.length).toBeGreaterThan(1);
    expect(new Set(pages.flatMap((p) => p.size))).toEqual(new Set([60, 90]));
    expect(pages[0]?.text).toContain(`Page 1 of ${pages.length}`);
  });

  it('kan nøjes med valgte elementer og bruge mørkt tema', async () => {
    const info = JSON.parse((await cli(['info', doc, '--json'])).out);
    const alfa = info.elements.find((e: { text: string }) => e.text === 'Alfa').id;
    expect((await pdf('--select', alfa, '--theme', 'dark')).code).toBe(0);
    const [page] = await readPdf(out);
    expect(page?.text).toContain('Alfa');
    expect(page?.text).not.toContain('Beta');
  });

  it.each([
    [['--paper', 'a9'], 'Unknown paper size'],
    [['--paper', 'custom'], 'needs both width and height'],
    [['--size', '100'], '--size must be'],
    [['--margins', '1,2'], '--margins must be'],
    [['--margins', '500'], 'margin must be a number'],
    [['--margins', '150'], 'margins leave no room'],
    [['--scale', 'huge'], 'Unknown scaling'],
    [['--footer', 'time'], 'Unknown footer field'],
    [['--theme', 'blue'], 'Unknown theme'],
    [['--select', 'nope'], 'Unknown element id'],
  ])('afviser %j med en forklaring', async (flags, message) => {
    const result = await pdf(...flags);
    expect(result.code).toBe(1);
    expect(result.err).toContain(message);
    expect(existsSync(out)).toBe(false);
  });

  it('kræver --out og skriver aldrig oven i dokumentet', async () => {
    const missing = await cli(['export', doc, '--format', 'pdf']);
    expect(missing.err).toContain('needs --out');
    const before = readFileSync(doc, 'utf8');
    const same = await cli(['export', doc, '--format', 'pdf', '--out', doc]);
    expect(same.code).toBe(1);
    expect(readFileSync(doc, 'utf8')).toBe(before);
  });
});
