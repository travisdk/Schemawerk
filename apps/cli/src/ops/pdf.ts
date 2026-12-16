// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { basename, resolve } from 'node:path';
import {
  lucideNamesIn,
  normalizePageSetup,
  ORIENTATIONS,
  PAGE_FIELDS,
  PAGE_LIMITS,
  PageSetupError,
  PAPER_IDS,
  SCALINGS,
  type Margins,
  type PageField,
  type PageSetup,
  type PdfService,
} from '@schemawerk/core';
import { typeById, UserError } from '../types';
import { levelScope, levelsOf } from './convert';
import { readDocumentFile, writeFileAtomic } from './files';
import { lucideMarkupFor } from './lucide-markup';

/** Indstillingerne som kommandolinjen og MCP giver dem; de samme som i appens dialog. */
export interface PdfOptions {
  readonly paper?: string | undefined;
  /** Mål i mm ved brugerdefineret papir. */
  readonly width?: number | undefined;
  readonly height?: number | undefined;
  readonly orientation?: string | undefined;
  readonly margins?: Margins | undefined;
  readonly scaling?: string | undefined;
  readonly percent?: number | undefined;
  readonly header?: readonly string[] | undefined;
  readonly footer?: readonly string[] | undefined;
  readonly theme?: string | undefined;
  /** Id'er; kun disse elementer kommer med. */
  readonly select?: readonly string[] | undefined;
  /** Niveau (fx `1.2` eller `top`); udeladt: det øverste niveau. */
  readonly level?: string | undefined;
  /** Alle niveauer, hver med sine sider. */
  readonly allLevels?: boolean | undefined;
}

function choice<T extends string>(name: string, value: string | undefined, valid: readonly T[]) {
  if (value === undefined) return undefined;
  if (!valid.includes(value as T))
    throw new UserError(`Unknown ${name} "${value}". Valid values: ${valid.join(', ')}.`);
  return value as T;
}

function inRange(name: string, value: number | undefined, limit: { min: number; max: number }) {
  if (value === undefined) return undefined;
  if (!Number.isFinite(value) || value < limit.min || value > limit.max)
    throw new UserError(`${name} must be a number from ${limit.min} to ${limit.max}.`);
  return value;
}

const fieldList = (name: string, values: readonly string[] | undefined): PageField[] =>
  (values ?? []).map((v) => choice(name, v, PAGE_FIELDS) as PageField);

/** Gyldig sideopsætning; ukendte værdier afvises i stedet for at blive rettet i det stille. */
export function pdfSetup(options: PdfOptions): PageSetup {
  const custom = options.width !== undefined || options.height !== undefined;
  const paper = choice('paper size', options.paper, PAPER_IDS) ?? (custom ? 'custom' : 'a4');
  if (paper === 'custom' && (options.width === undefined || options.height === undefined))
    throw new UserError('A custom paper size needs both width and height in millimetres.');
  if (paper !== 'custom' && custom)
    throw new UserError('Width and height are only used with the custom paper size.');
  for (const [side, value] of Object.entries(options.margins ?? {}))
    inRange(`The ${side} margin`, value as number, PAGE_LIMITS.margin);
  return normalizePageSetup({
    paper,
    customWidth: inRange('The width', options.width, PAGE_LIMITS.paper),
    customHeight: inRange('The height', options.height, PAGE_LIMITS.paper),
    orientation: choice('orientation', options.orientation, ORIENTATIONS),
    margins: options.margins,
    scaling: choice('scaling', options.scaling, SCALINGS),
    percent: inRange('The percentage', options.percent, PAGE_LIMITS.percent),
    header: fieldList('header field', options.header),
    footer: fieldList('footer field', options.footer),
    keepTheme: choice('theme', options.theme, ['light', 'dark']) === 'dark',
    selectionOnly: (options.select?.length ?? 0) > 0,
  });
}

let service: Promise<PdfService> | null = null;

/** PDF-biblioteket og skrifterne indlæses først, når der faktisk laves en PDF. */
function pdfService(): Promise<PdfService> {
  service ??= Promise.all([import('@schemawerk/pdf'), import('../pdf-assets')]).then(
    ([pdf, assets]) => pdf.createPdfService(assets.loadPdfAsset),
  );
  return service;
}

export interface WrittenPdf {
  readonly path: string;
  readonly pages: number;
  readonly columns: number;
  readonly rows: number;
  readonly pageSizeMm: readonly [number, number];
}

/** Skriver dokumentet i `input` som PDF til `output` (atomisk). */
export async function writePdfDocument(
  input: string,
  output: string,
  options: PdfOptions,
): Promise<WrittenPdf> {
  if (resolve(input) === resolve(output))
    throw new UserError('The PDF cannot be written over the document itself.');
  const doc = readDocumentFile(input);
  const type = typeById(doc.diagramType);
  const setup = pdfSetup(options);
  const known = new Set([...doc.nodes, ...doc.edges].map((e) => e.id));
  const unknown = (options.select ?? []).filter((id) => !known.has(id));
  if (unknown.length > 0) throw new UserError(`Unknown element id(s): ${unknown.join(', ')}.`);
  try {
    const prepared = await (
      await pdfService()
    ).prepare({
      type,
      doc,
      setup,
      selection: options.select ?? [],
      currentTheme: setup.keepTheme ? 'dark' : 'light',
      name: basename(input).replace(/\.[^.]+$/, ''),
      date: new Date(),
      icons: lucideMarkupFor(lucideNamesIn(doc.nodes)),
      ...(options.allLevels ? { levels: levelsOf(doc) } : {}),
      ...(options.level !== undefined ? { scope: levelScope(doc, options.level) } : {}),
    });
    writeFileAtomic(output, await prepared.toPdf());
    return {
      path: output,
      pages: prepared.pages.length,
      columns: prepared.columns,
      rows: prepared.rows,
      pageSizeMm: [prepared.pageWidth, prepared.pageHeight],
    };
  } catch (error) {
    if (error instanceof PageSetupError) throw new UserError(`${error.message}.`);
    throw error;
  }
}
