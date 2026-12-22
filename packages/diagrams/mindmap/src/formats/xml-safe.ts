// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { XMLParser } from 'fast-xml-parser';
import { t, type MessageKey } from '../messages';

/**
 * XML-læsning med faste regler: ingen DTD og ingen entitetserklæringer (så der ikke kan hentes eksterne
 * filer eller laves udvidelser der sprænger hukommelsen), og en øvre grænse for størrelsen.
 */

export const MAX_XML_CHARS = 20_000_000;

const PARSER = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  textNodeName: '#text',
  trimValues: false,
  parseTagValue: false,
  parseAttributeValue: false,
  processEntities: true,
  htmlEntities: true,
  allowBooleanAttributes: true,
});

/** Et XML-element som læst af parseren (attributter som `@_navn`, tekst som `#text`). */
export type XmlNode = Record<string, unknown>;

/** Fejl fra XML-læsningen; meddelelsen er en oversat nøgle, så brugeren ser den på sit sprog. */
export class UnsafeXmlError extends Error {
  constructor(key: MessageKey) {
    super(t(key));
  }
}

/** Parser XML; afviser DTD/entiteter og for store filer med en forståelig fejl. */
export function parseXml(text: string): Record<string, unknown> {
  if (text.length > MAX_XML_CHARS) throw new UnsafeXmlError('error.xmlTooLarge');
  if (/<!DOCTYPE/i.test(text) || /<!ENTITY/i.test(text)) throw new UnsafeXmlError('error.xmlDtd');
  const result = PARSER.parse(text) as unknown;
  if (!result || typeof result !== 'object') throw new UnsafeXmlError('error.noXml');
  return result as Record<string, unknown>;
}

/** En XML-værdi som liste: én forekomst og flere giver altid en liste. */
export function list<T>(value: T | readonly T[] | undefined): T[] {
  if (value === undefined || value === null) return [];
  return Array.isArray(value) ? [...value] : [value as T];
}

export const attr = (node: unknown, name: string): string | undefined => {
  if (!node || typeof node !== 'object') return undefined;
  const v = (node as Record<string, unknown>)[`@_${name}`];
  return v === undefined ? undefined : String(v);
};

/** Tekstindholdet i et element (også når det har attributter). */
export function textOf(node: unknown): string {
  if (node === undefined || node === null) return '';
  if (typeof node !== 'object') return String(node);
  const v = (node as Record<string, unknown>)['#text'];
  return v === undefined ? '' : String(v);
}

/** Alle tekststykker i et element, også indlejrede tags (bruges til HTML-indhold i FreeMind). */
export function plainTextOf(node: unknown): string {
  if (node === undefined || node === null) return '';
  if (typeof node !== 'object') return String(node);
  return Object.entries(node as Record<string, unknown>)
    .filter(([k]) => !k.startsWith('@_'))
    .map(([, v]) => (Array.isArray(v) ? v.map(plainTextOf).join(' ') : plainTextOf(v)))
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Tekst fra HTML-indhold med ét linjeskift pr. afsnit (<p>); uden afsnit bruges plainTextOf. */
export function htmlParagraphs(node: unknown): string {
  // Et <p> med ren tekst er en streng i den parsede XML, så både strenge og objekter tages med.
  const paragraphs: unknown[] = [];
  const visit = (n: unknown): void => {
    if (!n || typeof n !== 'object') return;
    for (const [key, value] of Object.entries(n as Record<string, unknown>)) {
      if (key.startsWith('@_')) continue;
      for (const item of Array.isArray(value) ? value : [value]) {
        if (key === 'p') paragraphs.push(item);
        else visit(item);
      }
    }
  };
  visit(node);
  return paragraphs.length > 0
    ? paragraphs.map((p) => plainTextOf(p)).join('\n')
    : plainTextOf(node);
}

export function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/** Børneelementerne med et bestemt navn (tom liste når der ingen er). */
export function childrenNamed(node: XmlNode | undefined, name: string): XmlNode[] {
  return list<XmlNode>(node?.[name] as XmlNode | XmlNode[] | undefined);
}

/** Antal elementer med navnet `name` i hele træet under node (attributter medregnes ikke). */
export function countElements(node: unknown, name: string, skip?: string): number {
  if (!node || typeof node !== 'object') return 0;
  let count = 0;
  for (const [key, value] of Object.entries(node as Record<string, unknown>)) {
    if (key.startsWith('@_') || key === skip) continue;
    for (const item of Array.isArray(value) ? value : [value]) {
      if (key === name) count++;
      count += countElements(item, name, skip);
    }
  }
  return count;
}

/** Alle elementer med navnet `name` i hele træet under node, i dokumentrækkefølge. */
export function findNamed(node: unknown, name: string): XmlNode[] {
  if (!node || typeof node !== 'object') return [];
  const found: XmlNode[] = [];
  for (const [key, value] of Object.entries(node as Record<string, unknown>)) {
    if (key.startsWith('@_')) continue;
    for (const item of Array.isArray(value) ? value : [value]) {
      if (key === name && item && typeof item === 'object') found.push(item as XmlNode);
      found.push(...findNamed(item, name));
    }
  }
  return found;
}
