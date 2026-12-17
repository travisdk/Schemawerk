// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { PreparedPrint, PrintJob, PrintLevel, ThemeName } from '@schemawerk/core';
import type { AssetLoader } from './assets';
import type { FontSet } from './font-set';
import { composePageSvg, readDiagramSvg } from './page-svg';
import { pageTexts } from './page-texts';
import { planPages, type PagePlan } from './plan';
import { selectLayout } from './select';
import { writePdf } from './write';

/** Alle tegn der kan komme på siderne, så de rigtige reserveskrifter hentes før målingen. */
function charactersOf(job: PrintJob): string {
  const { nodes, edges, metadata } = job.doc;
  return JSON.stringify([nodes, edges, metadata.title, job.name, job.levels ?? [], '«»…']);
}

/** SVG-eksporten af (det markerede af) diagrammet på ét niveau, målt med de indlejrede skrifter. */
function renderDiagram(job: PrintJob, scope: string | null, fonts: FontSet, theme: ThemeName) {
  const { type, doc, setup } = job;
  if (!type.renderSvg) throw new Error(`Diagram type "${type.id}" has no SVG export`);
  const layout = type.layout(doc, { measureText: fonts.measurer(), scope });
  const shown = setup.selectionOnly ? selectLayout(layout, job.selection) : layout;
  return readDiagramSvg(
    type.renderSvg(doc, shown, { theme, ...(job.icons ? { icons: job.icons } : {}) }),
  );
}

/** Niveauerne der skal udskrives: alle, eller det åbne (ellers det øverste). */
function sheetsOf(job: PrintJob): readonly PrintLevel[] {
  return job.levels ?? [{ scope: job.scope ?? null, title: job.name }];
}

export async function prepare(
  job: PrintJob,
  fonts: FontSet,
  load: AssetLoader,
): Promise<PreparedPrint> {
  const { setup } = job;
  await fonts.ensure(charactersOf(job));
  const theme = setup.keepTheme ? job.currentTheme : 'light';
  const sheets = sheetsOf(job).map((sheet) => {
    const diagram = renderDiagram(job, sheet.scope, fonts, theme);
    const plan: PagePlan = planPages(diagram, setup);
    const paper = theme === 'light' ? '#ffffff' : (diagram.background ?? '#111318');
    const pages = plan.pages.map((slot) =>
      composePageSvg(
        diagram,
        plan,
        slot,
        setup.margins,
        pageTexts(setup, plan, slot, sheet.title, job.date),
        { theme, paper },
      ),
    );
    return { plan, pages };
  });
  const first = sheets[0];
  if (!first) throw new Error('Intet at udskrive');
  const pages = sheets.flatMap((sheet) => sheet.pages);
  return {
    pageWidth: first.plan.widthMm,
    pageHeight: first.plan.heightMm,
    columns: first.plan.columns,
    rows: first.plan.rows,
    pages,
    fonts: fonts.faces(),
    toPdf: () =>
      writePdf(pages, { width: first.plan.width, height: first.plan.height }, fonts, load, {
        title: job.name,
        date: job.date,
      }),
  };
}
