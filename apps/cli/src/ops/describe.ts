// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  errorsOf,
  normalizeIcons,
  normalizeMarkers,
  parseIcon,
  validateStructure,
  type DiagramDocument,
  type JsonObject,
  type JsonValue,
  type ValidationIssue,
} from '@schemawerk/core';
import { creationActions } from './elements';
import { typeById } from '../types';

/**
 * Felter der vises som egne felter (position, image, icons og markers), ikke som egenskaber.
 */
const LAYOUT_KEYS = new Set(['x', 'y', 'image', 'imageWidth', 'icons', 'markers']);

function properties(data: JsonObject): JsonObject | undefined {
  const entries = Object.entries(data).filter(([key]) => !LAYOUT_KEYS.has(key));
  return entries.length > 0 ? Object.fromEntries(entries) : undefined;
}

/** Ikon-navnene (Lucide-navn eller emoji) som de vises; selve ikonerne er bare navne. */
function iconNames(value: unknown): string[] | undefined {
  const names = normalizeIcons(value).map((ref) => {
    const icon = parseIcon(ref);
    return icon?.kind === 'lucide' ? icon.name : icon?.kind === 'emoji' ? icon.text : ref;
  });
  return names.length > 0 ? names : undefined;
}

/** Markør-id'erne (fx "priority:3"). */
function markerIds(value: unknown): string[] | undefined {
  const ids = normalizeMarkers(value);
  return ids.length > 0 ? ids : undefined;
}

const position = (data: JsonObject) =>
  typeof data.x === 'number' && typeof data.y === 'number'
    ? { x: Math.round(data.x), y: Math.round(data.y) }
    : undefined;

/** Et billedes metadata: id, filtype, størrelse og bytes. Selve dataen vises aldrig. */
export interface ImageSummary {
  readonly id: string;
  readonly type: string;
  readonly width: number;
  readonly height: number;
  readonly bytes: number;
}

/** Base64-længden giver størrelsen i bytes uden at afkode billedet. */
export function assetBytes(data: string): number {
  const padding = data.endsWith('==') ? 2 : data.endsWith('=') ? 1 : 0;
  return Math.floor((data.length * 3) / 4) - padding;
}

/** Billedet på en node, hvis der er et (med metadata, uden data). */
function imageSummaryOf(doc: DiagramDocument, id: unknown): ImageSummary | undefined {
  if (typeof id !== 'string') return undefined;
  const asset = doc.assets?.[id];
  if (!asset) return undefined;
  return {
    id,
    type: asset.mime,
    width: asset.width,
    height: asset.height,
    bytes: assetBytes(asset.data),
  };
}

export interface DocumentDescription {
  readonly title: string;
  readonly diagramType: string;
  readonly counts: {
    readonly elements: number;
    readonly relations: number;
    readonly images: number;
  };
  readonly images: readonly ImageSummary[];
  readonly elements: readonly JsonValue[];
  readonly relations: readonly JsonValue[];
}

const clean = <T extends Record<string, unknown>>(o: T) =>
  Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));

/** Struktureret, kompakt beskrivelse med stabile id'er (de samme som i .swerk-filen). */
export function describeDocument(doc: DiagramDocument): DocumentDescription {
  const elements = doc.nodes.map((n) =>
    clean({
      id: n.id,
      type: n.type,
      text: n.text,
      position: position(n.data),
      properties: properties(n.data),
      color: doc.styles[n.id]?.color,
      image: imageSummaryOf(doc, n.data.image),
      icons: iconNames(n.data.icons),
      markers: markerIds(n.data.markers),
    }),
  );
  const images = Object.keys(doc.assets ?? {})
    .map((id) => imageSummaryOf(doc, id))
    .filter((i): i is ImageSummary => i !== undefined);
  const relations = doc.edges.map((e) =>
    clean({
      id: e.id,
      type: e.type,
      source: e.source,
      target: e.target,
      properties: properties(e.data),
    }),
  );
  return {
    title: doc.metadata.title,
    diagramType: doc.diagramType,
    counts: { elements: elements.length, relations: relations.length, images: images.length },
    images,
    elements: elements as JsonValue[],
    relations: relations as JsonValue[],
  };
}

/** Ét niveau, som det vises; afledte relationer har `derived: true` blandt egenskaberne. */
export function describeLevel(doc: DiagramDocument, scope: string | null): DocumentDescription {
  const level = typeById(doc.diagramType).levels?.levelDocument?.(doc, scope);
  return describeDocument(level ?? doc);
}

export interface Issue {
  readonly severity: 'error' | 'warning';
  readonly path: string;
  readonly message: string;
}

/** Strukturkontrol plus diagramtypens egne regler. */
export function validateDocument(doc: DiagramDocument): Issue[] {
  const issues: ValidationIssue[] = [
    ...validateStructure(doc),
    ...typeById(doc.diagramType).validate(doc),
  ];
  const errors = new Set(errorsOf(issues));
  return issues.map((i) => ({
    severity: errors.has(i) ? 'error' : 'warning',
    path: i.path,
    message: i.message,
  }));
}

export interface TypeInfo {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly elementKinds: readonly string[];
  readonly relationKinds: readonly string[];
  readonly colors: readonly string[];
  readonly textExports: readonly string[];
  readonly textImports: readonly string[];
}

export function describeType(id: string): TypeInfo {
  const type = typeById(id);
  return {
    id: type.id,
    name: type.displayName,
    description: type.description ?? '',
    elementKinds: creationActions(type).map((a) => a.id),
    relationKinds: (type.connectionKinds ?? []).map((k) => k.id),
    colors: (type.colorChoices ?? []).map((c) => c.id),
    textExports: (type.textExports ?? []).map((e) => e.id),
    textImports: (type.textImports ?? []).map((i) => i.id),
  };
}
