// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { existsSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { createId } from '@schemawerk/core';
import {
  arrangeDocument,
  describeDocument,
  describeLevel,
  levelScope,
  describeType,
  readDocumentFile,
  validateDocument,
  writeDocumentFile,
} from '../ops';
import { registry, typeById, UserError } from '../types';
import { line, type Io } from './io';

export interface Command {
  readonly name: string;
  readonly summary: string;
  readonly usage: string;
  run(args: readonly string[], io: Io): number | Promise<number>;
}

export class UsageError extends Error {}

/** parseArgs med forståelige fejl: en ukendt flag eller et manglende argument er en brugsfejl. */
export function parse<const O extends Record<string, { type: 'string' | 'boolean' }>>(
  args: readonly string[],
  options: O,
  positionals: number,
  optional = 0,
) {
  try {
    const result = parseArgs({ args: [...args], options, allowPositionals: true });
    if (result.positionals.length < positionals) throw new UsageError('Missing argument(s).');
    const max = positionals + optional;
    if (result.positionals.length > max)
      throw new UsageError(`Unexpected argument: ${result.positionals[max]}`);
    return result;
  } catch (error) {
    if (error instanceof UsageError) throw error;
    throw new UsageError((error as Error).message);
  }
}

const newCommand: Command = {
  name: 'new',
  summary: 'Create a new document of a diagram type',
  usage: 'schemawerk new <type> <file.swerk> [--title <title>] [--force]',
  run(args, io) {
    const { positionals, values } = parse(
      args,
      { title: { type: 'string' }, force: { type: 'boolean' } },
      2,
    );
    const [typeId = '', file = ''] = positionals;
    const type = typeById(typeId);
    if (existsSync(file) && !values.force)
      throw new UserError(`${file} already exists. Use --force to overwrite it.`);
    const doc = type.createEmptyDocument({
      id: createId('doc'),
      ...(values.title ? { title: values.title } : {}),
    });
    writeDocumentFile(file, doc);
    io.out(line(`Created ${file} (${type.id})`));
    return 0;
  },
};

const typesCommand: Command = {
  name: 'types',
  summary: 'List diagram types with element kinds, relation kinds and formats',
  usage: 'schemawerk types',
  run(args, io) {
    parse(args, {}, 0);
    io.out(
      JSON.stringify(
        registry.types.map((t) => describeType(t.id)),
        null,
        2,
      ) + '\n',
    );
    return 0;
  },
};

/** Samlet størrelse af billederne, fx " (1.2 MB)"; tom når der ingen billeder er. */
function imagesTotal(images: readonly { bytes: number }[]): string {
  if (images.length === 0) return '';
  const total = images.reduce((sum, i) => sum + i.bytes, 0);
  return ` (${total < 1_000_000 ? `${Math.round(total / 1000)} kB` : `${(total / 1_000_000).toFixed(1)} MB`})`;
}

const infoCommand: Command = {
  name: 'info',
  summary: 'Show a summary of a document',
  usage: 'schemawerk info <file.swerk> [--level <key|top>] [--json]',
  run(args, io) {
    const options = { json: { type: 'boolean' }, level: { type: 'string' } } as const;
    const { positionals, values } = parse(args, options, 1);
    const doc = readDocumentFile(positionals[0] ?? '');
    const d =
      values.level === undefined
        ? describeDocument(doc)
        : describeLevel(doc, levelScope(doc, values.level));
    if (values.json) {
      io.out(JSON.stringify(d, null, 2) + '\n');
      return 0;
    }
    const issues = validateDocument(doc);
    io.out(line(`Title:     ${d.title}`));
    io.out(line(`Type:      ${typeById(doc.diagramType).displayName} (${d.diagramType})`));
    io.out(line(`Elements:  ${d.counts.elements}`));
    io.out(line(`Relations: ${d.counts.relations}`));
    io.out(line(`Images:    ${d.counts.images}${imagesTotal(d.images)}`));
    io.out(line(`Modified:  ${doc.metadata.modifiedAt}`));
    const errors = issues.filter((i) => i.severity === 'error').length;
    io.out(line(`Issues:    ${errors} error(s), ${issues.length - errors} warning(s)`));
    return 0;
  },
};

const validateCommand: Command = {
  name: 'validate',
  summary: 'Check a document; exit code 1 if it has errors',
  usage: 'schemawerk validate <file.swerk> [--strict]',
  run(args, io) {
    const { positionals, values } = parse(args, { strict: { type: 'boolean' } }, 1);
    const file = positionals[0] ?? '';
    const issues = validateDocument(readDocumentFile(file));
    for (const i of issues)
      io.err(line(`${i.severity}: ${i.path ? `${i.path}: ` : ''}${i.message}`));
    const failing = issues.filter((i) => values.strict || i.severity === 'error');
    io.out(line(failing.length === 0 ? `${file}: valid` : `${file}: ${failing.length} problem(s)`));
    return failing.length === 0 ? 0 : 1;
  },
};

const arrangeCommand: Command = {
  name: 'arrange',
  summary: 'Arrange the elements automatically',
  usage: 'schemawerk arrange <file.swerk> [--out <file.swerk>]',
  run(args, io) {
    const { positionals, values } = parse(args, { out: { type: 'string' } }, 1);
    const file = positionals[0] ?? '';
    const { doc, changed } = arrangeDocument(readDocumentFile(file));
    writeDocumentFile(values.out ?? file, doc);
    io.out(line(changed ? `Arranged ${values.out ?? file}` : 'Already arranged; nothing changed'));
    return 0;
  },
};

export const documentCommands: readonly Command[] = [
  newCommand,
  typesCommand,
  infoCommand,
  validateCommand,
  arrangeCommand,
];
