// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { CodeChange } from '@schemawerk/core';
import { readDocumentFile, writeDocumentFile } from '../ops';
import { readSourceFiles, updateFromCode } from '../code-import';
import { UserError } from '../types';
import { parse, type Command } from './commands-doc';
import { line } from './io';

const describe = (c: CodeChange) =>
  `${c.kind} ${c.element} ${c.name}${c.detail ? ` (${c.detail})` : ''}`;

const syncCommand: Command = {
  name: 'sync',
  summary:
    'Update an ER or class diagram after changes in the code, keeping positions and drawings',
  usage:
    'schemawerk sync <file.swerk> <folder|file> [--check] [--ef-source context|snapshot]\n' +
    '  --check writes nothing and exits 1 if the diagram is behind the code. The diagram remembers how it\n' +
    '  was imported: the EF Core source (ER, override with --ef-source), and focus, filters, folding and\n' +
    '  private members (class diagrams).',
  async run(args, io) {
    const { positionals, values } = parse(
      args,
      { check: { type: 'boolean' }, 'ef-source': { type: 'string' } },
      2,
    );
    const [file = '', input = ''] = positionals;
    const source = values['ef-source'];
    if (source !== undefined && source !== 'context' && source !== 'snapshot')
      throw new UserError('--ef-source must be "context" or "snapshot".');
    const current = readDocumentFile(file);
    const { document, changes, warnings } = await updateFromCode(current, readSourceFiles(input), {
      languages: ['csharp', 'typescript'],
      includePrivate: false,
      target: current.diagramType === 'uml-class' ? 'class' : 'er',
      ...(source ? { efSource: source } : {}),
    });
    for (const w of warnings) io.err(line(`warning: ${w}`));
    for (const change of changes) io.out(line(describe(change)));
    if (changes.length === 0) {
      io.out(line(`${file} matches the code.`));
      return 0;
    }
    if (values.check) {
      io.out(line(`${file} is behind the code: ${changes.length} change(s).`));
      return 1;
    }
    writeDocumentFile(file, document);
    io.out(line(`Updated ${file}: ${changes.length} change(s).`));
    return 0;
  },
};

export const syncCommands: readonly Command[] = [syncCommand];
