// Copyright (c) 2026 Henrik Juhl. All rights reserved.

/** Sideopsætningen til PDF og udskrift. Alle mål er i millimeter. */

export const PAPER_SIZES = {
  a4: { width: 210, height: 297 },
  a3: { width: 297, height: 420 },
  a5: { width: 148, height: 210 },
  letter: { width: 215.9, height: 279.4 },
  legal: { width: 215.9, height: 355.6 },
} as const;

export type PaperId = keyof typeof PAPER_SIZES | 'custom';
export const PAPER_IDS: readonly PaperId[] = ['a4', 'a3', 'a5', 'letter', 'legal', 'custom'];

export const ORIENTATIONS = ['auto', 'portrait', 'landscape'] as const;
export type Orientation = (typeof ORIENTATIONS)[number];

/** Tilpas til side, tilpas til bredde, 100 procent eller valgfri procent. */
export const SCALINGS = ['fit', 'width', 'actual', 'percent'] as const;
export type Scaling = (typeof SCALINGS)[number];

/** Felter i sidehoved og sidefod: filnavn, dato og sidenummer. */
export const PAGE_FIELDS = ['name', 'date', 'page'] as const;
export type PageField = (typeof PAGE_FIELDS)[number];

export interface Margins {
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
  readonly left: number;
}

export interface PageSetup {
  readonly paper: PaperId;
  /** Bruges kun når `paper` er "custom". */
  readonly customWidth: number;
  readonly customHeight: number;
  readonly orientation: Orientation;
  readonly margins: Margins;
  readonly scaling: Scaling;
  /** Bruges kun når `scaling` er "percent". */
  readonly percent: number;
  readonly header: readonly PageField[];
  readonly footer: readonly PageField[];
  /** Bevar det aktuelle tema; ellers er siderne altid lyse. */
  readonly keepTheme: boolean;
  /** Kun de markerede elementer; ellers hele diagrammet. */
  readonly selectionOnly: boolean;
  /** Diagrammer i niveauer: kun det åbne niveau, eller alle niveauer med hver sin side. */
  readonly levels: LevelChoice;
}

export const LEVEL_CHOICES = ['open', 'all'] as const;
export type LevelChoice = (typeof LEVEL_CHOICES)[number];

export const PAGE_LIMITS = {
  paper: { min: 50, max: 2000 },
  margin: { min: 0, max: 200 },
  percent: { min: 5, max: 1000 },
} as const;

export const DEFAULT_PAGE_SETUP: PageSetup = {
  paper: 'a4',
  customWidth: 210,
  customHeight: 297,
  orientation: 'auto',
  margins: { top: 10, right: 10, bottom: 10, left: 10 },
  scaling: 'fit',
  percent: 100,
  header: [],
  footer: [],
  keepTheme: false,
  selectionOnly: false,
  levels: 'open',
};

const record = (value: unknown): Record<string, unknown> =>
  typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};

function oneOf<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return allowed.includes(value as T) ? (value as T) : fallback;
}

function within(value: unknown, { min, max }: { min: number; max: number }, fallback: number) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

function fields(value: unknown): readonly PageField[] {
  return Array.isArray(value) ? PAGE_FIELDS.filter((f) => value.includes(f)) : [];
}

/** En gyldig opsætning ud fra gemte eller udefrakommende værdier; alt ukendt får standardværdien. */
export function normalizePageSetup(value: unknown): PageSetup {
  const v = record(value);
  const d = DEFAULT_PAGE_SETUP;
  const margins = record(v.margins);
  const margin = (key: keyof Margins) => within(margins[key], PAGE_LIMITS.margin, d.margins[key]);
  return {
    paper: oneOf(v.paper, PAPER_IDS, d.paper),
    customWidth: within(v.customWidth, PAGE_LIMITS.paper, d.customWidth),
    customHeight: within(v.customHeight, PAGE_LIMITS.paper, d.customHeight),
    orientation: oneOf(v.orientation, ORIENTATIONS, d.orientation),
    margins: {
      top: margin('top'),
      right: margin('right'),
      bottom: margin('bottom'),
      left: margin('left'),
    },
    scaling: oneOf(v.scaling, SCALINGS, d.scaling),
    percent: within(v.percent, PAGE_LIMITS.percent, d.percent),
    header: fields(v.header),
    footer: fields(v.footer),
    keepTheme: v.keepTheme === true,
    selectionOnly: v.selectionOnly === true,
    levels: oneOf(v.levels, LEVEL_CHOICES, d.levels),
  };
}
