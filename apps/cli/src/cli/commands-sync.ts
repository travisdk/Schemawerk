// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import type { CodeChange, CodeClassChoices, DiagramDocument } from '@schemawerk/core';
import { readDocumentFile, writeDocumentFile } from '../ops';
import { classChoicesOf, readSourceFiles, updateFromCode } from '../code-import';
import { UserError } from '../types';
import { parse, type Command } from './commands-doc';
import { FOCUS_FLAGS, FOCUS_USAGE, focusFilter, type FocusValues } from './focus-args';
import { line, type Io } from './io';

const describe = (c: CodeChange) =>
  `${c.kind} ${c.element} ${c.name}${c.detail ? ` (${c.detail})` : ''}`;

interface SyncValues extends FocusValues {
  readonly private?: boolean | undefined;
  readonly 'fold-inherited'?: boolean | undefined;
  readonly 'hide-bases'?: boolean | undefined;
}

/** Nye valg til et klassediagram, hvis der er givet nogen; de gælder samlet, som ved importen. */
function chosenChoices(current: DiagramDocument, values: SyncValues): CodeClassChoices | undefined {
  const given = ['private', ...Object.keys(FOCUS_FLAGS)].filter(
    (flag) => values[flag as keyof SyncValues] !== undefined,
  );
  if (given.length === 0) return undefined;
  if (current.diagramType !== 'uml-class')
    throw new UserError(`--${given[0] ?? ''} only applies to class diagrams.`);
  return {
    languages: classChoicesOf(current)?.current.languages ?? ['csharp', 'typescript'],
    includePrivate: values.private === true,
    foldInherited: values['fold-inherited'] === true,
    hideBases: values['hide-bases'] === true,
    filter: focusFilter(values),
  };
}

function printChanges(io: Io, changes: readonly CodeChange[]): void {
  for (const change of changes.filter((c) => c.cause !== 'choices')) io.out(line(describe(change)));
  const chosen = changes.filter((c) => c.cause === 'choices');
  if (chosen.length === 0) return;
  io.out(line('Because of the new choices:'));
  for (const change of chosen) io.out(line(`  ${describe(change)}`));
}

const syncCommand: Command = {
  name: 'sync',
  summary:
    'Update an ER or class diagram after changes in the code, keeping positions and drawings',
  usage:
    'schemawerk sync <file.swerk> <folder|file> [--check] [--ef-source context|snapshot] [--private]\n' +
    '  --check writes nothing and exits 1 if the diagram is behind the code. The diagram remembers how it\n' +
    '  was imported: the EF Core source (ER, override with --ef-source), and focus, filters, folding and\n' +
    '  private members (class diagrams). Giving any of --private or the options below replaces all of\n' +
    "  a class diagram's choices and saves them: what is not given gets its default, as for import,\n" +
    '  except the focus, which stays as the diagram has it.\n' +
    FOCUS_USAGE,
  async run(args, io) {
    const { positionals, values } = parse(
      args,
      {
        check: { type: 'boolean' },
        'ef-source': { type: 'string' },
        private: { type: 'boolean' },
        ...FOCUS_FLAGS,
      },
      2,
    );
    const [file = '', input = ''] = positionals;
    const source = values['ef-source'];
    if (source !== undefined && source !== 'context' && source !== 'snapshot')
      throw new UserError('--ef-source must be "context" or "snapshot".');
    const current = readDocumentFile(file);
    const { document, changes, warnings, choicesChanged } = await updateFromCode(
      current,
      readSourceFiles(input),
      {
        languages: ['csharp', 'typescript'],
        includePrivate: false,
        target: current.diagramType === 'uml-class' ? 'class' : 'er',
        ...(source ? { efSource: source } : {}),
      },
      chosenChoices(current, values),
    );
    for (const w of warnings) io.err(line(`warning: ${w}`));
    printChanges(io, changes);
    if (changes.length === 0) {
      io.out(line(`${file} matches the code.`));
      if (choicesChanged && !values.check) {
        writeDocumentFile(file, document);
        io.out(line(`Saved the new choices in ${file}.`));
      }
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
