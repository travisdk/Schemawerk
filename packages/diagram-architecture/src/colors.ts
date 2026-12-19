// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { ColorChoice, ThemeName } from '@schemawerk/core';
import { t } from './messages';

/** Et lille, fast sæt af rolige farver: kant (stærk) og fyld (svagt) i lyst og mørkt tema. */
const PALETTE = {
  blue: { light: ['#2f6fb0', '#e8f1fa'], dark: ['#7fb3e6', '#1d2c3b'] },
  teal: { light: ['#1f8078', '#e4f4f2'], dark: ['#73c9c0', '#17302e'] },
  green: { light: ['#4a7d3a', '#ebf4e6'], dark: ['#9ccc88', '#22301d'] },
  amber: { light: ['#9a6b10', '#faf1dc'], dark: ['#e0bb6a', '#352b15'] },
  purple: { light: ['#6c4f9e', '#f0ebf8'], dark: ['#b9a1e0', '#2a2438'] },
  red: { light: ['#a8494f', '#f9eaeb'], dark: ['#e39a9e', '#361f21'] },
} as const;

export type ColorId = keyof typeof PALETTE;

export const COLOR_IDS = Object.keys(PALETTE) as readonly ColorId[];

export const colorOf = (id: unknown): ColorId | null =>
  typeof id === 'string' && id in PALETTE ? (id as ColorId) : null;

export const colorPaint = (id: ColorId, theme: ThemeName) => {
  const [line, fill] = PALETTE[id][theme];
  return { line, fill };
};

export const COLOR_CHOICES: readonly ColorChoice[] = COLOR_IDS.map((id) => ({
  id,
  label: t(`color.${id}`),
  light: PALETTE[id].light[0],
  dark: PALETTE[id].dark[0],
}));
