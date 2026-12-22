// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  estimateTextWidth,
  wrapText,
  type FontSpec,
  type JsonObject,
  type TextMeasurer,
} from '@schemawerk/core';
import { grown, manualSize, wrapWidth } from '@schemawerk/diagram-common';
import { EXTERNAL_NODE, PROCESS_NODE, STORE_NODE } from './constants';
import type { Notation } from './notation';

export const DFD_STYLE = {
  name: { size: 13, weight: 600 } satisfies FontSpec,
  number: { size: 11, weight: 700 } satisfies FontSpec,
  line: 18,
  wrap: 120,
  /** Gane & Sarson: nummerfeltet øverst i en proces og id-feltet til venstre i et datalager. */
  numberHeight: 22,
  idWidth: 38,
  /** Afstanden fra venstre kant til den ekstra streg på en kopi. */
  copyInset: 6,
  storeHeight: 44,
  radius: 14,
} as const;

export interface Measured {
  readonly width: number;
  readonly height: number;
  readonly lines: readonly string[];
}

function processSize(lines: readonly string[], widest: number, notation: Notation): Measured {
  const text = lines.length * DFD_STYLE.line;
  if (notation === 'yourdon') {
    const size = Math.ceil(Math.max(112, Math.hypot(widest, text) + 40));
    return { width: size, height: size, lines };
  }
  const height = Math.max(80, DFD_STYLE.numberHeight + text + 24);
  return { width: Math.max(150, widest + 30), height, lines };
}

/** Luften om teksten vandret; en cirkel har brug for mest. */
function padding(type: string, notation: Notation, width: number): number {
  if (type === PROCESS_NODE) return notation === 'yourdon' ? Math.round(width * 0.3) : 30;
  if (type === EXTERNAL_NODE) return 32;
  return 30 + (notation === 'gane-sarson' ? DFD_STYLE.idWidth : 0);
}

/** Størrelsen ud fra teksten alene. */
function naturalSize(
  type: string,
  lines: readonly string[],
  widest: number,
  notation: Notation,
): Measured {
  if (type === PROCESS_NODE) return processSize(lines, widest, notation);
  const text = lines.length * DFD_STYLE.line;
  if (type === EXTERNAL_NODE)
    return { width: Math.max(140, widest + 32), height: Math.max(58, text + 24), lines };
  const id = notation === 'gane-sarson' ? DFD_STYLE.idWidth : 0;
  const height = Math.max(DFD_STYLE.storeHeight, text + 16);
  return { width: Math.max(150, widest + 30 + id), height, lines };
}

/** Størrelsen af et element i den valgte notation; `data` kan rumme en valgt størrelse. */
export function measureElement(
  type: string,
  name: string,
  notation: Notation,
  measure: TextMeasurer = estimateTextWidth,
  data: JsonObject = {},
): Measured {
  const natural = type === STORE_NODE ? 240 : DFD_STYLE.wrap;
  const node = { text: name, data };
  const pad = padding(type, notation, manualSize(node).width ?? 0);
  const max = wrapWidth(node, natural, pad, DFD_STYLE.name, measure);
  const lines = wrapText(name || ' ', max, DFD_STYLE.name, measure);
  const widest = Math.ceil(Math.max(...lines.map((l) => measure(l, DFD_STYLE.name))));
  const size = naturalSize(type, lines, widest, notation);
  const wanted = grown(node, size);
  if (type !== PROCESS_NODE || notation !== 'yourdon') return { ...wanted, lines };
  const side = Math.max(wanted.width, wanted.height);
  return { width: side, height: side, lines };
}
