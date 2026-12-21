// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { createDocument, createId, type DiagramType } from '@schemawerk/core';
import { FREEFORM_TYPE_ID } from './constants';
import { t } from './messages';

/** Et tomt lærred: figurerne trækkes ud fra paletten. */
export const createEmptyDocument: DiagramType['createEmptyDocument'] = (options = {}) =>
  createDocument({
    id: options.id ?? createId('doc'),
    diagramType: FREEFORM_TYPE_ID,
    title: options.title ?? t('type.untitled'),
    ...(options.now ? { now: options.now } : {}),
  });
