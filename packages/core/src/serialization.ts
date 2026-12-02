// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { normalizeIcons } from './icons';
import { normalizeMarkers } from './markers';
import type { DiagramTypeRegistry } from './registry';
import {
  CURRENT_SCHEMA_VERSION,
  type DiagramDocument,
  type DiagramEdge,
  type DiagramNode,
  type ElementStyle,
  type JsonObject,
} from './model';
import {
  errorsOf,
  isJsonValue,
  isPlainObject,
  validateStructure,
  type ValidationIssue,
} from './validation';
import { t } from './messages';
import { pruneAssets } from './images';
import { parseAssets } from './images-parse';

export const FILE_FORMAT = 'schemawerk';
export const FILE_EXTENSION = 'swerk';

/**
 * Produktet hed tidligere Diagrammix. Filer fra den tid har format-feltet
 * "diagrammix" (schemaVersion 0 og 1) og endelsen .diagrammix; de kan stadig
 * åbnes og migreres til det nye format (schemaVersion 2).
 */
export const LEGACY_FILE_FORMAT = 'diagrammix';
export const LEGACY_FILE_EXTENSION = 'diagrammix';
/** Sidste schemaVersion der brugte det gamle format-felt. */
const LEGACY_LAST_VERSION = 1;

/** Endelser der kan åbnes som dokumenter (den nye først). */
export const OPENABLE_EXTENSIONS: readonly string[] = [FILE_EXTENSION, LEGACY_FILE_EXTENSION];

/** Er filnavnet et dokument i det gamle format (skal gemmes som .swerk)? */
export function isLegacyFileName(name: string | null | undefined): boolean {
  return Boolean(name?.toLowerCase().endsWith(`.${LEGACY_FILE_EXTENSION}`));
}

export type ParseResult =
  | { readonly ok: true; readonly document: DiagramDocument; readonly migratedFrom?: number }
  | { readonly ok: false; readonly errors: readonly ValidationIssue[] };

type RawDocument = Record<string, unknown>;

/**
 * Migreringer fra version n til n + 1. Version 0 er det tidlige prototypeformat
 * uden "styles" og uden "data" på noder og kanter.
 */
export const migrations: Readonly<Record<number, (raw: RawDocument) => RawDocument>> = {
  0: (raw) => ({
    ...raw,
    schemaVersion: 1,
    styles: isPlainObject(raw.styles) ? raw.styles : {},
    nodes: Array.isArray(raw.nodes)
      ? raw.nodes.map((n: unknown) => (isPlainObject(n) ? { data: {}, ...n } : n))
      : raw.nodes,
    edges: Array.isArray(raw.edges)
      ? raw.edges.map((e: unknown) => (isPlainObject(e) ? { data: {}, ...e } : e))
      : raw.edges,
  }),
  // Omdøbningen: format-feltet skifter fra det gamle produktnavn til schemawerk.
  1: (raw) => ({ ...raw, schemaVersion: 2, format: FILE_FORMAT }),
  // Version 3 tilføjer billeder (assets); eksisterende filer har ingen, og får et tomt sæt.
  2: (raw) => ({ ...raw, schemaVersion: 3 }),
  // Version 4 tilføjer ikoner og markører på elementer (data.icons, data.markers). Felterne renses
  // her, så ukendte eller ugyldige værdier fra nyere versioner ikke flyder med ind i editoren.
  3: (raw) => ({
    ...raw,
    schemaVersion: 4,
    nodes: Array.isArray(raw.nodes) ? raw.nodes.map(cleanDecor) : raw.nodes,
  }),
};

/** Renser ikon- og markørfelterne på ét element; andre felter røres ikke. */
function cleanDecor(node: unknown): unknown {
  if (!isPlainObject(node) || !isPlainObject(node.data)) return node;
  const { icons, markers } = node.data;
  if (icons === undefined && markers === undefined) return node;
  const data = { ...node.data };
  if (icons !== undefined) data.icons = normalizeIcons(icons);
  if (markers !== undefined) data.markers = normalizeMarkers(markers);
  return { ...node, data };
}

export function serializeDocument(doc: DiagramDocument): string {
  // Ubrugte billeder fjernes ved gem; ellers skrives sektionen kun når der er billeder.
  const pruned = pruneAssets(doc);
  const assets = pruned.assets ?? {};
  const file = {
    format: FILE_FORMAT,
    schemaVersion: CURRENT_SCHEMA_VERSION,
    id: doc.id,
    diagramType: doc.diagramType,
    metadata: doc.metadata,
    nodes: doc.nodes,
    edges: doc.edges,
    styles: doc.styles,
    ...(Object.keys(assets).length > 0 ? { assets } : {}),
  };
  return `${JSON.stringify(file, null, 2)}\n`;
}

function str(
  raw: Record<string, unknown>,
  key: string,
  path: string,
  issues: ValidationIssue[],
): string {
  const value = raw[key];
  if (typeof value !== 'string') {
    issues.push({ path: `${path}${key}`, message: t('validation.mustBeString') });
    return '';
  }
  return value;
}

function jsonObject(
  raw: Record<string, unknown>,
  key: string,
  path: string,
  issues: ValidationIssue[],
): JsonObject {
  const value = raw[key];
  if (value === undefined) return {};
  if (!isPlainObject(value) || !isJsonValue(value)) {
    issues.push({ path: `${path}${key}`, message: t('validation.mustBeJsonObject') });
    return {};
  }
  return value as JsonObject;
}

