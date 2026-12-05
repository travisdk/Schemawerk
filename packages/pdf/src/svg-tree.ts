// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { XMLParser } from 'fast-xml-parser';

export interface SvgElement {
  readonly name: string;
  readonly attrs: Readonly<Record<string, string>>;
  readonly children: readonly SvgElement[];
  /** Den samlede tekst direkte i elementet. */
  readonly text: string;
}

type Raw = Record<string, unknown>;

const parser = new XMLParser({
  preserveOrder: true,
  ignoreAttributes: false,
  attributeNamePrefix: '',
  parseTagValue: false,
  parseAttributeValue: false,
  trimValues: false,
  // Billeder ligger som data-URL'er i attributter; grænsen mod entitetsudvidelser må ikke ramme dem.
  processEntities: true,
});

function element(raw: Raw): SvgElement | null {
  const name = Object.keys(raw).find((k) => k !== ':@' && k !== '#text');
  if (!name) return null;
  const content = (raw[name] as Raw[] | undefined) ?? [];
  return {
    name,
    attrs: (raw[':@'] as Record<string, string> | undefined) ?? {},
    children: content.map(element).filter((e): e is SvgElement => e !== null),
    text: content.map((c) => (typeof c['#text'] === 'string' ? c['#text'] : '')).join(''),
  };
}

/** Parser en side-SVG (lavet af vores egne eksporter) til et træ i dokumentrækkefølge. */
export function parseSvg(svg: string): SvgElement {
  const root = (parser.parse(svg) as Raw[]).map(element).find((e) => e?.name === 'svg');
  if (!root) throw new Error('Not an SVG document');
  return root;
}
