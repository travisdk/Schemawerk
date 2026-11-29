// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { ColorChoice } from '@schemawerk/core';
import { t } from './messages';

export const MINDMAP_TYPE_ID = 'mindmap';
export const ROOT_NODE = 'mindmap.root';
export const TOPIC_NODE = 'mindmap.topic';
export const BRANCH_EDGE = 'mindmap.branch';

export type Side = 'left' | 'right';

/**
 * Grenpaletten. Afdæmpede, jordnære toner valgt til Schemawerk; hver har en
 * lys og en mørk variant, så kontrasten holder i begge temaer.
 */
export const BRANCH_PALETTE: readonly ColorChoice[] = [
  { id: 'sage', label: t('color.sage'), light: '#4f8a63', dark: '#8cc79e' },
  { id: 'clay', label: t('color.clay'), light: '#bd6443', dark: '#e9a083' },
  { id: 'ocean', label: t('color.ocean'), light: '#3a74b0', dark: '#82b3e6' },
  { id: 'plum', label: t('color.plum'), light: '#8556a6', dark: '#bf98dc' },
  { id: 'ochre', label: t('color.ochre'), light: '#a87b1e', dark: '#e3bb63' },
  { id: 'teal', label: t('color.teal'), light: '#23817f', dark: '#6dc9c6' },
  { id: 'rose', label: t('color.rose'), light: '#b94b72', dark: '#eb8fae' },
  { id: 'slate', label: t('color.slate'), light: '#5a6886', dark: '#a3afca' },
];

export function paletteColor(id: string | null | undefined): ColorChoice | undefined {
  return BRANCH_PALETTE.find((c) => c.id === id);
}

/** Neutrale farver brugt til roden og ved eksport. */
export const THEME_COLORS = {
  light: {
    background: '#fbfaf7',
    ink: '#22252b',
    muted: '#6b707a',
    rootFill: '#22252b',
    rootInk: '#fbfaf7',
  },
  dark: {
    background: '#16181c',
    ink: '#e7e5e0',
    muted: '#9a9ea7',
    rootFill: '#e7e5e0',
    rootInk: '#16181c',
  },
} as const;
