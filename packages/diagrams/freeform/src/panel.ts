// Copyright (c) 2026 Henrik Juhl. All rights reserved.
// Sidepanelet: figurpaletten og udseendet for det markerede.
import type { PaletteItem, PalettePreview, Point, SidePanelSpec } from '@schemawerk/core';
import { shapeLabel, shapeParts, SHAPE_IDS, type ShapeId } from '@schemawerk/shapes';
import { addIconEffect, addLineEffect, addShapeEffect } from './effects';
import { t } from './messages';
import { appearanceFields } from './panel-appearance';

/** Et lille billede af figuren på paletteknappen. */
function preview(shape: ShapeId): PalettePreview {
  if (shape === 'text') return { kind: 'glyph', text: 'T' };
  const width = 44;
  const height = shape === 'line' ? 6 : 28;
  return { kind: 'shape', width, height, parts: shapeParts(shape, width - 4, height - 4) };
}

const shapeItem = (shape: ShapeId): PaletteItem => ({
  id: shape,
  label: shapeLabel(shape),
  preview: preview(shape),
  add: (ctx, at?: Point) => addShapeEffect(ctx, shape, at),
});

export const freeformPanel: SidePanelSpec = {
  paletteTitle: t('panel.shapes'),
  propertiesTitle: t('panel.appearance'),
  paletteClassName: 'ff-palette',
  emptyCanvasHint: t('panel.emptyHint'),
  nothingSelected: t('panel.nothingSelected'),
  palette: [
    ...SHAPE_IDS.map(shapeItem),
    {
      id: 'icon',
      label: t('palette.icon'),
      preview: { kind: 'glyph', text: '★' },
      add: addIconEffect,
    },
    {
      id: 'free-line',
      label: t('palette.line'),
      preview: { kind: 'glyph', text: '╱' },
      add: addLineEffect,
    },
  ],
  properties: appearanceFields,
};
