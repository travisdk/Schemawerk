// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { PageSetupError, PAPER_SIZES, type PageSetup, type Rect } from '@schemawerk/core';

export const PT_PER_MM = 72 / 25.4;
/** 100 procent: en CSS-pixel i diagrammet er 1/96 tomme. */
export const PT_PER_PX = 0.75;
/** Højden af sidehoved og sidefod i punkt. */
export const BAND = 18;
/** Hvor meget nabosider gentager af hinanden, så de kan lægges oven på hinanden. */
export const OVERLAP = 10 * PT_PER_MM;
export const MAX_PAGES = 200;
/**
 * Så meget af diagrammets højre og nederste kant må ligge uden for sidste side. Alle SVG-eksporter
 * har mindst 32 px tom luft dér, så uden dette kunne der komme en hel række helt tomme sider.
 */
export const BLANK_EDGE = 24;

export interface PageSlot {
  readonly row: number;
  readonly column: number;
  /** Udsnittet af diagrammet i dets egne pixels (fra øverste venstre hjørne). */
  readonly source: Rect;
  /** Hvor udsnittet placeres på siden, i punkt. */
  readonly target: Rect;
}

export interface PagePlan {
  /** Sidens størrelse i millimeter og punkt. */
  readonly widthMm: number;
  readonly heightMm: number;
  readonly width: number;
  readonly height: number;
  /** Punkt pr. diagrampixel. */
  readonly scale: number;
  readonly columns: number;
  readonly rows: number;
  /** Området til diagrammet, i punkt. */
  readonly content: Rect;
  readonly pages: readonly PageSlot[];
}

export interface Size {
  readonly width: number;
  readonly height: number;
}

/** Papirets mål i millimeter efter retningen; automatisk følger diagrammets form. */
export function paperSize(setup: PageSetup, diagram: Size): Size {
  const paper =
    setup.paper === 'custom'
      ? { width: setup.customWidth, height: setup.customHeight }
      : PAPER_SIZES[setup.paper];
  const landscape =
    setup.orientation === 'auto'
      ? diagram.width > diagram.height
      : setup.orientation === 'landscape';
  const short = Math.min(paper.width, paper.height);
  const long = Math.max(paper.width, paper.height);
  return landscape ? { width: long, height: short } : { width: short, height: long };
}

function contentRect(paper: Size, setup: PageSetup, footer: boolean): Rect {
  const { margins } = setup;
  const top = margins.top * PT_PER_MM + (setup.header.length > 0 ? BAND : 0);
  const bottom = margins.bottom * PT_PER_MM + (footer ? BAND : 0);
  const left = margins.left * PT_PER_MM;
  const width = paper.width * PT_PER_MM - left - margins.right * PT_PER_MM;
  const height = paper.height * PT_PER_MM - top - bottom;
  if (width < 3 * OVERLAP || height < 3 * OVERLAP)
    throw new PageSetupError('margins', 'The margins leave no room for the diagram');
  return { x: left, y: top, width, height };
}

function scaleFor(setup: PageSetup, diagram: Size, content: Rect): number {
  if (setup.scaling === 'fit')
    return Math.min(content.width / diagram.width, content.height / diagram.height);
  if (setup.scaling === 'width') return content.width / diagram.width;
  return PT_PER_PX * (setup.scaling === 'percent' ? setup.percent / 100 : 1);
}

/** Antal sider i én retning: den første viser `page`, hver næste `page - OVERLAP` mere. */
function tiles(total: number, page: number): number {
  return total <= page + 0.01 ? 1 : 1 + Math.ceil((total - page - 0.01) / (page - OVERLAP));
}

function slots(diagram: Size, content: Rect, scale: number, columns: number, rows: number) {
  const pages: PageSlot[] = [];
  for (let row = 0; row < rows; row++)
    for (let column = 0; column < columns; column++) {
      const x = (column * (content.width - OVERLAP)) / scale;
      const y = (row * (content.height - OVERLAP)) / scale;
      const source = {
        x,
        y,
        width: Math.min(content.width / scale, diagram.width - x),
        height: Math.min(content.height / scale, diagram.height - y),
      };
      const width = source.width * scale;
      const height = source.height * scale;
      pages.push({
        row,
        column,
        source,
        target: {
          // Et diagram der kan være på én side i en retning, centreres i den.
          x: content.x + (columns === 1 ? (content.width - width) / 2 : 0),
          y: content.y + (rows === 1 ? (content.height - height) / 2 : 0),
          width,
          height,
        },
      });
    }
  return pages;
}

/** Fordeler et diagram af den givne størrelse (i pixels) på sider efter opsætningen. */
export function planPages(diagram: Size, setup: PageSetup): PagePlan {
  const paper = paperSize(setup, diagram);
  const measure = (footer: boolean) => {
    const content = contentRect(paper, setup, footer);
    const scale = scaleFor(setup, diagram, content);
    const columns = tiles((diagram.width - BLANK_EDGE) * scale, content.width);
    const rows = tiles((diagram.height - BLANK_EDGE) * scale, content.height);
    return { content, scale, columns, rows };
  };
  let result = measure(setup.footer.length > 0);
  // Flere sider får altid en sidefod med nummer og placering, så de kan samles efter udskrift.
  if (setup.footer.length === 0 && result.columns * result.rows > 1) result = measure(true);
  const { content, scale, columns, rows } = result;
  if (columns * rows > MAX_PAGES)
    throw new PageSetupError('tooManyPages', `The setup gives ${columns * rows} pages`);
  return {
    widthMm: paper.width,
    heightMm: paper.height,
    width: paper.width * PT_PER_MM,
    height: paper.height * PT_PER_MM,
    scale,
    columns,
    rows,
    content,
    pages: slots(diagram, content, scale, columns, rows),
  };
}
