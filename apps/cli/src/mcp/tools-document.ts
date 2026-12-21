// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { existsSync } from 'node:fs';
import { z } from 'zod';
import { createId, type DiagramDocument } from '@schemawerk/core';
import {
  arrangeDocument,
  describeDocument,
  describeLevel,
  describeType,
  exportSvg,
  exportText,
  importText,
  listExporters,
  levelScope,
  listImporters,
  readDocumentFile,
  removeElements,
  validateDocument,
  workspaceOf,
  writeDocumentFile,
  writePdfDocument,
} from '../ops';
import { registry, typeById, UserError } from '../types';
import { defineTool, pathArg } from './tool';

const PLACEHOLDER_TYPES = new Set(['uml-class', 'er']);

/** Beskrivelsen som tekst: én linje pr. element og relation (billigere end JSON for store diagrammer). */
function compactText(doc: DiagramDocument): string {
  const d = describeDocument(doc);
  const props = (p: unknown) => (p ? ` ${JSON.stringify(p)}` : '');
  const lines = [
    `${d.title} (${d.diagramType}): ${d.counts.elements} elements, ${d.counts.relations} relations`,
  ];
  for (const e of d.elements as Record<string, unknown>[])
    lines.push(`element ${e.id} [${e.type}] ${JSON.stringify(e.text)}${props(e.properties)}`);
  for (const r of d.relations as Record<string, unknown>[])
    lines.push(`relation ${r.id} [${r.type}] ${r.source} -> ${r.target}${props(r.properties)}`);
  return lines.join('\n');
}

export const listDiagramTypes = defineTool({
  name: 'list_diagram_types',
  title: 'List diagram types',
  description:
    'List the diagram types with their element kinds (for add_elements), relation kinds (for add_relations), colors, and text import/export formats.',
  schema: {},
  readOnly: true,
  run: () => ({
    types: registry.types.map((t) => describeType(t.id)),
    importFormats: listImporters(),
  }),
});

export const createDocumentTool = defineTool({
  name: 'create_document',
  title: 'Create document',
  description:
    'Create a new .swerk file with an empty diagram of the given type (class and ER diagrams start without elements; other types start with the elements the app gives, e.g. the mind map root). Fails if the file exists unless overwrite is true.',
  schema: {
    path: pathArg,
    type: z.string().describe('Diagram type id from list_diagram_types, e.g. "uml-class" or "er"'),
    title: z.string().optional(),
    overwrite: z.boolean().optional(),
    starter: z
      .boolean()
      .optional()
      .describe(
        'Keep the placeholder element the app gives a new class or ER diagram (default: false, so the diagram starts empty)',
      ),
  },
  readOnly: false,
  run({ path, type, title, overwrite, starter }) {
    const diagramType = typeById(type);
    if (existsSync(path) && !overwrite)
      throw new UserError(`${path} already exists. Pass overwrite: true to replace it.`);
    const created = diagramType.createEmptyDocument({
      id: createId('doc'),
      ...(title ? { title } : {}),
    });
    // Klasse- og ER-diagrammer starter med ét pladsholderelement; en AI vil have en tom flade.
    const placeholder = !starter && PLACEHOLDER_TYPES.has(type);
    const doc = placeholder
      ? removeElements(
          workspaceOf(created),
          created.nodes.map((n) => n.id),
        )
      : created;
    writeDocumentFile(path, doc);
    return { path, ...describeDocument(readDocumentFile(path)) };
  },
});

const levelArg = z
  .string()
  .optional()
  .describe(
    'Level of a diagram with levels: its key (e.g. "1.2" or "online-shop/api"), "top", or its full title',
  );

export const readDocumentTool = defineTool({
  name: 'read_document',
  title: 'Read document',
  description:
    'Describe a diagram: its elements and relations with stable ids, types, text and properties. Class and entity text uses the same line-based format that add_elements/update_elements accept.',
  schema: {
    path: pathArg,
    format: z
      .enum(['json', 'text'])
      .optional()
      .describe('json (default) or a compact text outline'),
    level: levelArg,
  },
  readOnly: true,
  run({ path, format, level }) {
    const doc = readDocumentFile(path);
    if (level !== undefined) return describeLevel(doc, levelScope(doc, level));
    return format === 'text' ? compactText(doc) : describeDocument(doc);
  },
});

export const arrangeTool = defineTool({
  name: 'arrange',
  title: 'Arrange',
  description: "Arrange the elements automatically with the diagram type's own layout.",
  schema: { path: pathArg },
  readOnly: false,
  run({ path }) {
    const { doc, changed } = arrangeDocument(readDocumentFile(path));
    if (changed) writeDocumentFile(path, doc);
    return { changed };
  },
});

