// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { EditorContext, KeyBinding } from '@schemawerk/core';
import { freeformActions } from './actions';
import { addShapeEffect, pickIconEffect } from './effects';
import { t } from './messages';

const run = (id: string) => (ctx: EditorContext) => {
  const action = freeformActions.find((a) => a.id === id);
  return action?.isEnabled(ctx) ? action.run(ctx) : null;
};

/** Tastaturgenveje: nye elementer, rækkefølge, grupper, lås og udseende. */
export const freeformKeys: readonly KeyBinding[] = [
  { key: 'Insert', description: t('key.newShape'), run: (ctx) => addShapeEffect(ctx, 'rectangle') },
  { key: 't', alt: true, description: t('key.newText'), run: (ctx) => addShapeEffect(ctx, 'text') },
  { key: 'i', alt: true, description: t('key.pickIcon'), run: pickIconEffect },
  {
    key: ']',
    mod: true,
    shift: true,
    description: t('action.order-front'),
    run: run('order-front'),
  },
  { key: ']', mod: true, description: t('action.order-forward'), run: run('order-forward') },
  { key: '[', mod: true, description: t('action.order-backward'), run: run('order-backward') },
  { key: '[', mod: true, shift: true, description: t('action.order-back'), run: run('order-back') },
  { key: 'g', mod: true, description: t('action.group'), run: run('group') },
  { key: 'g', mod: true, shift: true, description: t('action.ungroup'), run: run('ungroup') },
  { key: 'l', mod: true, description: t('action.lock'), run: run('lock') },
  { key: 'l', mod: true, shift: true, description: t('action.unlock'), run: run('unlock') },
  {
    key: 'c',
    mod: true,
    alt: true,
    description: t('action.copy-appearance'),
    run: run('copy-appearance'),
  },
  {
    key: 'v',
    mod: true,
    alt: true,
    description: t('action.paste-appearance'),
    run: run('paste-appearance'),
  },
];
