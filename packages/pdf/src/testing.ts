// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { getDocument, OPS } from 'pdfjs-dist/legacy/build/pdf.mjs';
import {
  DEFAULT_PAGE_SETUP,
  type DiagramDocument,
  type DiagramType,
  type ImageAsset,
  type PageSetup,
  type PrintJob,
} from '@schemawerk/core';
import { ASSETS, type AssetLoader } from './assets';
import { createPdfService } from './index';
import { TEST_IMAGES } from './test-images';

/** Hjælpere til testene: skrifterne fra node_modules og læsning af de genererede PDF'er. */

const require = createRequire(import.meta.url);
export const nodeLoader: AssetLoader = async (id) => readFile(require.resolve(ASSETS[id]));
export const service = createPdfService(nodeLoader);

export function job(
  type: DiagramType<unknown, unknown>,
  doc: DiagramDocument,
  setup: Partial<PageSetup> = {},
  extra: Partial<PrintJob> = {},
): PrintJob {
  return {
    type,
    doc,
    setup: { ...DEFAULT_PAGE_SETUP, ...setup },
    selection: [],
    currentTheme: 'light',
    name: 'Testfil',
    date: new Date('2026-12-05T12:00:00Z'),
    ...extra,
  };
}

export interface TextItem {
  readonly text: string;
  /** Position i punkt fra sidens nederste venstre hjørne. */
  readonly x: number;
  readonly y: number;
  readonly size: number;
}

export interface ReadPage {
  readonly width: number;
  readonly height: number;
  readonly items: readonly TextItem[];
  readonly text: string;
}

export async function readPdf(bytes: Uint8Array): Promise<ReadPage[]> {
  const loading = getDocument({ data: new Uint8Array(bytes), useSystemFonts: false });
  const pdf = await loading.promise;
  const pages: ReadPage[] = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const [, , width = 0, height = 0] = page.view;
    const content = await page.getTextContent();
    const items = content.items.flatMap((item) =>
      'str' in item && item.str.trim()
        ? [{ text: item.str, x: item.transform[4], y: item.transform[5], size: item.transform[0] }]
        : [],
    );
    pages.push({ width, height, items, text: items.map((t) => t.text).join(' ') });
  }
  await loading.destroy();
  return pages;
}

/** Dokumentet med et billede i hvert format på de første noder efter roden. */
export function withImages(doc: DiagramDocument): DiagramDocument {
  const assets: Record<string, ImageAsset> = {};
  const nodes = doc.nodes.map((node, i) => {
    const image = TEST_IMAGES[i - 1];
    if (!image) return node;
    const id = `img-${image.name}`;
    assets[id] = { mime: image.mime, width: 48, height: 32, hash: image.name, data: image.data };
    return { ...node, data: { ...node.data, image: id, imageWidth: 96 } };
  });
  return { ...doc, nodes, assets };
}

/** Antal tegneoperationer af hver art på den første side (stier, billeder …). */
export async function drawnOps(bytes: Uint8Array): Promise<{ images: number; paths: number }> {
  const loading = getDocument({ data: new Uint8Array(bytes), useSystemFonts: false });
  const page = await (await loading.promise).getPage(1);
  const { fnArray } = await page.getOperatorList();
  const count = (...ops: number[]) => fnArray.filter((f) => ops.includes(f)).length;
  const result = {
    images: count(OPS.paintImageXObject, OPS.paintInlineImageXObject),
    paths: count(OPS.constructPath),
  };
  await loading.destroy();
  return result;
}

export function must<T>(value: T | null | undefined): T {
  if (value === null || value === undefined) throw new Error('Mangler en værdi');
  return value;
}
