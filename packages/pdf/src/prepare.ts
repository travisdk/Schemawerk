// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { PreparedPrint, PrintJob, ThemeName } from '@schemawerk/core';
import type { AssetLoader } from './assets';
import type { FontSet } from './font-set';
import { composePageSvg, readDiagramSvg } from './page-svg';
import { pageTexts } from './page-texts';
import { planPages } from './plan';
import { selectLayout } from './select';
import { writePdf } from './write';

/** Alle tegn der kan komme på siderne, så de rigtige reserveskrifter hentes før målingen. */
function charactersOf(job: PrintJob): string {
  const { nodes, edges, metadata } = job.doc;
  return JSON.stringify([nodes, edges, metadata.title, job.name, '«»…']);
}

/** SVG-eksporten af (det markerede af) diagrammet, målt med de indlejrede skrifter. */
function renderDiagram(job: PrintJob, fonts: FontSet, theme: ThemeName) {
  const { type, doc, setup } = job;
  if (!type.renderSvg) throw new Error(`Diagram type "${type.id}" has no SVG export`);
  const layout = type.layout(doc, { measureText: fonts.measurer() });
  const shown = setup.selectionOnly ? selectLayout(layout, job.selection) : layout;
  return readDiagramSvg(
    type.renderSvg(doc, shown, { theme, ...(job.icons ? { icons: job.icons } : {}) }),
  );
}

export async function prepare(
  job: PrintJob,
  fonts: FontSet,
  load: AssetLoader,
): Promise<PreparedPrint> {
  const { setup } = job;
  await fonts.ensure(charactersOf(job));
  const theme = setup.keepTheme ? job.currentTheme : 'light';
  const diagram = renderDiagram(job, fonts, theme);
  const plan = planPages(diagram, setup);
  const paper = theme === 'light' ? '#ffffff' : (diagram.background ?? '#111318');
  const pages = plan.pages.map((slot) =>
    composePageSvg(
      diagram,
      plan,
      slot,
      setup.margins,
      pageTexts(setup, plan, slot, job.name, job.date),
      { theme, paper },
    ),
  );
  return {
    pageWidth: plan.widthMm,
    pageHeight: plan.heightMm,
    columns: plan.columns,
    rows: plan.rows,
    pages,
    fonts: fonts.faces(),
    toPdf: () =>
      writePdf(pages, { width: plan.width, height: plan.height }, fonts, load, {
        title: job.name,
        date: job.date,
      }),
  };
}
