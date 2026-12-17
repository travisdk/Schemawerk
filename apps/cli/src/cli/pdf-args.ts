// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { Margins } from '@schemawerk/core';
import type { PdfOptions } from '../ops';
import { UserError } from '../types';

/** PDF-indstillingerne som flag til `export --format pdf`. */
export const PDF_FLAGS = {
  paper: { type: 'string' },
  size: { type: 'string' },
  orientation: { type: 'string' },
  margins: { type: 'string' },
  scale: { type: 'string' },
  header: { type: 'string' },
  footer: { type: 'string' },
  select: { type: 'string' },
} as const;

export const PDF_USAGE =
  '  pdf: --format pdf --out <file.pdf> [--paper a4|a3|a5|letter|legal] [--size <width>x<height> (mm)]\n' +
  '       [--orientation auto|portrait|landscape] [--margins <mm>|<top,right,bottom,left>]\n' +
  '       [--scale fit|width|actual|<percent>] [--header name,date,page] [--footer name,date,page]\n' +
  '       [--theme light|dark] [--select <id,id…>] [--level <number|top> | --all-levels]\n';

type PdfValues = Partial<Record<keyof typeof PDF_FLAGS | 'theme', string | undefined>>;

const list = (value: string | undefined) =>
  value
    ?.split(',')
    .map((v) => v.trim())
    .filter(Boolean);

function sizeOf(value: string | undefined) {
  if (value === undefined) return {};
  const match = /^(\d+(?:\.\d+)?)x(\d+(?:\.\d+)?)$/i.exec(value.trim());
  if (!match) throw new UserError('--size must be <width>x<height> in millimetres, e.g. 100x150.');
  return { width: Number(match[1]), height: Number(match[2]) };
}

function marginsOf(value: string | undefined): Margins | undefined {
  if (value === undefined) return undefined;
  const numbers = value.split(',').map((v) => (v.trim() === '' ? Number.NaN : Number(v)));
  if ((numbers.length !== 1 && numbers.length !== 4) || numbers.some(Number.isNaN))
    throw new UserError('--margins must be one number or top,right,bottom,left in millimetres.');
  const [top = 0, right = top, bottom = top, left = top] = numbers;
  return { top, right, bottom, left };
}

function scaleOf(value: string | undefined) {
  if (value === undefined) return {};
  const percent = /^(\d+(?:\.\d+)?)%?$/.exec(value)?.[1];
  return percent === undefined
    ? { scaling: value }
    : { scaling: 'percent', percent: Number(percent) };
}

export function pdfOptions(values: PdfValues): PdfOptions {
  return {
    paper: values.paper,
    ...sizeOf(values.size),
    orientation: values.orientation,
    margins: marginsOf(values.margins),
    ...scaleOf(values.scale),
    header: list(values.header),
    footer: list(values.footer),
    theme: values.theme,
    select: list(values.select),
  };
}
