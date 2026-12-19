// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { resolve } from 'node:path';
import {
  withCodeSource,
  type CodeChange,
  type CodeClassChoices,
  type DiagramDocument,
  type SourceFile,
} from '@schemawerk/core';
import { readDocumentFile, writeDocumentFile } from '../ops';
import { classChoicesOf, readSourceFiles, tryReadSources, updateFromCode } from '../code-import';
import { forgetSource, sourcesFor, withRememberedSource } from '../source-memory';
import { UserError } from '../types';
import { parse, type Command } from './commands-doc';
import {
  FOCUS_FLAGS,
  FOCUS_USAGE,
  focusFilter,
  relationOptions,
  type FocusValues,
} from './focus-args';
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
    ...relationOptions(values),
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

/** Den angivne mappe, ellers den huskede placering, der stadig kan læses. */
async function sourceOf(
  io: Io,
  current: DiagramDocument,
  file: string,
  input: string | undefined,
): Promise<{ paths: readonly string[]; files: readonly SourceFile[] }> {
  if (input !== undefined) return { paths: [resolve(input)], files: readSourceFiles(input) };
  const candidates = await sourcesFor(current, file);
  for (const paths of candidates) {
    const files = tryReadSources(paths);
    if (!files) continue;
    io.err(line(`source: ${paths.join(', ')}`));
    return { paths, files };
  }
  const [first] = candidates;
  const reason = first
    ? `The code can no longer be read from ${first.join(', ')}: it was moved or is not accessible.`
    : `No source folder was given, and none is remembered for ${file}.`;
  throw new UserError(`${reason}\nGive the folder: schemawerk sync ${file} <folder>`);
}

function forget(io: Io, current: DiagramDocument, file: string): number {
  forgetSource(current.id);
  if (current.metadata.codeSource) writeDocumentFile(file, withCodeSource(current, undefined));
  io.out(line(`Forgot where the code of ${file} is.`));
  return 0;
}

const sameSource = (a: DiagramDocument, b: DiagramDocument) =>
  a.metadata.codeSource?.join('\n') === b.metadata.codeSource?.join('\n');

interface Outcome {
  readonly file: string;
  readonly current: DiagramDocument;
  readonly document: DiagramDocument;
  readonly changes: readonly CodeChange[];
  readonly choicesChanged: boolean | undefined;
  readonly check: boolean;
}

/** Skriver ændringslisten og gemmer (ikke ved --check); returnerer exitkoden. */
function finish(io: Io, outcome: Outcome): number {
  const { file, current, document, changes, choicesChanged, check } = outcome;
  printChanges(io, changes);
  if (changes.length === 0) {
    io.out(line(`${file} matches the code.`));
    if (!check && (choicesChanged || !sameSource(current, document))) {
      writeDocumentFile(file, document);
      const what = choicesChanged ? 'the new choices' : 'the source location';
      io.out(line(`Saved ${what} in ${file}.`));
    }
    return 0;
  }
  if (check) {
    io.out(line(`${file} is behind the code: ${changes.length} change(s).`));
    return 1;
  }
  writeDocumentFile(file, document);
  io.out(line(`Updated ${file}: ${changes.length} change(s).`));
  return 0;
}

const syncCommand: Command = {
  name: 'sync',
  summary:
    'Update an ER or class diagram after changes in the code, keeping positions and drawings',
  usage:
    'schemawerk sync <file.swerk> [<folder|file>] [--check] [--ef-source context|snapshot] [--private]\n' +
    '  Without <folder|file> the code is read from where it was read last; --forget forgets that.\n' +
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
        forget: { type: 'boolean' },
        'ef-source': { type: 'string' },
        private: { type: 'boolean' },
        ...FOCUS_FLAGS,
      },
      1,
      1,
    );
    const [file = '', input] = positionals;
    const source = values['ef-source'];
    if (source !== undefined && source !== 'context' && source !== 'snapshot')
      throw new UserError('--ef-source must be "context" or "snapshot".');
    const current = readDocumentFile(file);
    if (values.forget === true) return forget(io, current, file);
    const found = await sourceOf(io, current, file, input);
    const {
      document: updated,
      changes,
      warnings,
      choicesChanged,
    } = await updateFromCode(
      current,
      found.files,
      {
        languages: ['csharp', 'typescript'],
        includePrivate: false,
        target: current.diagramType === 'uml-class' ? 'class' : 'er',
        ...(source ? { efSource: source } : {}),
      },
      chosenChoices(current, values),
    );
    for (const w of warnings) io.err(line(`warning: ${w}`));
    // --check skriver intet, heller ikke i de lokale indstillinger.
    const document = values.check
      ? updated
      : await withRememberedSource(updated, file, found.paths);
    const check = values.check === true;
    return finish(io, { file, current, document, changes, choicesChanged, check });
  },
};

export const syncCommands: readonly Command[] = [syncCommand];
