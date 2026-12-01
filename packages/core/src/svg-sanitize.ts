// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { XMLBuilder, XMLParser } from 'fast-xml-parser';

/**
 * Renser en SVG før den gemmes: kun elementer og attributter fra en hvidliste overlever. Scripts, event-
 * attributter, foreignObject, <a>, animationer, <image> og <style> fjernes, og referencer må kun være lokale
 * (#id). En SVG med DTD eller entiteter afvises helt. Hvidlisten er bevidst snæver: en sortliste kan omgås.
 */

const ELEMENTS = new Set([
  'svg',
  'g',
  'defs',
  'symbol',
  'use',
  'path',
  'rect',
  'circle',
  'ellipse',
  'line',
  'polyline',
  'polygon',
  'text',
  'tspan',
  'title',
  'desc',
  'linearGradient',
  'radialGradient',
  'stop',
  'clipPath',
  'mask',
  'pattern',
  'marker',
]);

const ATTRIBUTES = new Set([
  'id',
  'class',
  'x',
  'y',
  'width',
  'height',
  'cx',
  'cy',
  'r',
  'rx',
  'ry',
  'x1',
  'x2',
  'y1',
  'y2',
  'd',
  'points',
  'transform',
  'viewBox',
  'preserveAspectRatio',
  'fill',
  'fill-opacity',
  'fill-rule',
  'stroke',
  'stroke-width',
  'stroke-opacity',
  'stroke-linecap',
  'stroke-linejoin',
  'stroke-dasharray',
  'stroke-dashoffset',
  'stroke-miterlimit',
  'opacity',
  'font-family',
  'font-size',
  'font-weight',
  'font-style',
  'text-anchor',
  'dominant-baseline',
  'dx',
  'dy',
  'offset',
  'stop-color',
  'stop-opacity',
  'gradientUnits',
  'gradientTransform',
  'fx',
  'fy',
  'clip-path',
  'clip-rule',
  'mask',
  'marker-start',
  'marker-mid',
  'marker-end',
  'xmlns',
  'version',
  'href',
  'xlink:href',
  'style',
  'refX',
  'refY',
  'markerWidth',
  'markerHeight',
  'orient',
  'patternUnits',
  'patternContentUnits',
  'clipPathUnits',
  'maskUnits',
  'maskContentUnits',
  'xmlns:xlink',
  'role',
  'aria-label',
]);

/** Attributer der kun må pege på et lokalt id (#…), eller på en url(#…) i en egenskab. */
const LOCAL_REF = /^\s*#[^\s()]*\s*$/;
const LOCAL_URL = /url\(\s*#[^\s()'"]*\s*\)/g;

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  textNodeName: '#text',
  trimValues: false,
  parseTagValue: false,
  parseAttributeValue: false,
  processEntities: true,
  allowBooleanAttributes: false,
});

const builder = new XMLBuilder({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  textNodeName: '#text',
  format: false,
  suppressEmptyNode: true,
});

type Node = Record<string, unknown>;

/** Antal elementer og attributter der er fjernet i den aktuelle rensning. */
let removed = 0;

/** Er en attributværdi sikker? Lokale referencer ja; eksterne url-er, javascript: og CSS-udtryk nej. */
function safeValue(name: string, value: string): boolean {
  if (/javascript:|expression\(|@import|behavior\s*:/i.test(value)) return false;
  if (name === 'href' || name === 'xlink:href') return LOCAL_REF.test(value);
  if (/url\(/i.test(value)) {
    const stripped = value.replace(LOCAL_URL, '');
    return !/url\(/i.test(stripped);
  }
  return true;
}

function cleanAttributes(node: Node): Node {
  const out: Node = {};
  for (const [key, value] of Object.entries(node)) {
    if (!key.startsWith('@_')) continue;
    const name = key.slice(2);
    if (name.toLowerCase().startsWith('on') || !ATTRIBUTES.has(name)) {
      removed++;
      continue;
    }
    const text = String(value);
    if (!safeValue(name, text)) {
      removed++;
      continue;
    }
    out[key] = text;
  }
  return out;
}

/** Renser et element og dets børn; ukendte elementer fjernes sammen med alt under dem. */
function cleanChildren(node: Node): Node {
  const out: Node = {};
  for (const [key, value] of Object.entries(node)) {
    // Attributter renses af cleanAttributes; her kopieres kun tekst og elementer.
    if (key.startsWith('@_')) continue;
    if (key === '#text') {
      out[key] = value;
      continue;
    }
    if (!ELEMENTS.has(key)) {
      removed++;
      continue;
    }
    const items = (Array.isArray(value) ? value : [value]).map((item) => {
      if (!item || typeof item !== 'object') return item;
      return { ...cleanAttributes(item as Node), ...cleanChildren(item as Node) };
    });
    out[key] = Array.isArray(value) ? items : items[0];
  }
  return out;
}

/**
 * Den rensede SVG som tekst, eller null hvis det ikke er en SVG, den er ondsindet (DTD/entiteter), eller
 * den ikke kan læses.
 */
export function sanitizeSvg(text: string): string | null {
  return sanitizeSvgReport(text)?.svg ?? null;
}

/**
 * Renser og fortæller hvor meget der blev fjernet. En fil der har fået fjernet noget, var ikke ren; ved
 * indlæsning afvises den, så et script aldrig gemmes og senere genindlæses som om det var godkendt.
 */
export function sanitizeSvgReport(text: string): { svg: string; removed: number } | null {
  if (/<!DOCTYPE/i.test(text) || /<!ENTITY/i.test(text)) return null;
  let parsed: Node;
  try {
    parsed = parser.parse(text) as Node;
  } catch {
    return null;
  }
  const root = parsed.svg;
  if (!root || typeof root !== 'object') return null;
  removed = 0;
  const svg = { svg: { ...cleanAttributes(root as Node), ...cleanChildren(root as Node) } };
  const output = builder.build(svg);
  return { svg: output, removed };
}
