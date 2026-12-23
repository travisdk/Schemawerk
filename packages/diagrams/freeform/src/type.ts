// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { DiagramType } from '@schemawerk/core';
import { freeformDragAssist, freeformKeyboard } from '@schemawerk/diagram-common';
import { freeformActions } from './actions';
import { copyFreeform, pasteFreeform } from './clipboard';
import { FREEFORM_TYPE_ID } from './constants';
import { addIconEffect, addShapeEffect, moveEffect, pickIconEffect, removeEffect } from './effects';
import { createEmptyDocument } from './empty';
import { layoutFreeform } from './layout';
import { lineHandles } from './lines';
import { t } from './messages';
import { freeformOverview } from './overview';
import { freeformPanel } from './panel';
import { renderFreeformSvg } from './svg';
import {
  bulkMethods,
  colorMethods,
  connectionMethods,
  lineMethods,
  sizeMethods,
  textMethods,
} from './type-parts';
import { freeformKeys } from './keys';
import { validateFreeform } from './validate';

export function createFreeformType<TNodeComponent, TEdgeComponent = unknown>(
  nodeComponents: Readonly<Record<string, TNodeComponent>>,
  edgeComponents?: Readonly<Record<string, TEdgeComponent>>,
): DiagramType<TNodeComponent, TEdgeComponent> {
  return {
    id: FREEFORM_TYPE_ID,
    displayName: t('type.name'),
    description: t('type.description'),
    icon: 'shapes',
    createEmptyDocument,
    layout: (doc, options) => layoutFreeform(doc, options),
    validate: validateFreeform,
    nodeComponents,
    ...(edgeComponents ? { edgeComponents } : {}),
    keyboard: [...freeformKeyboard({ remove: removeEffect, move: moveEffect }), ...freeformKeys],
    actions: freeformActions,
    sidePanel: freeformPanel,
    hints: [t('hint.palette'), t('hint.connect'), t('hint.edit')],
    defaultSelection: () => null,
    moveNode: moveEffect,
    dragAssist: freeformDragAssist,
    copy: copyFreeform,
    paste: pasteFreeform,
    lineHandles,
    ...bulkMethods,
    ...sizeMethods,
    ...connectionMethods,
    ...textMethods,
    ...lineMethods,
    ...colorMethods,
    createAt: (ctx, point) => addShapeEffect(ctx, 'rectangle', point),
    renderSvg: renderFreeformSvg,
    overview: freeformOverview,
  };
}

export { addIconEffect, pickIconEffect };
