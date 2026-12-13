// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { createCodeExportService } from '@schemawerk/code';
import {
  exportSvg,
  exportTextBundle,
  importBinary,
  importText,
  isBinaryImporter,
  listExporters,
  listImporters,
  readDocumentFile,
  writeDocumentFile,
  writePdfDocument,
} from '../ops';
import { PDF_FLAGS, PDF_USAGE, pdfOptions } from './pdf-args';
import { UserError } from '../types';
import { importFocused, readSourceFiles } from '../code-import';
import { withRememberedSource } from '../source-memory';
import { FOCUS_FLAGS, FOCUS_USAGE, focusFilter, type FocusValues } from './focus-args';
import { parse, type Command } from './commands-doc';
import { line, readInput, type Io } from './io';

const CODE_FORMATS = ['csharp', 'typescript', 'code'] as const;

/** C# og/eller TypeScript fra en fil eller mappe til klassediagram eller (EF Core) ER-diagram. */
async function importFromCode(
  format: (typeof CODE_FORMATS)[number],
  input: string,
  values: {
    out: string;
    private?: boolean | undefined;
    'fold-inherited'?: boolean | undefined;
    'hide-bases'?: boolean | undefined;
    diagram?: string | undefined;
    'ef-source'?: string | undefined;
  } & FocusValues,
  io: Io,
): Promise<number> {
  if (values.diagram !== undefined && values.diagram !== 'class' && values.diagram !== 'er')
    throw new UserError('--diagram must be "class" or "er".');
  const source = values['ef-source'];
  if (source !== undefined && source !== 'context' && source !== 'snapshot')
    throw new UserError('--ef-source must be "context" or "snapshot".');
  const { document, warnings, leftOut } = await importFocused(readSourceFiles(input), {
    languages: format === 'code' ? ['csharp', 'typescript'] : [format],
    includePrivate: values.private === true,
    foldInherited: values['fold-inherited'] === true,
    hideBases: values['hide-bases'] === true,
    target: values.diagram === 'er' ? 'er' : 'class',
    ...(source ? { efSource: source } : {}),
    filter: focusFilter(values),
  });
  const paths = [resolve(input)];
  writeDocumentFile(values.out, await withRememberedSource(document, values.out, paths));
  for (const w of warnings) io.err(line(`warning: ${w}`));
  if (leftOut) io.err(line(`left out: ${leftOut} (see --focus and --role)`));
  io.out(line(`Imported ${document.nodes.length} element(s) into ${values.out}`));
  return 0;
}

/** Binær fil: første ark som standard, med en advarsel hvis der er flere. */
function importBinaryFile(
  format: string,
  input: string,
  sheetArg: string | undefined,
  out: string,
  io: Io,
): number {
  const sheet = sheetArg === undefined ? 1 : Number(sheetArg);
  if (!Number.isInteger(sheet) || sheet < 1)
    throw new UserError('--sheet must be a sheet number from 1.');
  const bytes = readFileSync(input);
  const { document, warnings, sheets } = importBinary(format, new Uint8Array(bytes), sheet - 1);
  if (sheetArg === undefined && sheets.length > 1)
    io.err(
      line(
        `warning: the file has ${sheets.length} sheets (${sheets.join(', ')}); using the first. Use --sheet to choose.`,
      ),
    );
  writeDocumentFile(out, document);
  for (const w of warnings) io.err(line(`warning: ${w}`));
  io.out(line(`Imported ${document.nodes.length} element(s) into ${out}`));
  return 0;
}

const importCommand: Command = {
  name: 'import',
  summary:
    'Create a document from Mermaid, PlantUML, SQL, a Markdown outline, or C#/TypeScript code',
  usage:
    'schemawerk import <format> <input|-> --out <file.swerk>\n  formats: ' +
    [...listImporters().map((i) => i.id), ...CODE_FORMATS].join(', ') +
    '\n  code (csharp, typescript, code): <input> is a file or folder; options --private (include private\n  members) and --diagram class|er (class: the classes; er: the database as tables, columns, keys and indexes,\n  read from EF Core);\n  --ef-source context|snapshot (er: read the DbContext and entity classes, or the ModelSnapshot from the migrations;\n  the ModelSnapshot is the default when the files contain one, as the most precise source)\n' +
    FOCUS_USAGE,
  async run(args, io) {
    const { positionals, values } = parse(
      args,
      {
        out: { type: 'string' },
        private: { type: 'boolean' },
        diagram: { type: 'string' },
        'ef-source': { type: 'string' },
        sheet: { type: 'string' },
        ...FOCUS_FLAGS,
      },
      2,
    );
    if (!values.out) throw new UserError('Missing --out <file.swerk>.');
    const [format = '', input = ''] = positionals;
    const code = CODE_FORMATS.find((f) => f === format);
    if (code) return importFromCode(code, input, { ...values, out: values.out }, io);
    if (isBinaryImporter(format))
      return importBinaryFile(format, input, values.sheet, values.out, io);
    const baseDir = input === '-' || input === '' ? undefined : dirname(input);
    const { document, warnings } = importText(format, readInput(io, input), baseDir);
    writeDocumentFile(values.out, document);
    for (const w of warnings) io.err(line(`warning: ${w}`));
    io.out(line(`Imported ${document.nodes.length} element(s) into ${values.out}`));
    return 0;
  },
};

