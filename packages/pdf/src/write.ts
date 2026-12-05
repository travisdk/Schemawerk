// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import PDFDocument from 'pdfkit';
import { toBytes } from 'pdfkit/output';
import type { AssetLoader } from './assets';
import { drawPage, type Surface } from './draw';
import type { FaceId } from './faces';
import type { FontSet } from './font-set';
import { decodeImages } from './images';
import { parseSvg } from './svg-tree';

export interface PdfMeta {
  readonly title: string;
  readonly date: Date;
}

/** Registrerer et snit i PDF'en første gang det bruges; kun de brugte tegn indlejres. */
function registrar(doc: PDFKit.PDFDocument, fonts: FontSet) {
  const registered = new Set<FaceId>();
  return ({ face }: { face: FaceId }) => {
    if (!registered.has(face)) {
      doc.registerFont(face, fonts.get(face).data as Buffer);
      registered.add(face);
    }
    return face;
  };
}

/** Skriver side-SVG'erne som en vektorbaseret PDF. */
export async function writePdf(
  pages: readonly string[],
  size: { width: number; height: number },
  fonts: FontSet,
  load: AssetLoader,
  meta: PdfMeta,
): Promise<Uint8Array> {
  const trees = pages.map(parseSvg);
  const images = await decodeImages(trees, load);
  const doc = new PDFDocument({
    autoFirstPage: false,
    // Ingen standardskrift: al tekst bruger de indlejrede snit.
    font: null as unknown as string,
    info: { Title: meta.title, Creator: 'Schemawerk', CreationDate: meta.date },
  });
  const output = toBytes(doc);
  const surface: Surface = { doc, fonts, images, register: registrar(doc, fonts) };
  for (const tree of trees) {
    doc.addPage({ size: [size.width, size.height], margin: 0 });
    drawPage(surface, tree, { x: 0, y: 0, ...size });
  }
  doc.end();
  return output;
}
