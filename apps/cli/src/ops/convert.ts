// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { importResult, type DiagramDocument, type ThemeName } from '@schemawerk/core';
import { registry, typeById, UserError } from '../types';
import { contextOf, applyEffect, workspaceOf } from './context';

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

export function importText(importerId: string, text: string): ImportedDocument {
  for (const type of registry.types) {
    const importer = type.textImports?.find((i) => i.id === importerId);
    if (!importer) continue;
    try {
      return importResult(importer.import(text));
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

export function exportText(doc: DiagramDocument, formatId: string): string {
  const type = typeById(doc.diagramType);
  const exporter = type.textExports?.find((e) => e.id === formatId);
  if (!exporter) {
    const valid = (type.textExports ?? []).map((e) => e.id).join(', ') || 'none';
    throw new UserError(
      `Diagram type "${type.id}" cannot export "${formatId}". Valid formats: ${valid}.`,
    );
  }
  return exporter.export(doc);
}

export function exportSvg(doc: DiagramDocument, theme: ThemeName = 'light'): string {
  const type = typeById(doc.diagramType);
  if (!type.renderSvg) throw new UserError(`Diagram type "${type.id}" cannot export SVG.`);
  return type.renderSvg(doc, type.layout(doc), { theme });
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
