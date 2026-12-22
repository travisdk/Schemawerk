// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { setStyle, type Command, type DiagramDocument } from '@schemawerk/core';
import { DOCUMENT_STYLE } from '@schemawerk/diagram-common';
import { t } from './messages';

/** Om forklaringen vises står i dokumentets standarder, ved siden af linjeføringen. */
export const isLegendOn = (doc: DiagramDocument): boolean =>
  doc.styles[DOCUMENT_STYLE]?.legend === true;

export function setLegend(doc: DiagramDocument, on: boolean): Command | null {
  if (isLegendOn(doc) === on) return null;
  const current = doc.styles[DOCUMENT_STYLE] ?? {};
  const { legend: _old, ...rest } = current;
  return setStyle(DOCUMENT_STYLE, on ? { ...rest, legend: true } : rest, t('command.legend'));
}
