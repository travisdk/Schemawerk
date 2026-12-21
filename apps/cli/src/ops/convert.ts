// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { importResult, iconRefsIn, type DiagramDocument, type ThemeName } from '@schemawerk/core';
import { iconMarkupFor } from './icon-markup';
import { registry, typeById, UserError } from '../types';
import { contextOf, applyEffect, workspaceOf } from './context';
import { diskResources } from './resources';

export interface ImportedDocument {
  readonly document: DiagramDocument;
  readonly warnings: readonly string[];
}

/** Alle importører på tværs af typer; id'et alene bestemmer diagramtypen. */
export function listImporters() {
  return registry.types.flatMap((type) =>
    (type.textImports ?? []).map((i) => ({ id: i.id, diagramType: type.id, label: i.label })),
  );
}

export function listExporters(diagramType: string) {
  return (typeById(diagramType).textExports ?? []).map((e) => ({
    id: e.id,
    label: e.label,
    extension: e.extension,
  }));
}

/** Tekst-import; `baseDir` er mappen filen ligger i, så relative billedstier kan findes. */
export function importText(importerId: string, text: string, baseDir?: string): ImportedDocument {
  for (const type of registry.types) {
    const importer = type.textImports?.find((i) => i.id === importerId);
    if (!importer) continue;
    try {
      const resources = baseDir === undefined ? undefined : diskResources(baseDir);
      return importResult(importer.import(text, { resources }));
    } catch (error) {
      throw new UserError(`Cannot read the text as ${importer.label}: ${(error as Error).message}`);
    }
  }
  const valid = listImporters()
    .map((i) => i.id)
    .join(', ');
  throw new UserError(`Unknown import format "${importerId}". Valid formats: ${valid}.`);
}

/** Er importøren et binært format (fx XMind), som læses fra bytes? */
export function isBinaryImporter(importerId: string): boolean {
  return registry.types.some(
    (type) => type.textImports?.some((i) => i.id === importerId && i.binary === true) === true,
  );
}

/** Binære formater (fx XMind): filens bytes og det valgte ark (0-baseret). */
export function importBinary(
  importerId: string,
  bytes: Uint8Array,
  sheet: number,
): ImportedDocument & { readonly sheets: readonly string[] } {
  const importer = registry.types
    .flatMap((type) => type.textImports ?? [])
    .find((i) => i.id === importerId);
  if (!importer) throw new UserError(`Unknown import format "${importerId}".`);
  if (!importer.binary || !importer.importBytes)
    throw new UserError(`${importer.label} is not a binary format.`);
  try {
    const sheets = importer.sheets?.(bytes) ?? [];
    return { ...importResult(importer.importBytes(bytes, { sheet })), sheets };
  } catch (error) {
    throw new UserError(`Cannot read the file as ${importer.label}: ${(error as Error).message}`);
  }
}

function exporterOf(doc: DiagramDocument, formatId: string) {
  const type = typeById(doc.diagramType);
  const exporter = type.textExports?.find((e) => e.id === formatId);
  if (!exporter) {
    const valid = (type.textExports ?? []).map((e) => e.id).join(', ') || 'none';
    throw new UserError(
      `Diagram type "${type.id}" cannot export "${formatId}". Valid formats: ${valid}.`,
    );
  }
  return exporter;
}

/** Med et niveau vælges formatets udgave pr. niveau (typer med niveauer). */
function formatFor(doc: DiagramDocument, formatId: string, scope?: string | null) {
  const exporter = exporterOf(doc, formatId);
  if (scope === undefined || exporter.perLevel) return exporter;
  return exporterOf(doc, `${formatId}-level`);
}

export function exportText(doc: DiagramDocument, formatId: string, scope?: string | null): string {
  return formatFor(doc, formatId, scope).export(doc, scope);
}

/** Tekst plus filer ved siden af (billeder i .mm), og det formatet ikke kan vise. */
export function exportTextBundle(doc: DiagramDocument, formatId: string, scope?: string | null) {
  const exporter = formatFor(doc, formatId, scope);
  const bundle = exporter.exportFiles?.(doc) ?? { text: exporter.export(doc, scope), files: [] };
  const warnings = exporter.exportWarnings?.(doc) ?? [];
  return { text: bundle.text, files: bundle.files, warnings };
}

/**
 * Niveauerne i et diagram med underdiagrammer, med den nøgle man vælger dem med (`1.2`, `online-shop/api`,
 * `top`) og titlen (navnet). Tom, hvis typen ikke har niveauer.
 */
export function levelsOf(
  doc: DiagramDocument,
): { scope: string | null; key: string; title: string }[] {
  const levels = typeById(doc.diagramType).levels;
  if (!levels) return [];
  const keys = levels.keys(doc);
  return levels.scopes(doc).map((scope) => ({
    scope,
    key: keys.get(scope) ?? 'top',
    title: levels.path(doc, scope).at(-1)?.label ?? '',
  }));
}

/**
 * Niveauet, der vælges med `value`: nøglen (`1.2`, `online-shop/api`), `top`, eller den fulde titel uden forskel
 * på store og små bogstaver. Tvetydige valg og ukendte niveauer giver en fejl, der lister de mulige nøgler.
 */
export function levelScope(doc: DiagramDocument, value: string): string | null {
  const wanted = value.trim().toLowerCase();
  if (wanted === 'top') return null;
  const levels = levelsOf(doc);
  if (levels.length === 0) throw new UserError(`Diagram type "${doc.diagramType}" has no levels.`);
  const keys = levels.map((level) => level.key).join(', ');
  const byKey = levels.filter((level) => level.key.toLowerCase() === wanted);
  const matches = byKey.length > 0 ? byKey : levels.filter((l) => l.title.toLowerCase() === wanted);
  if (matches.length === 1) return matches[0]?.scope ?? null;
  if (matches.length > 1) {
    const options = matches.map((level) => level.key).join(', ');
    throw new UserError(
      `"${value}" matches more than one level (${options}). Use one of: ${keys}.`,
    );
  }
  throw new UserError(`No level "${value}". Levels: ${keys}.`);
}

export function exportSvg(
  doc: DiagramDocument,
  theme: ThemeName = 'light',
  scope?: string | null,
): string {
  const type = typeById(doc.diagramType);
  if (!type.renderSvg) throw new UserError(`Diagram type "${type.id}" cannot export SVG.`);
  // Ikoner tegnes som vektorer (Lucide- og Tabler-geometrien), så SVG'en ser ud som i editoren.
  const icons = iconMarkupFor(iconRefsIn(doc.nodes));
  const layout = type.layout(doc, scope === undefined ? {} : { scope });
  return type.renderSvg(doc, layout, { theme, icons });
}

/** Arrangerer med typens egen "arrange"-handling; typer uden (mindmap, sekvens) er altid ordnet. */
export function arrangeDocument(doc: DiagramDocument): { doc: DiagramDocument; changed: boolean } {
  const ws = workspaceOf(doc);
  const action = ws.type.actions?.find((a) => a.id === 'arrange');
  if (!action) return { doc, changed: false };
  const ctx = contextOf(ws);
  if (!action.isEnabled(ctx)) return { doc, changed: false };
  const next = applyEffect(doc, action.run(ctx), 'Arrange');
  return { doc: next, changed: next !== doc };
}