function parseNode(raw: unknown, i: number, issues: ValidationIssue[]): DiagramNode | null {
  const path = `nodes[${i}].`;
  if (!isPlainObject(raw)) {
    issues.push({ path: `nodes[${i}]`, message: t('validation.mustBeObject') });
    return null;
  }
  return {
    id: str(raw, 'id', path, issues),
    type: str(raw, 'type', path, issues),
    text: str(raw, 'text', path, issues),
    data: jsonObject(raw, 'data', path, issues),
  };
}

function parseEdge(raw: unknown, i: number, issues: ValidationIssue[]): DiagramEdge | null {
  const path = `edges[${i}].`;
  if (!isPlainObject(raw)) {
    issues.push({ path: `edges[${i}]`, message: t('validation.mustBeObject') });
    return null;
  }
  return {
    id: str(raw, 'id', path, issues),
    type: str(raw, 'type', path, issues),
    source: str(raw, 'source', path, issues),
    target: str(raw, 'target', path, issues),
    data: jsonObject(raw, 'data', path, issues),
  };
}

/** Læser en .swerk-fil: JSON-parsing, migrering, typekontrol og validering. */
export function parseDocument(
  text: string,
  options: { readonly registry?: DiagramTypeRegistry } = {},
): ParseResult {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch (error) {
    return {
      ok: false,
      errors: [{ path: '', message: t('file.invalidJson', { message: (error as Error).message }) }],
    };
  }
  if (!isPlainObject(raw)) {
    return { ok: false, errors: [{ path: '', message: t('file.mustBeObject') }] };
  }
  const version = raw.schemaVersion;
  // Det gamle format-felt er kun gyldigt i de versioner, der brugte det.
  const legacy =
    raw.format === LEGACY_FILE_FORMAT &&
    typeof version === 'number' &&
    version <= LEGACY_LAST_VERSION;
  if (raw.format !== FILE_FORMAT && !legacy) {
    return { ok: false, errors: [{ path: 'format', message: t('file.notSchemawerk') }] };
  }
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 0) {
    return {
      ok: false,
      errors: [{ path: 'schemaVersion', message: t('file.missingVersion') }],
    };
  }
  if (version > CURRENT_SCHEMA_VERSION) {
    return {
      ok: false,
      errors: [
        {
          path: 'schemaVersion',
          message: t('file.tooNew', { version, supported: CURRENT_SCHEMA_VERSION }),
        },
      ],
    };
  }
  let migrated: RawDocument = raw;
  for (let v = version; v < CURRENT_SCHEMA_VERSION; v++) {
    const migrate = migrations[v];
    if (!migrate) {
      return {
        ok: false,
        errors: [{ path: 'schemaVersion', message: t('file.noMigration', { version: v }) }],
      };
    }
    migrated = migrate(migrated);
  }

  const issues: ValidationIssue[] = [];
  const id = str(migrated, 'id', '', issues);
  const diagramType = str(migrated, 'diagramType', '', issues);
  const meta = isPlainObject(migrated.metadata) ? migrated.metadata : null;
  if (!meta) issues.push({ path: 'metadata', message: t('validation.mustBeObject') });
  const metadata = {
    title: meta ? str(meta, 'title', 'metadata.', issues) : '',
    createdAt: meta ? str(meta, 'createdAt', 'metadata.', issues) : '',
    modifiedAt: meta ? str(meta, 'modifiedAt', 'metadata.', issues) : '',
  };
  if (!Array.isArray(migrated.nodes))
    issues.push({ path: 'nodes', message: t('validation.mustBeList') });
  if (!Array.isArray(migrated.edges))
    issues.push({ path: 'edges', message: t('validation.mustBeList') });
  const nodes = (Array.isArray(migrated.nodes) ? migrated.nodes : [])
    .map((n, i) => parseNode(n, i, issues))
    .filter((n): n is DiagramNode => n !== null);
  const edges = (Array.isArray(migrated.edges) ? migrated.edges : [])
    .map((e, i) => parseEdge(e, i, issues))
    .filter((e): e is DiagramEdge => e !== null);
  const styles: Record<string, ElementStyle> = {};
  if (migrated.styles !== undefined && !isPlainObject(migrated.styles)) {
    issues.push({ path: 'styles', message: t('validation.mustBeObject') });
  } else if (isPlainObject(migrated.styles)) {
    for (const [key, value] of Object.entries(migrated.styles)) {
      if (!isPlainObject(value) || !isJsonValue(value)) {
        issues.push({ path: `styles.${key}`, message: t('validation.mustBeJsonObject') });
      } else if (value.color !== undefined && typeof value.color !== 'string') {
        issues.push({ path: `styles.${key}.color`, message: t('validation.mustBeString') });
      } else {
        styles[key] = value as ElementStyle;
      }
    }
  }
  const assets = parseAssets(migrated.assets, issues);
  if (issues.length > 0) return { ok: false, errors: issues };

  const document: DiagramDocument = {
    id,
    diagramType,
    schemaVersion: CURRENT_SCHEMA_VERSION,
    nodes,
    edges,
    styles,
    metadata,
    ...(Object.keys(assets).length > 0 ? { assets } : {}),
  };
  const structural = validateStructure(document);
  if (structural.length > 0) return { ok: false, errors: structural };

  if (options.registry) {
    const type = options.registry.get(diagramType);
    if (!type) {
      return {
        ok: false,
        errors: [
          { path: 'diagramType', message: t('error.unknownDiagramType', { type: diagramType }) },
        ],
      };
    }
    const typeErrors = errorsOf(type.validate(document));
    if (typeErrors.length > 0) return { ok: false, errors: typeErrors };
  }
  return version === CURRENT_SCHEMA_VERSION
    ? { ok: true, document }
    : { ok: true, document, migratedFrom: version };
}