/** Kode-eksport: skriver filerne til en mappe (--out) og siger hvad der ikke kan udtrykkes. */
async function exportCode(
  doc: ReturnType<typeof readDocumentFile>,
  generatorId: string,
  values: { out?: string | undefined; set: string[]; force?: boolean | undefined },
  io: Io,
): Promise<number> {
  const generator = createCodeExportService()
    .generatorsFor(doc.diagramType)
    .find((g) => g.id === generatorId);
  if (!generator)
    throw new UserError(`${generatorId} cannot be generated from ${doc.diagramType}.`);
  if (!values.out) throw new UserError('Code export needs --out <folder>.');
  const settings: Record<string, string | boolean> = Object.fromEntries(
    generator.options.map((o) => [o.id, o.default]),
  );
  for (const pair of values.set) {
    const [key = '', ...rest] = pair.split('=');
    if (!generator.options.some((o) => o.id === key))
      throw new UserError(
        `Unknown option "${key}". Options: ${generator.options.map((o) => o.id).join(', ')}.`,
      );
    settings[key] = rest.join('=');
  }
  const { files, warnings } = generator.generate(doc, settings);
  if (!values.force) {
    const taken = files.filter((f) => existsSync(join(values.out ?? '', f.path)));
    if (taken.length > 0)
      throw new UserError(
        `${taken.map((f) => f.path).join(', ')} already exists. Use --force to replace them.`,
      );
  }
  mkdirSync(values.out, { recursive: true });
  for (const f of files) writeFileSync(join(values.out, f.path), f.text, 'utf8');
  for (const w of warnings) io.err(line(`warning: ${w}`));
  io.out(line(`Wrote ${files.length} file(s) to ${values.out}`));
  return 0;
}

/** Skriver teksten til --out, eller til stdout. */
function writeTextOutput(text: string, out: string | undefined, io: Io): number {
  if (out) {
    try {
      writeFileSync(out, text, 'utf8');
    } catch (error) {
      throw new UserError(`Cannot write ${out}: ${(error as Error).message}`);
    }
    io.out(line(`Wrote ${out}`));
  } else io.out(text.endsWith('\n') ? text : `${text}\n`);
  return 0;
}

/** Filer ved siden af (Images/…) skrives i mappen til --out. */
function writeBundleFiles(
  out: string,
  files: readonly { path: string; bytes: Uint8Array }[],
  io: Io,
) {
  const dir = dirname(out);
  for (const f of files) {
    const target = join(dir, f.path);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, f.bytes);
  }
  if (files.length > 0)
    io.out(line(`Wrote ${files.length} image file(s) to ${join(dir, 'Images')}`));
}

/** Mermaid, PlantUML, SQL, Markdown eller SVG. */
function exportDocument(
  doc: ReturnType<typeof readDocumentFile>,
  values: { format?: string | undefined; out?: string | undefined; theme?: string | undefined },
  io: Io,
): number {
  if (!values.format) {
    const valid = [...listExporters(doc.diagramType).map((e) => e.id), 'svg', 'pdf'].join(', ');
    throw new UserError(`Missing --format. Valid formats for ${doc.diagramType}: ${valid}.`);
  }
  if (values.theme && values.theme !== 'light' && values.theme !== 'dark')
    throw new UserError('--theme must be "light" or "dark".');
  if (values.format === 'svg') {
    const svg = exportSvg(doc, values.theme === 'dark' ? 'dark' : 'light');
    return writeTextOutput(svg, values.out, io);
  }
  const bundle = exportTextBundle(doc, values.format);
  for (const w of bundle.warnings) io.err(line(`warning: ${w}`));
  if (bundle.files.length > 0 && !values.out)
    throw new UserError('This format writes image files; use --out <file> to choose where.');
  const code = writeTextOutput(bundle.text, values.out, io);
  if (values.out) writeBundleFiles(values.out, bundle.files, io);
  return code;
}

async function exportPdf(
  input: string,
  values: Parameters<typeof pdfOptions>[0] & { out?: string | undefined },
  io: Io,
): Promise<number> {
  if (!values.out) throw new UserError('PDF export needs --out <file.pdf>.');
  const result = await writePdfDocument(input, values.out, pdfOptions(values));
  const [width, height] = result.pageSizeMm;
  io.out(line(`Wrote ${result.path} (${result.pages} page(s), ${width} x ${height} mm)`));
  return 0;
}

const exportCommand: Command = {
  name: 'export',
  summary: 'Export a document as text (Mermaid, PlantUML, SQL, Markdown), SVG or PDF',
  usage:
    'schemawerk export <file.swerk> --format <id|svg> [--out <file>] [--theme light|dark]\n' +
    PDF_USAGE +
    '  code: --format csharp-classes|typescript-classes|csharp-efcore --out <folder> [--set key=value] [--force]\n' +
    '  formats depend on the diagram type; see "schemawerk types"',
  run(args, io) {
    const { positionals, values } = parse(
      args,
      {
        format: { type: 'string' },
        out: { type: 'string' },
        theme: { type: 'string' },
        set: { type: 'string', multiple: true },
        force: { type: 'boolean' },
        ...PDF_FLAGS,
      },
      1,
    );
    if (values.format === 'pdf') return exportPdf(positionals[0] ?? '', values, io);
    const doc = readDocumentFile(positionals[0] ?? '');
    const generatorIds = createCodeExportService()
      .generatorsFor(doc.diagramType)
      .map((g) => g.id);
    if (values.format && generatorIds.includes(values.format))
      return exportCode(
        doc,
        values.format,
        { out: values.out, set: values.set ?? [], force: values.force },
        io,
      );
    return exportDocument(doc, values, io);
  },
};

export const convertCommands: readonly Command[] = [importCommand, exportCommand];
