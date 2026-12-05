// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { getLocale, type PageField, type PageSetup } from '@schemawerk/core';
import { t } from './messages';
import type { PageTexts } from './page-svg';
import type { PagePlan, PageSlot } from './plan';

const MAX_NAME = 80;

export const formatDate = (date: Date): string =>
  new Intl.DateTimeFormat(getLocale(), { dateStyle: 'medium' }).format(date);

/** Teksterne i sidehoved og sidefod for én side, i rækkefølgen [navn, sidetal, dato]. */
export function pageTexts(
  setup: PageSetup,
  plan: PagePlan,
  slot: PageSlot,
  name: string,
  date: Date,
): PageTexts {
  const total = plan.pages.length;
  const page = plan.pages.indexOf(slot) + 1;
  const shortName = name.length > MAX_NAME ? `${name.slice(0, MAX_NAME - 1)}…` : name;
  const tile = t('page.tile', { page, total, row: slot.row + 1, column: slot.column + 1 });
  const number = total > 1 ? tile : t('page.number', { page, total });
  const row = (fields: readonly PageField[], forceNumber: boolean) => [
    fields.includes('name') ? shortName : null,
    fields.includes('page') || forceNumber ? number : null,
    fields.includes('date') ? formatDate(date) : null,
  ];
  // Fordelt på flere sider får hver side sit nummer, også uden valgte felter.
  const numberInFooter = total > 1 && !setup.header.includes('page');
  return { header: row(setup.header, false), footer: row(setup.footer, numberInFooter) };
}
