// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { writeFileSync } from 'node:fs';
import {
  exportSvg,
  exportText,
  importText,
  listExporters,
  listImporters,
  readDocumentFile,
  writeDocumentFile,
} from '../ops';
import { UserError } from '../types';
import { parse, type Command } from './commands-doc';
import { line, readInput } from './io';

const importCommand: Command = {
  name: 'import',
  summary: 'Create a document from Mermaid, PlantUML, SQL or a Markdown outline',
  usage:
    'schemawerk import <format> <input|-> --out <file.swerk>\n  formats: ' +
    listImporters()
      .map((i) => i.id)
      .join(', '),
  run(args, io) {
    const { positionals, values } = parse(args, { out: { type: 'string' } }, 2);
    if (!values.out) throw new UserError('Missing --out <file.swerk>.');
    const [format = '', input = ''] = positionals;
    const { document, warnings } = importText(format, readInput(io, input));
    writeDocumentFile(values.out, document);
    for (const w of warnings) io.err(line(`warning: ${w}`));
    io.out(line(`Imported ${document.nodes.length} element(s) into ${values.out}`));
    return 0;
  },
};

const exportCommand: Command = {
  name: 'export',
  summary: 'Export a document as text (Mermaid, PlantUML, SQL, Markdown) or SVG',
  usage:
    'schemawerk export <file.swerk> --format <id|svg> [--out <file>] [--theme light|dark]\n' +
    '  formats depend on the diagram type; see "schemawerk types"',
  run(args, io) {
    const { positionals, values } = parse(
      args,
      { format: { type: 'string' }, out: { type: 'string' }, theme: { type: 'string' } },
      1,
    );
    const doc = readDocumentFile(positionals[0] ?? '');
    if (!values.format) {
      const valid = [...listExporters(doc.diagramType).map((e) => e.id), 'svg'].join(', ');
      throw new UserError(`Missing --format. Valid formats for ${doc.diagramType}: ${valid}.`);
    }
    if (values.theme && values.theme !== 'light' && values.theme !== 'dark')
      throw new UserError('--theme must be "light" or "dark".');
    const text =
      values.format === 'svg'
        ? exportSvg(doc, values.theme === 'dark' ? 'dark' : 'light')
        : exportText(doc, values.format);
    if (values.out) {
      try {
        writeFileSync(values.out, text, 'utf8');
      } catch (error) {
        throw new UserError(`Cannot write ${values.out}: ${(error as Error).message}`);
      }
      io.out(line(`Wrote ${values.out}`));
    } else io.out(text.endsWith('\n') ? text : `${text}\n`);
    return 0;
  },
};

export const convertCommands: readonly Command[] = [importCommand, exportCommand];