export const validateTool = defineTool({
  name: 'validate',
  title: 'Validate',
  description:
    "Check a document against the file format and the diagram type's rules. Returns issues (errors and warnings).",
  schema: { path: pathArg },
  readOnly: true,
  run({ path }) {
    const issues = validateDocument(readDocumentFile(path));
    return { valid: !issues.some((i) => i.severity === 'error'), issues };
  },
});

export const importTextTool = defineTool({
  name: 'import_text',
  title: 'Import text',
  description:
    'Create a new .swerk file from text (Mermaid, PlantUML, SQL or a Markdown outline). The format id is in list_diagram_types.importFormats. The diagram is arranged automatically.',
  schema: {
    path: pathArg,
    format: z.string().describe('Import format id, e.g. "mermaid-class", "sql", "markdown"'),
    text: z.string(),
    overwrite: z.boolean().optional(),
  },
  readOnly: false,
  run({ path, format, text, overwrite }) {
    if (existsSync(path) && !overwrite)
      throw new UserError(`${path} already exists. Pass overwrite: true to replace it.`);
    const { document, warnings } = importText(format, text);
    writeDocumentFile(path, document);
    return { path, warnings, ...describeDocument(document) };
  },
});

export const exportTextTool = defineTool({
  name: 'export_text',
  title: 'Export text',
  description:
    'Export a diagram as Mermaid, PlantUML, SQL or Markdown text. Formats depend on the diagram type.',
  schema: {
    path: pathArg,
    format: z.string().describe('Export format id from list_diagram_types'),
    level: levelArg,
  },
  readOnly: true,
  run({ path, format, level }) {
    const doc = readDocumentFile(path);
    const scope = level === undefined ? undefined : levelScope(doc, level);
    try {
      return exportText(doc, format, scope);
    } catch (error) {
      const valid = listExporters(doc.diagramType)
        .map((e) => e.id)
        .join(', ');
      throw error instanceof UserError
        ? error
        : new UserError(`${(error as Error).message} (${valid})`);
    }
  },
});

export const exportSvgTool = defineTool({
  name: 'export_svg',
  title: 'Export SVG',
  description:
    'Render the diagram as an SVG image (returned as text). For a diagram with levels, `level` picks one: its key (e.g. "1.2" or "online-shop/api"), "top", or its full title. Without it the top level is used.',
  schema: { path: pathArg, theme: z.enum(['light', 'dark']).optional(), level: levelArg },
  readOnly: true,
  run: ({ path, theme, level }) => {
    const doc = readDocumentFile(path);
    const scope = level === undefined ? undefined : levelScope(doc, level);
    return exportSvg(doc, theme ?? 'light', scope);
  },
});

const mm = z.number().describe('Millimetres');

export const exportPdfTool = defineTool({
  name: 'export_pdf',
  title: 'Export PDF',
  description:
    'Write the diagram as a vector PDF with selectable text to a file. Defaults: A4, orientation from the diagram shape, 10 mm margins, fit to page, light colors. Large diagrams at 100% or a percentage are split over numbered pages.',
  schema: {
    path: pathArg,
    out: z.string().min(1).describe('Path of the PDF file to write (must end in .pdf)'),
    overwrite: z.boolean().optional().describe('Replace the PDF file if it exists'),
    paper: z.enum(['a4', 'a3', 'a5', 'letter', 'legal', 'custom']).optional(),
    width: mm.optional(),
    height: mm.optional(),
    orientation: z.enum(['auto', 'portrait', 'landscape']).optional(),
    margins: z.object({ top: mm, right: mm, bottom: mm, left: mm }).optional(),
    scaling: z.enum(['fit', 'width', 'actual', 'percent']).optional(),
    percent: z.number().optional().describe('Scale in percent when scaling is "percent"'),
    header: z.array(z.enum(['name', 'date', 'page'])).optional(),
    footer: z.array(z.enum(['name', 'date', 'page'])).optional(),
    theme: z.enum(['light', 'dark']).optional(),
    select: z.array(z.string()).optional().describe('Element ids; only these are included'),
    level: levelArg,
    allLevels: z
      .boolean()
      .optional()
      .describe('For a diagram with levels: one set of pages per level, top level first'),
  },
  readOnly: false,
  run({ path, out, overwrite, ...options }) {
    if (!out.toLowerCase().endsWith('.pdf')) throw new UserError('"out" must end in .pdf.');
    if (existsSync(out) && !overwrite)
      throw new UserError(`${out} already exists. Pass overwrite: true to replace it.`);
    return writePdfDocument(path, out, options);
  },
});

export const documentTools = [
  listDiagramTypes,
  createDocumentTool,
  readDocumentTool,
  arrangeTool,
  validateTool,
  importTextTool,
  exportTextTool,
  exportSvgTool,
  exportPdfTool,
];
